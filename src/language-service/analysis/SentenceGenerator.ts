/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as vm from "vm";
import * as fs from "fs";

import {
    ATNState, BlockStartState, CharStream, CommonTokenStream, PlusBlockStartState, StarLoopEntryState, Token,
    Transition, RuleTransition, StarBlockStartState, RuleStartState, DecisionState, PredicateTransition,
    IntervalSet, NotSetTransition,
} from "antlr4ng";

import {
    ISentenceGenerationOptions, IRuleMappings, PredicateFunction,
} from "../api/types.js";

import { PredicateLexerInterpreter } from "./PredicateLexerInterpreter.js";
import { printableUnicodePoints, fullUnicodeSet } from "./unicode.js";
import type { IInterpreterData } from "./GrammarModel.js";

/**
 * This class generates a number of strings, each valid input for a given ATN.
 */
export class SentenceGenerator {
    private static printableUnicode: IntervalSet;

    // Allow evaluating predicates.
    public runPredicate?: PredicateFunction;

    private lexerPredicates: string[];
    private parserPredicates: string[];

    // Convergence data for recursive rule invocations. We count here the invocation of each alt
    // of a decision state.
    private convergenceFactor = 0.25;
    private lexerDecisionCounts = new Map<number, number[]>();
    private parserDecisionCounts = new Map<number, number[]>();

    private minParserIterations = 0;
    private maxParserIterations = 1;
    private minLexerIterations = 0;
    private maxLexerIterations = 10;
    private maxRecursions = 3;
    private maxRecursionLabel = "⨱";
    private ruleInvocations = new Map<string, number>();

    private ruleMappings?: IRuleMappings;

    // To limit recursions we need to track through which rules we are walking currently.
    private parserStack: number[] = [];

    private inLexer = false;

    /**
     * @param lexerPredicates The lexer predicate texts, indexed by their sempred index.
     * @param parserPredicates The parser predicate texts, indexed by their sempred index.
     * @param lexerData The lexer interpreter data for this grammar.
     * @param parserData The parser interpreter data for this grammar.
     * @param actionFile The name of a file that allows executing predicates/actions.
     */
    public constructor(
        lexerPredicates: string[],
        parserPredicates: string[],
        private lexerData: IInterpreterData,
        private parserData: IInterpreterData | undefined,
        actionFile: string | undefined) {

        this.lexerPredicates = lexerPredicates;
        this.parserPredicates = parserPredicates;

        // Need to disable a number of linter checks in order to allow importing the action file.
        if (actionFile) {
            const code = fs.readFileSync(actionFile, { encoding: "utf-8" }) + `
            const runPredicate = (predicate) => eval(predicate);
            runPredicate;
            `;

            this.runPredicate = vm.runInNewContext(code) as PredicateFunction;
        }
    }

    public static initialize(): void {
        SentenceGenerator.printableUnicode = printableUnicodePoints({
            excludeCJK: true,
            excludeRTL: true,
            limitToBMP: true,
            restrictToCommonScripts: true,
        });

    }

    /**
     * Generates a single sentence for the given rule.
     *
     * @param options A number of settings that control the generation process.
     * @param start The ATN start state of the rule for which to generate the sentence.
     * @param isLexer True if the rule is a lexer rule, false for parser rules.
     *
     * @returns A string that can successfully be parsed by the rule.
     */
    public generate(options: ISentenceGenerationOptions, start: RuleStartState, isLexer: boolean): string {

        this.inLexer = isLexer;
        this.convergenceFactor = options.convergenceFactor ?? 0.25;

        this.minParserIterations = options.minParserIterations ?? 0;
        if (this.minParserIterations < 0) {
            this.minParserIterations = 0;
        } else {
            this.minParserIterations = Math.floor(this.minParserIterations);
        }

        this.maxParserIterations = options.maxParserIterations ?? this.minParserIterations + 1;
        if (this.maxParserIterations < this.minParserIterations) {
            this.maxParserIterations = this.minParserIterations + 1;
        } else {
            this.maxParserIterations = Math.ceil(this.maxParserIterations);
        }

        this.minLexerIterations = options.minLexerIterations ?? 0;
        if (this.minLexerIterations < 0) {
            this.minLexerIterations = 0;
        } else {
            this.minLexerIterations = Math.floor(this.minLexerIterations);
        }

        this.maxLexerIterations = options.maxLexerIterations ?? this.minLexerIterations + 10;
        if (this.maxLexerIterations < this.minLexerIterations) {
            this.maxLexerIterations = this.minLexerIterations + 10;
        } else {
            this.maxLexerIterations = Math.ceil(this.maxLexerIterations);
        }

        this.maxRecursions = (!options.maxRecursions || options.maxRecursions < 1) ? 3 : options.maxRecursions;
        this.maxRecursionLabel = options.maxRecursionLabel ?? "⨱";

        this.ruleInvocations.clear();
        this.ruleMappings = options.ruleMappings;

        this.lexerDecisionCounts = new Map<number, number[]>();
        this.parserDecisionCounts = new Map<number, number[]>();

        this.parserStack.length = 0;

        const [result] = this.generateFromATNSequence(start, start.stopState!, isLexer);

        return result;
    }

    public sempred(ruleIndex: number, predIndex: number): boolean {
        if (this.runPredicate) {
            let predicate = "";
            if (this.inLexer) {
                if (predIndex < this.lexerPredicates.length) {
                    predicate = this.lexerPredicates[predIndex];
                }
            } else {
                if (predIndex < this.parserPredicates.length) {
                    predicate = this.parserPredicates[predIndex];
                }
            }

            if (predicate.length > 2) {
                predicate = predicate.substring(1, predicate.length - 1); // Remove outer curly braces.
                try {
                    return this.runPredicate(predicate);
                } catch (e) {
                    throw new Error(`There was an error while evaluating predicate "${predicate}". ` +
                        `Evaluation returned: ` + String(e), { cause: e });
                }
            }
        }

        return true;
    }

    /**
     * @param inLexer A flag to tell where to lookup the symbol name.
     * @param index The rule index to convert.
     *
     * @returns The name of the rule with the given index.
     */
    private getRuleName(inLexer: boolean, index: number): string | undefined {
        if (inLexer) {
            return this.lexerData.ruleNames[index];
        }

        if (this.parserData) {
            return this.parserData.ruleNames[index];
        }

        return undefined;
    }

    /**
     * Records the invocation of the given rule.
     *
     * @param name The name of the rule.
     *
     * @returns True if that rule's invocation count is less than the maximum recursion count.
     */
    private invokeRule(name: string): boolean {
        const count = this.ruleInvocations.get(name);
        if (count) {
            if (count < this.maxRecursions) {
                this.ruleInvocations.set(name, count + 1);

                return true;
            }

            return false;
        }

        this.ruleInvocations.set(name, 1);

        return true;
    }

    /**
     * Remove one invocation step for the given rule. If the count is zero after that, then the rule is removed
     * from the invocation list altogether.
     *
     * @param name The name of the rule.
     */
    private leaveRule(name: string) {
        let count = this.ruleInvocations.get(name);
        if (count) {
            --count;
            if (count === 0) {
                this.ruleInvocations.delete(name);
            } else {
                this.ruleInvocations.set(name, count);
            }
        }
    }

    /**
     * Processes a single sequence of ATN states (a rule or a single alt in a block).
     *
     * @param start The node from where to start walking.
     * @param stop The node that ends the sequence to walk over.
     * @param addSpace If true a space char is added between each ATN node label.
     *
     * @returns The generated string and a flag that indicates if the process succeeded.
     */
    private generateFromATNSequence(start: ATNState, stop: ATNState, addSpace: boolean): [string, boolean] {
        const isRule = (start.constructor as typeof ATNState).stateType === ATNState.RULE_START;

        let ruleName: string | undefined;
        if (isRule) {
            // Check if there's a predefined result for the given rule.
            ruleName = this.getRuleName(this.inLexer, start.ruleIndex);
            if (!ruleName) {
                return ["", false];
            }

            const mappingValue = this.ruleMappings?.[ruleName];
            if (mappingValue) {
                let mapping: string | undefined;

                if (Array.isArray(mappingValue)) {
                    if (mappingValue.length === 1) {
                        mapping = mappingValue[0];
                    } else if (mappingValue.length > 0) {
                        const randomIndex = Math.floor(Math.random() * mappingValue.length);
                        const randomElement = mappingValue[randomIndex];

                        mapping = randomElement;
                    }
                } else {
                    mapping = mappingValue;
                }

                if (mapping) {
                    return [addSpace ? mapping + " " : mapping, false];
                }
            }

            if (!this.invokeRule(ruleName)) {
                return [addSpace ? this.maxRecursionLabel + " " : this.maxRecursionLabel, false];
            }
        }

        let result = "";
        let blockedByPredicate = false;

        let run = start;
        while (run !== stop) {
            switch ((run.constructor as typeof ATNState).stateType) {
                case ATNState.BLOCK_START: {
                    if (!(run instanceof BlockStartState)) {
                        throw new Error("Expected a block start state");
                    }
                    result += this.generateFromDecisionState(run, !this.inLexer);
                    run = run.endState!;

                    break;
                }

                case ATNState.PLUS_BLOCK_START: {
                    if (!(run instanceof PlusBlockStartState)) {
                        throw new Error("Expected a plus block start state");
                    }
                    const loopBack = run.loopBackState;
                    const count = this.getRandomLoopCount(true);
                    for (let i = 0; i < count; ++i) {
                        result += this.generateFromDecisionState(run, !this.inLexer);
                    }

                    run = loopBack.transitions[1].target;

                    break;
                }

                case ATNState.STAR_LOOP_ENTRY: {
                    if (!(run instanceof StarLoopEntryState)) {
                        throw new Error("Expected a star loop entry state");
                    }
                    const slEntry = run;
                    const blockStart = this.blockStart(slEntry);
                    if (blockStart) {
                        const count = this.getRandomLoopCount(false);
                        for (let i = 0; i < count; ++i) {
                            result += this.generateFromDecisionState(blockStart, !this.inLexer);
                        }
                    }
                    run = this.loopEnd(slEntry) ?? stop;

                    break;
                }

                default: {
                    const transition = run.transitions[0];
                    switch (transition.transitionType) {
                        case Transition.RULE: { // Transition into a sub rule.
                            if (!(transition instanceof RuleTransition)) {
                                throw new Error("Expected a rule transition");
                            }
                            run = transition.followState;
                            const ruleStart = transition.target;
                            if (!(ruleStart instanceof RuleStartState)) {
                                throw new Error("Expected a rule start state");
                            }
                            const [text] = this.generateFromATNSequence(ruleStart, ruleStart.stopState!, !this.inLexer);
                            result += text;

                            break;
                        }

                        case Transition.WILDCARD: {
                            if (this.inLexer) {
                                // Any char from the entire Unicode range. The generator takes care to pick only
                                // valid characters.
                                const [text] = this.getRandomCharacterFromInterval(fullUnicodeSet);
                                result += text;
                            } else {
                                // Pick a random lexer rule.
                                const ruleIndex = Math.floor(Math.random() *
                                    this.lexerData.atn.ruleToStartState.length);
                                const state = this.lexerData.atn.ruleToStartState[ruleIndex]!;
                                result += this.generateFromLexerRule(state, true);
                            }
                            run = transition.target;

                            break;
                        }

                        case Transition.PREDICATE: {
                            // Evaluate the predicate if possible (or assume it succeeds if not).
                            // If evaluation returns false then return immediately with a flag to tell the caller
                            // to use a different decision (if possible).
                            if (!(transition instanceof PredicateTransition)) {
                                throw new Error("Expected a predicate transition");
                            }
                            blockedByPredicate = !this.sempred(run.ruleIndex, transition.predIndex);
                            run = blockedByPredicate ? stop : transition.target;
                            break;
                        }

                        default: {
                            // Any other basic transition. See if there is a label we can use.
                            if (this.inLexer) {
                                if (transition.label && transition.label.minElement > -1) {
                                    const label = transition instanceof NotSetTransition
                                        ? transition.label.complement(0, 0x10FFFF)
                                        : transition.label;
                                    if (label.length > 0) {
                                        result += this.getRandomCharacterFromInterval(label);
                                    }
                                }
                            } else {
                                let label = transition.label;
                                if (label && transition instanceof NotSetTransition) {
                                    label = label.complement(Token.MIN_USER_TOKEN_TYPE,
                                        this.lexerData.atn.maxTokenType);
                                }
                                if (label && label.maxElement > -1) {
                                    const randomIndex = Math.floor(Math.random() * label.length);
                                    const token = this.getIntervalElement(label, randomIndex);
                                    const tokenIndex = this.lexerData.atn.ruleToTokenType.indexOf(token);
                                    if (tokenIndex === -1) {
                                        // Found a virtual token. Either use its mapping as value or
                                        // its name for the output.
                                        const tokenName = this.lexerData.vocabulary.getSymbolicName(token);
                                        if (tokenName) {
                                            const mappingValue = this.ruleMappings?.[tokenName];
                                            let mapping: string | undefined;

                                            if (mappingValue) {
                                                if (Array.isArray(mappingValue)) {
                                                    if (mappingValue.length === 1) {
                                                        mapping = mappingValue[0];
                                                    } else if (mappingValue.length > 0) {
                                                        const randomIndex = Math.floor(Math.random() *
                                                            mappingValue.length);
                                                        mapping = mappingValue[randomIndex];
                                                    }
                                                } else if (mappingValue) {
                                                    mapping = mappingValue;
                                                }
                                            }

                                            if (mapping) {
                                                result += addSpace ? mapping + " " : mapping;
                                            } else {
                                                result += addSpace ? tokenName + " " : tokenName;
                                            }
                                        } else {
                                            result += `[Cannot generate value for virtual token ${token}]`;
                                        }
                                    } else {
                                        const state = this.lexerData.atn.ruleToStartState[tokenIndex]!;
                                        result += this.generateFromLexerRule(state, true);
                                    }
                                }
                            }
                            run = transition.target;

                            break;
                        }
                    }
                }
            }
        }

        if (isRule) {
            this.leaveRule(ruleName!);
            if (addSpace) {
                return [result + " ", blockedByPredicate];
            }
        }

        return [result, blockedByPredicate];
    }

    /**
     * Generates the text for a lexer rule that is invoked from a parser rule (as an implicit token step in the
     * parser ATN). Lexer ATN transitions use character codes as labels, so the lexer mode has to be active
     * while walking the rule's ATN.
     *
     * @param start The start state of the lexer rule.
     * @param addSpace If true a space is appended after the generated token.
     *
     * @returns The generated token text.
     */
    private generateFromLexerRule(start: RuleStartState, addSpace: boolean): string {
        const wasInLexer = this.inLexer;
        this.inLexer = true;
        try {
            const tokenType = this.lexerData.atn.ruleToTokenType[start.ruleIndex] ?? Token.INVALID_TYPE;
            let result = "";
            for (let attempt = 0; attempt < 10; ++attempt) {
                const [text] = this.generateFromATNSequence(start, start.stopState!, addSpace);
                result = text;
                if (tokenType === Token.INVALID_TYPE || this.isTokenText(text, tokenType)) {
                    return result;
                }
            }

            return result;
        } finally {
            this.inLexer = wasInLexer;
        }
    }

    /**
     * Checks whether a generated token text is recognized as a single token of the expected type. This avoids
     * ambiguous lexer rules, where a generated string is recognized by a higher-priority token rule instead of
     * the token the parser expects.
     *
     * @param text The generated token text.
     * @param tokenType The expected token type.
     *
     * @returns True if the text is recognized as exactly the expected token.
     */
    private isTokenText(text: string, tokenType: number): boolean {
        const lexer = new PredicateLexerInterpreter("<sentence-generator>", this.lexerData,
            CharStream.fromString(text), this.lexerPredicates, this.runPredicate);
        const tokenStream = new CommonTokenStream(lexer);
        tokenStream.fill();
        const tokens = tokenStream.getTokens().filter((token) => {
            return token.channel === Token.DEFAULT_CHANNEL;
        });

        return tokens.length === 2 && tokens[0].type === tokenType && tokens[1].type === Token.EOF;
    }

    /**
     * Picks a random entry from all possible alternatives. Each alt gets a specific weight depending on its
     * previous invocations (the higher the invocation count the smaller the weight).
     *
     * If a decision is blocked by a failing predicate then an attempt is made to select another random decision.
     * If none is left for consideration then an empty string is returned.
     *
     * @param state The state from which to select on decision.
     * @param addSpace If true a space char is added between each ATN node label.
     *
     * @returns The generated string.
     */
    private generateFromDecisionState(state: DecisionState, addSpace: boolean): string {
        let result: string;
        let blocked: boolean; // Current decision blocked by a predicate?

        do {
            const decision = this.getRandomDecision(state);
            if (decision < 0) {
                return "";
            }

            // The alt counts are initialized in the call above if they don't exist yet.
            const decisionCounts = this.inLexer
                ? this.lexerDecisionCounts
                : this.parserDecisionCounts;
            const altCounts = decisionCounts.get(state.decision)!;
            ++altCounts[decision];

            let endState: ATNState;
            switch ((state.constructor as typeof ATNState).stateType) {
                case ATNState.STAR_BLOCK_START:
                case ATNState.BLOCK_START: {
                    if (!(state instanceof BlockStartState)) {
                        throw new Error("Unhandled state type in sentence generator");
                    }
                    endState = state.endState!;
                    break;
                }

                case ATNState.PLUS_BLOCK_START: {
                    if (!(state instanceof PlusBlockStartState)) {
                        throw new Error("Unhandled state type in sentence generator");
                    }
                    endState = state.loopBackState;
                    break;
                }

                default: {
                    throw new Error("Unhandled state type in sentence generator");
                }
            }

            [result, blocked] = this.generateFromATNSequence(state.transitions[decision].target, endState, addSpace);
            if (blocked) {
                altCounts[decision] = 1e6; // Set a large execution count to effectively disable this decision.
            }
        } while (blocked);

        return result;
    }

    /**
     * Determines a random decision (one of the outgoing transitions) depending on the already taken
     * transitions. If the decision state has an exit state (for ?, * and + operators) this exit state
     * always has a weight of 1, so it will always serve as exit point if other weights become to low.
     *
     * @param state The decision state to examine.
     *
     * @returns A random decision index.
     */
    private getRandomDecision(state: DecisionState): number {
        const decisionCounts = this.inLexer ? this.lexerDecisionCounts : this.parserDecisionCounts;

        const weights = new Array<number>(state.transitions.length).fill(1);
        let altCounts = decisionCounts.get(state.decision);
        if (!altCounts) {
            altCounts = new Array<number>(state.transitions.length).fill(0);
            decisionCounts.set(state.decision, altCounts);
        } else {
            for (let i = 0; i < altCounts.length; ++i) {
                weights[i] = Math.pow(this.convergenceFactor, altCounts[i]);
            }
        }

        const sum = weights.reduce((accumulated, current) => {
            return accumulated + current;
        });

        let randomValue = Math.random() * sum;
        let randomIndex = 0;
        while (randomIndex < altCounts.length) {
            randomValue -= weights[randomIndex];
            if (randomValue < 0) {
                return randomIndex;
            }
            ++randomIndex;
        }

        return -1;
    }

    /**
     * Goes through all transitions of the given state to find a loop end state.
     *
     * @param state The state to go from.
     *
     * @returns The found state or undefined.
     */
    private loopEnd(state: ATNState): ATNState | undefined {
        for (const transition of state.transitions) {
            if ((transition.target.constructor as typeof ATNState).stateType === ATNState.LOOP_END) {
                return transition.target;
            }
        }

        return undefined;
    }

    private blockStart(state: StarLoopEntryState): StarBlockStartState | undefined {
        for (const transition of state.transitions) {
            if (transition.target instanceof StarBlockStartState) {
                return transition.target;
            }
        }
    }

    /**
     * Returns the value at the given index. In order to avoid converting large intervals
     * into equally large arrays we take a different approach here to find the value.
     * It's assumed the given index is always in range.
     *
     * @param set The interval set from which to return a value.
     * @param index The value index in this set.
     *
     * @returns The value at index `index`.
     */
    private getIntervalElement(set: IntervalSet, index: number): number {
        let runningIndex = 0;
        for (const interval of set) {
            const intervalSize = interval.stop - interval.start + 1;
            if (index < runningIndex + intervalSize) {
                return interval.start + index - runningIndex;
            }
            runningIndex += intervalSize;
        }

        return runningIndex;
    }

    private getRandomCharacterFromInterval(set: IntervalSet): string {
        //const randomBlockSet = randomCodeBlocks();
        const validSet = SentenceGenerator.printableUnicode.and(set);
        if (validSet.length === 0) {
            // Very likely just a single script or a simple set of elements.
            return String.fromCodePoint(this.getIntervalElement(set, Math.floor(Math.random() * set.length)));
        }

        return String.fromCodePoint(this.getIntervalElement(validSet, Math.floor(Math.random() * validSet.length)));
    }

    private getRandomLoopCount(forPlusLoop: boolean): number {
        let min = this.inLexer ? this.minLexerIterations : this.minParserIterations;
        if (forPlusLoop && min === 0) {
            min = 1;
        }
        const max = this.inLexer ? this.maxLexerIterations : this.maxParserIterations;

        return Math.floor(Math.random() * (max - min + 1) + min);
    }
}
