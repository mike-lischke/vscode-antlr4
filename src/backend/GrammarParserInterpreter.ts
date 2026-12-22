/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { BaseSymbol, VariableSymbol, ScopedSymbol, BlockSymbol } from "antlr4-c3";
import {
    ATNState, Lexer, ParserInterpreter, ParserRuleContext, RecognitionException,
    TerminalNode, TokenStream, Transition,
} from "antlr4ng";
import type { IInterpreterData } from "antlr4ng";

import { grammarRules, grammarTokens } from "../language-service/syntax/GrammarSyntaxParser.js";
import { BackendUtils } from "./BackendUtils.js";
import {
    ContextSymbolTable,
} from "./ContextSymbolTable.js";
import { LexerPredicateSymbol } from "./parser-symbols/LexerPredicateSymbol.js";
import { ParserPredicateSymbol } from "./parser-symbols/ParserPredicateSymbol.js";
import { LexerActionSymbol } from "./parser-symbols/LexerActionSymbol.js";
import { ParserActionSymbol } from "./parser-symbols/ParserActionSymbol.js";
import { EbnfSuffixSymbol } from "./parser-symbols/EbnfSuffixSymbol.js";
import { RuleReferenceSymbol } from "./parser-symbols/RuleReferenceSymbol.js";
import { RuleSymbol } from "./parser-symbols/RuleSymbol.js";

import { SourceContext } from "./SourceContext.js";
import { PredicateFunction } from "../types.js";

export enum RunMode {
    Normal,
    StepIn,
    StepOver,
    StepOut
}

export interface IInternalStackFrame {
    name: string;
    source?: string;
    context?: ParserRuleContext;
    current: BaseSymbol[];
    next: BaseSymbol[];
}

export class GrammarParserInterpreter extends ParserInterpreter {
    public breakPoints = new Set<ATNState>();
    public callStack: IInternalStackFrame[] = [];
    public pauseRequested = false;

    private startIsLeftRecursiveRule = false;
    private predicates: string[] = [];

    public constructor(
        private eventSink: (event: string | symbol, ...args: unknown[]) => void,
        private runPredicate: PredicateFunction | undefined,
        private mainContext: SourceContext | undefined,
        parserData: IInterpreterData,
        input: TokenStream,
        predicates?: string[]) {

        super(mainContext?.fileName ?? "<grammar>", parserData.vocabulary, parserData.ruleNames, parserData.atn,
            input);

        if (predicates) {
            this.predicates = [...predicates];
        } else if (mainContext) {
            this.predicates = mainContext.symbolTable.getNestedSymbolsOfTypeSync(ParserPredicateSymbol).map(
                (symbol) => {
                    return symbol.context?.getText() ?? "";
                });
        }
    }

    public start(startRuleIndex: number): ParserRuleContext {
        this.pauseRequested = false;
        this.callStack = [];
        const startRuleStartState = this.atn.ruleToStartState[startRuleIndex];
        if (startRuleStartState) {
            this.rootContext = this.createInterpreterRuleContext(null, ATNState.INVALID_STATE_NUMBER, startRuleIndex);
            if (startRuleStartState.isLeftRecursiveRule) {
                this.enterRecursionRule(this.rootContext, startRuleStartState.stateNumber, startRuleIndex, 0);
            } else {
                this.enterRule(this.rootContext, startRuleStartState.stateNumber, startRuleIndex);
            }
            this.startIsLeftRecursiveRule = startRuleStartState.isLeftRecursiveRule;
        }

        return this.rootContext;
    }

    /**
     * Resume parsing from the current ATN state until the end or we hit a breakpoint.
     *
     * @param runMode The mode to use for further run.
     *
     * @returns The context with which we ended the run.
     */
    public continue(runMode: RunMode): ParserRuleContext {
        // Need the current step depth for step over/out.
        const stackDepth = this.callStack.length;

        // If we are not going to jump into a rule then make step over a step in.
        // This way we can use step over exclusively for rule processing.
        let p = this.atnState;
        if (p.transitions[0].transitionType !== Transition.RULE && runMode === RunMode.StepOver) {
            runMode = RunMode.StepIn;
        }

        // We don't stop directly on the break point state but on the next rule/non-epsilon transition.
        let breakPointPending = false;
        while (true) {
            if (this.pauseRequested) {
                this.pauseRequested = false;
                runMode = RunMode.StepIn; // Stop at next possible position.
            }

            if (this.breakPoints.has(p) && (p.constructor as typeof ATNState).stateType !== ATNState.RULE_STOP) {
                // Don't mark a pending rule end break point here. That has already been handled.
                breakPointPending = true;
                runMode = RunMode.StepIn;
            }

            switch ((p.constructor as typeof ATNState).stateType) {
                case ATNState.RULE_STOP: {
                    if (this.context!.isEmpty()) {
                        // End of start rule.
                        if (this.startIsLeftRecursiveRule) {
                            const result = this.context!;
                            const parentContext = this.parentContextStack.pop()!;
                            this.unrollRecursionContexts(parentContext[0]);
                            this.eventSink("end");

                            return result;
                        } else {
                            this.exitRule();
                            this.eventSink("end");

                            return this.rootContext;
                        }
                    }

                    this.callStack.pop();
                    this.visitRuleStopState(p);
                    if ((runMode === RunMode.StepOut && stackDepth === this.callStack.length + 1)
                        || (runMode === RunMode.StepOver && stackDepth === this.callStack.length)) {
                        // Reached the rule end right before a step over/out.
                        // Continue with step-in to stop at the next work item.
                        runMode = RunMode.StepIn;
                    }
                    break;
                }

                case ATNState.RULE_START: {
                    const ruleName = this.ruleNameFromIndex(this.atnState.ruleIndex);
                    if (ruleName) {
                        if (!this.mainContext) {
                            this.callStack.push({
                                name: ruleName,
                                current: [],
                                next: [],
                                source: undefined,
                                context: this.context ?? undefined,
                            });
                        } else {
                            const ruleSymbol = this.mainContext.resolveSymbol(ruleName);
                            if (ruleSymbol) {
                                // Get the source name from the symbol's symbol table (which doesn't
                                // necessarily correspond to the one we have set for the debugger).
                                const st = ruleSymbol.symbolTable as ContextSymbolTable;
                                this.callStack.push({
                                    name: ruleName,
                                    current: [ruleSymbol],
                                    next: [ruleSymbol],
                                    source: st.owner ? st.owner.fileName : undefined,
                                    context: this.context ?? undefined,
                                });
                            } else {
                                throw new Error("Cannot find rule \"" + ruleName + "\" - debugging aborted.");
                            }
                        }
                    }
                    // [fall-through]
                }

                default: {
                    try {
                        this.visitState(p);
                    } catch (e) {
                        if (e instanceof RecognitionException) {
                            this.state = this.atn.ruleToStopState[p.ruleIndex]!.stateNumber;
                            this.errorHandler.reportError(this, e);
                            this.recover(e);
                        } else {
                            throw e;
                        }
                    }
                    break;
                }
            }

            // Update the list of next symbols if there's a label or rule ahead.
            p = this.atnState;
            if (p.transitions.length === 1) {
                const transition = p.transitions[0];
                switch (transition.transitionType) {
                    case Transition.RULE:
                    case Transition.ATOM:
                    case Transition.NOT_SET:
                    case Transition.RANGE:
                    case Transition.SET:
                    case Transition.WILDCARD: {
                        const lastStackFrame = this.callStack[this.callStack.length - 1];
                        lastStackFrame.current = lastStackFrame.next;
                        this.computeNextSymbols(lastStackFrame, transition);
                        if (runMode === RunMode.StepIn) {
                            if (breakPointPending) {
                                this.eventSink("stopOnBreakpoint");
                            } else {
                                this.eventSink("stopOnStep");
                            }

                            return this.rootContext;
                        }
                        break;
                    }

                    case Transition.EPSILON: { // Stop on the rule's semicolon.
                        if ((transition.target.constructor as typeof ATNState).stateType === ATNState.RULE_STOP) {
                            const isBreakPoint = this.breakPoints.has(transition.target);
                            if (runMode === RunMode.StepIn || isBreakPoint) {
                                const lastStackFrame = this.callStack[this.callStack.length - 1];
                                lastStackFrame.current = lastStackFrame.next;
                                this.computeNextSymbols(lastStackFrame, transition);
                                if (isBreakPoint) {
                                    this.eventSink("stopOnBreakpoint");
                                } else {
                                    this.eventSink("stopOnStep");
                                }

                                return this.rootContext;
                            }
                        }

                        break;
                    }

                    default:
                }
            }
        }
    }

    public override sempred(_localctx: ParserRuleContext | null, ruleIndex: number, predIndex: number): boolean {
        if (this.runPredicate) {
            if (predIndex < this.predicates.length) {
                let predicate = this.predicates[predIndex];
                if (predicate.length > 2) {
                    predicate = predicate.substring(1, predicate.length - 1); // Remove outer curly braces.
                    try {
                        return this.runPredicate(predicate);
                    } catch (e) {
                        throw new Error(`There was an error while evaluating predicate "${predicate}". ` +
                            "Evaluation returned: " + String(e), { cause: e });
                    }
                }
            }
        }

        return true;
    }

    public override action(_localctx: ParserRuleContext | null, _ruleIndex: number, _actionIndex: number): void {
        // not used yet
    }

    private ruleNameFromIndex(ruleIndex: number): string | undefined {
        if (ruleIndex < 0 || ruleIndex >= this.ruleNames.length) {
            return;
        }

        return this.ruleNames[ruleIndex];
    }

    /**
     * Determines which symbols correspond to the target state we reach from the given transition.
     * Even though the prediction algorithm determines a single path through the ATN we may get
     * more than one result for ambiguities, since at the moment we only know a part of the path.
     *
     * @param frame The frame from which to compute the next symbol list.
     * @param transition The transition to the next ATN state for which we want the symbol.
     */
    private computeNextSymbols(frame: IInternalStackFrame, transition: Transition) {
        frame.next = [];

        const terminalMatches = (node: TerminalNode): boolean => {
            const type = this.tokenIndexFromName(node.symbol.text!);
            const currentType = this.inputStream.LA(1);
            const tokenSource = this.inputStream.tokenSource;
            if (type === currentType && tokenSource instanceof Lexer
                && transition.matches(currentType, tokenSource.options.minCodePoint,
                    tokenSource.options.maxCodePoint)) {
                return true;
            }

            return false;
        };

        for (const source of frame.current) {
            const candidates = this.nextCandidates(source);
            for (const candidate of candidates) {
                if (candidate instanceof RuleReferenceSymbol) {
                    frame.next.push(candidate);
                } else {
                    if (candidate.name === ";") { // Special case: end of rule.
                        frame.next.push(candidate);
                    } else if (candidate.context instanceof ParserRuleContext
                        && candidate.context.ruleIndex === grammarRules.RULE_terminalDef) {
                        const token = BackendUtils.terminalNode(candidate.context, grammarTokens.TOKEN_REF);
                        if (token && terminalMatches(token)) {
                            frame.next.push(candidate);
                        }
                    } else if (candidate.context instanceof TerminalNode) {
                        if (terminalMatches(candidate.context)) {
                            frame.next.push(candidate);
                        }
                    }
                }
            }
        }
    }

    /**
     * @param start The symbol to start searching from.
     * @returns A list of reachable leaf symbols from the given symbol.
     */
    private nextCandidates(start: BaseSymbol): BaseSymbol[] {
        const result: BaseSymbol[] = [];

        // We can get a rule symbol as start, which means we want to get the candidates
        // from the rule's block, instead its sibling (which is another rule).
        let next: BaseSymbol | undefined;
        if (start instanceof RuleSymbol) {
            next = start.children[1]; // 3 children in a rule: the colon, the rule block and the semicolon.
        } else {
            // unknown other case. Continue with the next directly following symbol.
            next = start.nextSibling;

            // Check EBNF suffixes first.
            if (next instanceof EbnfSuffixSymbol) {
                switch (next.name[0]) {
                    case "?": { // The previous symbol was optional. We are done with it.
                        next = next.nextSibling;
                        break;
                    }

                    case "+":
                    case "*": { // A loop - the previous symbol is again a candidate.
                        result.push(start);
                        next = next.nextSibling;
                        break;
                    }

                    default: {
                        break;
                    }
                }
            } else if (next instanceof VariableSymbol) {
                // Skip over variables (element labels) and their operator.
                next = next.nextSibling;
                if (next) {
                    next = next.nextSibling;
                }
            } else if (next instanceof ParserActionSymbol || next instanceof LexerActionSymbol) {
                // Also skip over action blocks.
                next = next.nextSibling;
            } else if (next instanceof ParserPredicateSymbol || next instanceof LexerPredicateSymbol) {
                // Need 2 skips for predicates.
                next = next.nextSibling;
                if (next) {
                    next = next.nextSibling;
                }
            }

            if (!next) {
                // Nothing more in the current alt. Walk up the parent chain until we find a block with content.
                let block = start;
                while (true) {
                    if (block.parent instanceof RuleSymbol && block.lastSibling) {
                        result.push(block.lastSibling); // The semicolon.

                        return result;
                    }

                    block = (block.parent as ScopedSymbol).parent!;
                    next = block.nextSibling;
                    if (next) {
                        if (next instanceof EbnfSuffixSymbol) {
                            switch (next.name[0]) {
                                case "?": {
                                    next = next.nextSibling;
                                    break;
                                }

                                case "+":
                                case "*": {
                                    // Include the candidates from the previous block again.
                                    if (block instanceof ScopedSymbol) {
                                        result.push(...this.candidatesFromBlock(block));
                                    }
                                    next = next.nextSibling;
                                    break;
                                }

                                default: {
                                    break;
                                }
                            }
                        }

                        if (next) {
                            break;
                        }
                    }
                }
            }
        }

        if (next instanceof BlockSymbol) {
            result.push(...this.candidatesFromBlock(next));
        } else {
            result.push(next);
        }

        // Check cardinality which allows optional elements.
        next = next.nextSibling;
        if (next instanceof EbnfSuffixSymbol) {
            if (next.name.startsWith("?") || next.name.startsWith("*")) {
                const subResult = this.nextCandidates(next);
                result.push(...subResult);
            }
        }

        return result;
    }

    private candidatesFromBlock(block: ScopedSymbol): BaseSymbol[] {
        const result: BaseSymbol[] = [];
        for (const symbol of block.children) {
            let next = (symbol instanceof ScopedSymbol) ? symbol.firstChild : undefined;
            if (next instanceof VariableSymbol) { // Jump over variable assignments.
                next = next.nextSibling;
                if (next) {
                    next = next.nextSibling;
                }
            } else if (next instanceof ParserActionSymbol || next instanceof LexerActionSymbol) {
                // Also skip over action blocks.
                next = next.nextSibling;
            } else if (next instanceof ParserPredicateSymbol || next instanceof LexerPredicateSymbol) {
                // Need 2 skips for predicates.
                next = next.nextSibling;
                if (next) {
                    next = next.nextSibling;
                }
            }

            if (next) {
                if (next instanceof BlockSymbol) {
                    result.push(...this.candidatesFromBlock(next));
                } else {
                    result.push(next);
                }

                // Check cardinality which allows optional elements.
                next = next.nextSibling;
                if (next instanceof EbnfSuffixSymbol) {
                    if (next.name.startsWith("?") || next.name.startsWith("*")) {
                        const subResult = this.nextCandidates(next);
                        result.push(...subResult);
                    }
                }
            }
        }

        return result;
    }

    private tokenIndexFromName(tokenName: string): number {
        const vocab = this.vocabulary;
        for (let i = 0; i <= vocab.maxTokenType; ++i) {
            if (vocab.getSymbolicName(i) === tokenName) {
                return i;
            }
        }

        // Implicit literals don't have a symbolic name.
        // Therefore we do another search run here for the literal "name".
        for (let i = 0; i <= vocab.maxTokenType; ++i) {
            if (vocab.getLiteralName(i) === tokenName) {
                return i;
            }
        }

        return -1;
    }
}
