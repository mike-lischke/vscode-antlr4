/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParserRuleContext, TerminalNode } from "antlr4ng";

import { CodeActionKind, RefactoringCommand } from "../api/types.js";
import type {
    ICodeAction, IImprovement, ILeftRecursionConversionRequest, IPosition, IRefactoringResult, IWorkspaceEdit,
} from "../api/types.js";
import { grammarRules, grammarTokens } from "../syntax/GrammarSyntaxParser.js";
import { offsetAt } from "../workspace/ls-utilities.js";
import { GrammarSyntaxHelpers } from "./GrammarSyntaxHelpers.js";
import type {
    ILeftRecursionAlternative, ILeftRecursionElement, ILeftRecursionRuleInfo, IOffsetEdit, ILoopLevel,
    IRefactoringContext, IRuleDefinition,
} from "./RefactoringTypes.js";

interface IRightRecursionAlternative {
    kind: "base" | "recursive" | "unsupported";
    text: string;
    prefixText: string;
    label?: string;
}

interface IRightRecursionPlan {
    recognized: boolean;
    edit?: IWorkspaceEdit;
    reason?: string;
}

/** Converts parser rules between left-recursive, right-recursive and non-recursive forms. */
export class LeftRecursionRefactoring {
    /**
     * Computes the left-recursion related code actions for the rule at the given position.
     *
     * @param context The parsed grammar.
     * @param position The cursor position.
     *
     * @returns The applicable code actions, including disabled actions with refusal reasons.
     */
    public static analyze(context: IRefactoringContext, position: IPosition): ICodeAction[] {
        const definitions = GrammarSyntaxHelpers.ruleDefinitions(context.tree);
        const rule = LeftRecursionRefactoring.ruleAtPosition(context.text, definitions, position);
        if (!rule) {
            return [];
        }

        const info = LeftRecursionRefactoring.analyzeRule(context.text, rule, definitions);
        const actions: ICodeAction[] = [];
        if (info.indirectlyLeftRecursive) {
            const reason = "Indirect left recursion is not supported. Break the cycle first.";
            actions.push(LeftRecursionRefactoring.disabledAction("Convert to left recursion", reason));
            actions.push(LeftRecursionRefactoring.disabledAction("Convert to precedence cascade", reason));
            actions.push(LeftRecursionRefactoring.disabledAction("Convert to EBNF loops", reason));

            return actions;
        }

        if (info.directlyLeftRecursive) {
            const cascade = LeftRecursionRefactoring.planCascade(context, info);
            actions.push(cascade.edit
                ? LeftRecursionRefactoring.enabledAction("Convert to precedence cascade", cascade.edit)
                : LeftRecursionRefactoring.disabledAction("Convert to precedence cascade",
                    cascade.reason ?? "The rule cannot be converted to a precedence cascade."));

            const loops = LeftRecursionRefactoring.planLoops(context, info);
            actions.push(loops.edit
                ? LeftRecursionRefactoring.enabledAction("Convert to EBNF loops", loops.edit)
                : LeftRecursionRefactoring.disabledAction("Convert to EBNF loops",
                    loops.reason ?? "The rule cannot be converted to EBNF loops."));

            actions.push({
                title: "Edit precedence table",
                kind: CodeActionKind.RefactorRewrite,
                command: {
                    title: "Edit precedence table",
                    command: RefactoringCommand.ShowPrecedenceAssistant,
                    arguments: [{ uri: context.uri, position }],
                },
            });

            return actions;
        }

        const conversion = LeftRecursionRefactoring.planToLeftRecursion(context, rule, definitions);
        if (conversion.recognized) {
            actions.push(conversion.edit
                ? LeftRecursionRefactoring.enabledAction("Convert to left recursion", conversion.edit)
                : LeftRecursionRefactoring.disabledAction("Convert to left recursion",
                    conversion.reason ?? "The rule cannot be converted to left recursion."));
        }

        const rightConversion = LeftRecursionRefactoring.planRightRecursion(context, rule);
        if (rightConversion.recognized) {
            actions.push(rightConversion.edit
                ? LeftRecursionRefactoring.enabledAction("Convert right recursion to EBNF loops", rightConversion.edit)
                : LeftRecursionRefactoring.disabledAction("Convert right recursion to EBNF loops",
                    rightConversion.reason ?? "The rule cannot be converted to EBNF loops."));
        }

        return actions;
    }

    /**
     * Collects improvements for directly recursive rules, such as removing direct left recursion as EBNF loops.
     *
     * @param context The parsed grammar.
     *
     * @returns The recursion-related improvements.
     */
    public static improvements(context: IRefactoringContext): IImprovement[] {
        const definitions = GrammarSyntaxHelpers.ruleDefinitions(context.tree);
        const result: IImprovement[] = [];
        for (const definition of definitions) {
            if (definition.lexerRule) {
                continue;
            }

            const info = LeftRecursionRefactoring.analyzeRule(context.text, definition, definitions);
            if (!info.directlyLeftRecursive || info.indirectlyLeftRecursive) {
                continue;
            }

            const loops = LeftRecursionRefactoring.planLoops(context, info);
            if (!loops.edit) {
                continue;
            }

            const range = GrammarSyntaxHelpers.toRange(context.text,
                GrammarSyntaxHelpers.startOffset(definition.spec),
                GrammarSyntaxHelpers.ruleEndOffset(definition));
            result.push({
                id: `removeLeftRecursion:${definition.name}`,
                range,
                title: "Remove left recursion",
                description: `Rewrite the directly left-recursive rule '${definition.name}' as EBNF loops. ` +
                    "This changes the parse tree shape; verify the generated parser on sample inputs.",
                edit: loops.edit,
            });
        }

        return result;
    }

    /**
     * Applies a left-recursion conversion request.
     *
     * @param context The parsed grammar.
     * @param request The conversion request.
     *
     * @returns The workspace edit or a refusal reason.
     */
    public static apply(context: IRefactoringContext,
        request: ILeftRecursionConversionRequest): IRefactoringResult {
        const definitions = GrammarSyntaxHelpers.ruleDefinitions(context.tree);
        const rule = LeftRecursionRefactoring.ruleAtPosition(context.text, definitions, request.position);
        if (!rule) {
            return { reason: "No parser rule at this position." };
        }

        if (request.kind === "toLeftRecursion") {
            const conversion = LeftRecursionRefactoring.planToLeftRecursion(context, rule, definitions);

            return LeftRecursionRefactoring.resultOf(conversion.edit, conversion.reason);
        }

        if (request.kind === "rightRecursionToLoops") {
            const conversion = LeftRecursionRefactoring.planRightRecursion(context, rule);

            return LeftRecursionRefactoring.resultOf(conversion.edit, conversion.reason);
        }

        const info = LeftRecursionRefactoring.analyzeRule(context.text, rule, definitions);
        if (info.indirectlyLeftRecursive) {
            return { reason: "Indirect left recursion is not supported. Break the cycle first." };
        }

        if (!info.directlyLeftRecursive) {
            return { reason: `The rule '${rule.name}' is not directly left-recursive.` };
        }

        const result = request.kind === "toPrecedenceCascade"
            ? LeftRecursionRefactoring.planCascade(context, info)
            : LeftRecursionRefactoring.planLoops(context, info);

        return LeftRecursionRefactoring.resultOf(result.edit, result.reason);
    }

    /**
     * Analyzes a parser rule for direct and indirect left recursion.
     *
     * @param text The document text.
     * @param definition The rule definition.
     * @param allDefinitions All rule definitions of the grammar.
     *
     * @returns The left-recursion analysis.
     */
    public static analyzeRule(text: string, definition: IRuleDefinition,
        allDefinitions: IRuleDefinition[]): ILeftRecursionRuleInfo {
        const labeledAlts = GrammarSyntaxHelpers.ruleAlternatives(definition);
        const alternatives = labeledAlts.map((labeledAlt, index) => {
            return LeftRecursionRefactoring.analyzeAlternative(text, definition.name, labeledAlt, index,
                labeledAlts.length);
        });
        const directlyLeftRecursive = alternatives.some((alternative) => {
            return alternative.kind === "infix" || alternative.kind === "postfix";
        });
        const indirectlyLeftRecursive = LeftRecursionRefactoring.isIndirectLeftRecursion(
            definition.name, allDefinitions);

        return { definition, alternatives, directlyLeftRecursive, indirectlyLeftRecursive };
    }

    private static analyzeAlternative(text: string, ruleName: string, labeledAlt: ParserRuleContext, index: number,
        altCount: number): ILeftRecursionAlternative {
        const alternative = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_alternative)
            ?? labeledAlt;
        const elements = GrammarSyntaxHelpers.childContexts(alternative, grammarRules.RULE_element).map((context) => {
            return LeftRecursionRefactoring.elementParts(text, ruleName, context);
        });
        const selfIndices = elements.map((element, elementIndex) => {
            return element.isSelfReference ? elementIndex : -1;
        }).filter((elementIndex) => {
            return elementIndex >= 0;
        });

        let kind: ILeftRecursionAlternative["kind"] = "unsupported";
        if (elements.length >= 3 && selfIndices.length === 2
            && selfIndices[0] === 0 && selfIndices[1] === elements.length - 1) {
            kind = "infix";
        } else if (elements.length >= 2 && selfIndices.length === 1) {
            if (selfIndices[0] === 0) {
                kind = "postfix";
            } else if (selfIndices[0] === elements.length - 1) {
                kind = "prefix";
            }
        } else if (selfIndices.length === 0) {
            kind = "primary";
        }

        const labelIdentifier = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_identifier);
        const label = labelIdentifier ? GrammarSyntaxHelpers.identifierText(labelIdentifier) : undefined;
        const associativity = LeftRecursionRefactoring.hasRightAssocOption(alternative) ? "right" : "left";
        const alternativeText = elements.length > 0
            ? LeftRecursionRefactoring.elementsText(text, elements, 0, elements.length)
            : "";
        let operatorText: string | undefined;
        if (kind === "infix") {
            operatorText = text.substring(GrammarSyntaxHelpers.endOffset(elements[0].info.context),
                GrammarSyntaxHelpers.startOffset(elements[elements.length - 1].info.context)).trim();
        } else if (kind === "prefix") {
            operatorText = LeftRecursionRefactoring.elementsText(text, elements, 0, elements.length - 1);
        } else if (kind === "postfix") {
            operatorText = LeftRecursionRefactoring.elementsText(text, elements, 1, elements.length);
        }

        const result: ILeftRecursionAlternative = {
            context: labeledAlt,
            alternative,
            elements,
            kind,
            altNum: index + 1,
            precedence: altCount - index,
            associativity,
            text: alternativeText,
        };
        if (label !== undefined) {
            result.label = label;
        }
        if (operatorText !== undefined) {
            result.operatorText = operatorText;
        }

        return result;
    }

    private static elementParts(text: string, ruleName: string, context: ParserRuleContext): ILeftRecursionElement {
        const info = GrammarSyntaxHelpers.elementInfo(text, context);
        const reference = LeftRecursionRefactoring.elementRuleReference(context);

        return {
            info,
            isSelfReference: reference?.name === ruleName,
            referencesSelf: LeftRecursionRefactoring.containsRuleReference(context, ruleName),
            hasSuffix: GrammarSyntaxHelpers.elementHasSuffix(context),
        };
    }

    private static elementRuleReference(element: ParserRuleContext): { name: string; label?: string; } | undefined {
        if (GrammarSyntaxHelpers.elementHasSuffix(element)) {
            return undefined;
        }

        const labeledElement = GrammarSyntaxHelpers.childContext(element, grammarRules.RULE_labeledElement);
        let atom: ParserRuleContext | undefined;
        let label: string | undefined;
        if (labeledElement) {
            const labelIdentifier = GrammarSyntaxHelpers.childContext(labeledElement, grammarRules.RULE_identifier);
            label = labelIdentifier ? GrammarSyntaxHelpers.identifierText(labelIdentifier) : undefined;
            atom = GrammarSyntaxHelpers.childContext(labeledElement, grammarRules.RULE_atom);
        } else {
            atom = GrammarSyntaxHelpers.childContext(element, grammarRules.RULE_atom);
        }

        if (!atom) {
            return undefined;
        }

        const ruleRef = GrammarSyntaxHelpers.childContext(atom, grammarRules.RULE_ruleref);
        if (ruleRef?.children.length !== 1) {
            return undefined;
        }

        const terminal = ruleRef.children[0];
        if (!(terminal instanceof TerminalNode) || terminal.symbol.type !== grammarTokens.RULE_REF) {
            return undefined;
        }

        const result: { name: string; label?: string; } = { name: terminal.symbol.text ?? "" };
        if (label !== undefined) {
            result.label = label;
        }

        return result;
    }

    private static containsRuleReference(context: ParserRuleContext, ruleName: string): boolean {
        return GrammarSyntaxHelpers.descendantContexts(context).some((descendant) => {
            if (descendant.ruleIndex !== grammarRules.RULE_ruleref) {
                return false;
            }

            const terminal = GrammarSyntaxHelpers.terminalNode(descendant, grammarTokens.RULE_REF);

            return terminal?.symbol.text === ruleName;
        });
    }

    private static hasRightAssocOption(alternative: ParserRuleContext): boolean {
        const options = GrammarSyntaxHelpers.childContext(alternative, grammarRules.RULE_elementOptions);
        if (!options) {
            return false;
        }

        return GrammarSyntaxHelpers.contextsOfRule(options, grammarRules.RULE_elementOption).some((option) => {
            const tokens = GrammarSyntaxHelpers.tokenTexts(option);

            return tokens.length >= 3 && tokens[0] === "assoc" && tokens[tokens.length - 1] === "right";
        });
    }

    private static elementsText(text: string, elements: ILeftRecursionElement[], startIndex: number,
        endIndex: number): string {
        if (startIndex >= endIndex || endIndex > elements.length) {
            return "";
        }

        const start = GrammarSyntaxHelpers.startOffset(elements[startIndex].info.context);
        const end = GrammarSyntaxHelpers.endOffset(elements[endIndex - 1].info.context);

        return text.substring(start, end).trim();
    }

    private static isIndirectLeftRecursion(ruleName: string, definitions: IRuleDefinition[]): boolean {
        const edges = new Map<string, Set<string>>();
        for (const definition of definitions) {
            if (definition.lexerRule) {
                continue;
            }

            const targets = new Set<string>();
            for (const labeledAlt of GrammarSyntaxHelpers.ruleAlternatives(definition)) {
                const alternative = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_alternative)
                    ?? labeledAlt;
                const firstElement = GrammarSyntaxHelpers.childContext(alternative, grammarRules.RULE_element);
                if (firstElement) {
                    const reference = LeftRecursionRefactoring.elementRuleReference(firstElement);
                    if (reference && reference.name !== definition.name) {
                        targets.add(reference.name);
                    }
                }
            }
            edges.set(definition.name, targets);
        }

        const visit = (current: string, stack: Set<string>): boolean => {
            const targets = edges.get(current);
            if (!targets) {
                return false;
            }

            for (const target of targets) {
                if (target === ruleName) {
                    return true;
                }

                if (!stack.has(target)) {
                    stack.add(target);
                    if (visit(target, stack)) {
                        return true;
                    }
                    stack.delete(target);
                }
            }

            return false;
        };

        return visit(ruleName, new Set([ruleName]));
    }

    private static ruleAtPosition(text: string, definitions: IRuleDefinition[],
        position: IPosition): IRuleDefinition | undefined {
        const offset = offsetAt(text, position);

        return definitions.find((definition) => {
            if (definition.lexerRule) {
                return false;
            }

            return offset >= GrammarSyntaxHelpers.startOffset(definition.spec)
                && offset <= GrammarSyntaxHelpers.ruleEndOffset(definition);
        });
    }

    private static planToLeftRecursion(context: IRefactoringContext, definition: IRuleDefinition,
        definitions: IRuleDefinition[]): IRefactoringResult & { recognized: boolean; } {
        const info = LeftRecursionRefactoring.analyzeRule(context.text, definition, definitions);
        if (info.indirectlyLeftRecursive) {
            return {
                recognized: true,
                reason: "Indirect left recursion is not supported. Break the cycle first.",
            };
        }

        if (info.directlyLeftRecursive) {
            return { recognized: true, reason: `The rule '${definition.name}' is already left-recursive.` };
        }

        if (GrammarSyntaxHelpers.ruleHasComplexHeader(definition)) {
            return {
                recognized: true,
                reason: "Rules with arguments, options or named actions cannot be converted.",
            };
        }

        const definitionsByName = new Map(definitions.map((candidate) => {
            return [candidate.name, candidate] as const;
        }));
        const chain: ILoopLevel[] = [];
        let current = definition;
        while (true) {
            const level = LeftRecursionRefactoring.loopLevel(context.text, current);
            if (!level) {
                break;
            }

            chain.push(level);
            if (!level.prefixRule) {
                break;
            }

            const nextDefinition = definitionsByName.get(level.prefixRule);
            if (!nextDefinition || chain.some((entry) => {
                return entry.definition.name === nextDefinition.name;
            })) {
                break;
            }

            current = nextDefinition;
        }

        if (chain.length === 0) {
            return { recognized: false };
        }

        for (const level of chain.slice(1)) {
            if (GrammarSyntaxHelpers.ruleHasComplexHeader(level.definition)) {
                return {
                    recognized: true,
                    reason: `The rule '${level.definition.name}' has a complex header and cannot be merged.`,
                };
            }

            if (LeftRecursionRefactoring.hasExternalReference(context, level.definition, chain)) {
                return {
                    recognized: true,
                    reason: `The rule '${level.definition.name}' is referenced outside the cascade and cannot be ` +
                        "merged.",
                };
            }
        }

        const ruleName = definition.name;
        const recursiveAlternatives: string[] = [];
        for (let index = chain.length - 1; index >= 0; index--) {
            const level = chain[index];
            const operatorText = level.operatorTexts.length === 1
                ? level.operatorTexts[0]
                : `(${level.operatorTexts.join(" | ")})`;
            const assocPrefix = level.associativity === "right" ? "<assoc=right> " : "";
            let alternative = `${assocPrefix}${ruleName} ${operatorText} ${ruleName}`;
            if (level.label) {
                alternative += ` # ${level.label}`;
            }
            recursiveAlternatives.push(alternative);
        }

        const primaryText = chain[chain.length - 1].prefixText;
        const alternatives = [...recursiveAlternatives, primaryText];
        const lineEnding = GrammarSyntaxHelpers.lineEnding(context.text);
        const ruleStart = GrammarSyntaxHelpers.startOffset(definition.spec);
        const indent = GrammarSyntaxHelpers.indentationAt(context.text, ruleStart);
        const header = LeftRecursionRefactoring.ruleHeader(context.text, definition);
        const newText = LeftRecursionRefactoring.formatRule(header, alternatives, indent, lineEnding, false);

        const edits: IOffsetEdit[] = [{
            start: ruleStart,
            end: GrammarSyntaxHelpers.ruleEndOffset(definition),
            newText,
        }];
        for (const level of chain.slice(1)) {
            edits.push(LeftRecursionRefactoring.ruleRemovalEdit(context.text, level.definition));
        }

        return { recognized: true, edit: LeftRecursionRefactoring.toWorkspaceEdit(context, edits) };
    }

    private static loopLevel(text: string, definition: IRuleDefinition): ILoopLevel | undefined {
        const labeledAlts = GrammarSyntaxHelpers.ruleAlternatives(definition);
        if (labeledAlts.length !== 1) {
            return undefined;
        }

        const labeledAlt = labeledAlts[0];
        const alternative = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_alternative) ?? labeledAlt;
        const elements = GrammarSyntaxHelpers.childContexts(alternative, grammarRules.RULE_element);
        if (elements.length < 2) {
            return undefined;
        }

        const loopElement = elements[elements.length - 1];
        const suffix = LeftRecursionRefactoring.loopSuffix(loopElement);
        if (suffix !== "*" && suffix !== "?" && suffix !== "+") {
            return undefined;
        }

        const block = GrammarSyntaxHelpers.contextsOfRule(loopElement, grammarRules.RULE_block).at(0);
        if (!block) {
            return undefined;
        }

        const prefixElements = elements.slice(0, -1);
        const prefixInfos = prefixElements.map((element) => {
            return GrammarSyntaxHelpers.elementInfo(text, element);
        });
        const prefixKeys = prefixInfos.map((info) => {
            return info.key;
        });
        const prefixText = LeftRecursionRefactoring.elementsText(text,
            prefixElements.map((context) => {
                return LeftRecursionRefactoring.elementParts(text, definition.name, context);
            }), 0, prefixElements.length);

        let associativity: "left" | "right" | undefined;
        const operatorTexts: string[] = [];
        for (const blockAlternative of GrammarSyntaxHelpers.blockAlternatives(block)) {
            const blockElements = GrammarSyntaxHelpers.childContexts(blockAlternative, grammarRules.RULE_element);
            const blockInfos = blockElements.map((element) => {
                return GrammarSyntaxHelpers.elementInfo(text, element);
            });

            let operatorEnd = blockElements.length;
            let blockAssociativity: "left" | "right" | undefined;
            const trailingKeys = blockInfos.slice(-prefixKeys.length).map((info) => {
                return info.key;
            });
            if (blockElements.length > prefixKeys.length
                && trailingKeys.length === prefixKeys.length
                && trailingKeys.every((key, index) => {
                    return key === prefixKeys[index];
                })) {
                operatorEnd = blockElements.length - prefixKeys.length;
                blockAssociativity = "left";
            } else {
                const lastReference = blockElements.length > 1
                    ? LeftRecursionRefactoring.elementRuleReference(blockElements[blockElements.length - 1])
                    : undefined;
                if (lastReference?.name === definition.name) {
                    operatorEnd = blockElements.length - 1;
                    blockAssociativity = "right";
                }
            }

            if (!blockAssociativity || operatorEnd === 0) {
                return undefined;
            }

            if (associativity && associativity !== blockAssociativity) {
                return undefined;
            }
            associativity = blockAssociativity;

            const operatorText = LeftRecursionRefactoring.elementsText(text,
                blockElements.slice(0, operatorEnd).map((context) => {
                    return LeftRecursionRefactoring.elementParts(text, definition.name, context);
                }), 0, operatorEnd);
            if (operatorText.length === 0) {
                return undefined;
            }
            operatorTexts.push(operatorText);
        }

        if (!associativity || operatorTexts.length === 0) {
            return undefined;
        }

        if (associativity === "left" && suffix !== "*") {
            return undefined;
        }
        if (associativity === "right" && suffix === "+") {
            return undefined;
        }

        const prefixRule = prefixElements.length === 1 ? prefixInfos[0].plainRuleReference : undefined;
        const labelIdentifier = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_identifier);
        const result: ILoopLevel = {
            definition,
            prefixText,
            operatorTexts,
            associativity,
        };
        if (prefixRule !== undefined) {
            result.prefixRule = prefixRule;
        }
        if (labelIdentifier) {
            result.label = GrammarSyntaxHelpers.identifierText(labelIdentifier);
        }

        return result;
    }

    private static loopSuffix(element: ParserRuleContext): string | undefined {
        const suffixContexts = GrammarSyntaxHelpers.contextsOfRule(element, grammarRules.RULE_ebnfSuffix);
        if (suffixContexts.length !== 1) {
            return undefined;
        }

        const terminals = GrammarSyntaxHelpers.collectTerminals(suffixContexts[0]);
        if (terminals.length !== 1) {
            return undefined;
        }

        return terminals[0].symbol.text;
    }

    private static hasExternalReference(context: IRefactoringContext, definition: IRuleDefinition,
        chain: ILoopLevel[]): boolean {
        const ownerIndex = chain.findIndex((level) => {
            return level.prefixRule === definition.name;
        });
        if (ownerIndex < 0) {
            return false;
        }

        const owner = chain[ownerIndex].definition;
        const allowedStart = GrammarSyntaxHelpers.startOffset(owner.spec);
        const allowedEnd = GrammarSyntaxHelpers.ruleEndOffset(owner);
        let external = false;
        const visit = (node: ParserRuleContext): void => {
            if (external) {
                return;
            }

            if (node.ruleIndex === grammarRules.RULE_ruleref) {
                const terminal = GrammarSyntaxHelpers.terminalNode(node, grammarTokens.RULE_REF);
                if (terminal?.symbol.text === definition.name) {
                    const offset = terminal.symbol.start;
                    if (offset < allowedStart || offset >= allowedEnd) {
                        external = true;

                        return;
                    }
                }
            }

            for (const child of node.children) {
                if (child instanceof ParserRuleContext) {
                    visit(child);
                }
            }
        };
        visit(context.tree);

        return external;
    }

    private static planCascade(context: IRefactoringContext,
        info: ILeftRecursionRuleInfo): IRefactoringResult {
        if (GrammarSyntaxHelpers.ruleHasComplexHeader(info.definition)) {
            return { reason: "Rules with arguments, options or named actions cannot be converted." };
        }

        if (LeftRecursionRefactoring.hasUnsafeAlternatives(info)) {
            return { reason: "Labeled recursive references or actions cannot be converted safely." };
        }

        const operatorAlts = info.alternatives.filter((alternative) => {
            return alternative.kind === "prefix" || alternative.kind === "infix" || alternative.kind === "postfix";
        });
        const primaryAlts = info.alternatives.filter((alternative) => {
            return alternative.kind === "primary";
        });
        if (operatorAlts.length === 0 || primaryAlts.length === 0) {
            return { reason: "The rule needs both operator and primary alternatives." };
        }

        const names = new Set(GrammarSyntaxHelpers.declaredNames(context.tree));
        const ruleName = info.definition.name;
        const primaryAlternatives = primaryAlts.map((alternative) => {
            return alternative.label ? `${alternative.text} # ${alternative.label}` : alternative.text;
        });
        const inlinePrimary = primaryAlts.length === 1 && primaryAlts[0].label === undefined
            && primaryAlts[0].elements.length === 1 && primaryAlts[0].text.trim().length > 0;
        const primaryRuleName = inlinePrimary
            ? primaryAlts[0].text
            : LeftRecursionRefactoring.uniqueName(`${ruleName}_primary`, names);
        const levelNames = new Map<number, string>();
        for (let index = 0; index < operatorAlts.length - 1; index++) {
            levelNames.set(index, LeftRecursionRefactoring.uniqueName(`${ruleName}_level${index + 1}`, names));
        }
        levelNames.set(operatorAlts.length - 1, ruleName);

        const lineEnding = GrammarSyntaxHelpers.lineEnding(context.text);
        const ruleStart = GrammarSyntaxHelpers.startOffset(info.definition.spec);
        const indent = GrammarSyntaxHelpers.indentationAt(context.text, ruleStart);
        const rules: Array<{ name: string; alternatives: string[]; }> = [];
        for (let index = operatorAlts.length - 1; index >= 0; index--) {
            const alternative = operatorAlts[index];
            const operand = index === 0 ? primaryRuleName : levelNames.get(index - 1) ?? primaryRuleName;
            const name = levelNames.get(index) ?? ruleName;
            const operatorText = alternative.operatorText ?? "";
            const bodyAlternatives: string[] = [];
            switch (alternative.kind) {
                case "infix": {
                    const body = alternative.associativity === "right"
                        ? `${operand} (${operatorText} ${name})?`
                        : `${operand} (${operatorText} ${operand})*`;
                    bodyAlternatives.push(body);

                    break;
                }

                case "prefix": {
                    bodyAlternatives.push(`${operatorText} ${name}`);
                    bodyAlternatives.push(operand);

                    break;
                }

                case "postfix": {
                    bodyAlternatives.push(`${operand} (${operatorText})*`);

                    break;
                }

                default: {
                    return { reason: "The rule contains an unsupported left-recursive alternative." };
                }
            }

            if (alternative.label && bodyAlternatives.length === 1) {
                bodyAlternatives[0] += ` # ${alternative.label}`;
            }
            rules.push({ name, alternatives: bodyAlternatives });
        }

        if (!inlinePrimary) {
            rules.push({ name: primaryRuleName, alternatives: primaryAlternatives });
        }

        const ruleTexts = rules.map((rule, index) => {
            return LeftRecursionRefactoring.formatRule(rule.name, rule.alternatives, indent, lineEnding, index > 0);
        });
        const edits: IOffsetEdit[] = [{
            start: ruleStart,
            end: GrammarSyntaxHelpers.ruleEndOffset(info.definition),
            newText: ruleTexts.join(`${lineEnding}${lineEnding}`),
        }];

        return { edit: LeftRecursionRefactoring.toWorkspaceEdit(context, edits) };
    }

    private static planLoops(context: IRefactoringContext, info: ILeftRecursionRuleInfo): IRefactoringResult {
        if (GrammarSyntaxHelpers.ruleHasComplexHeader(info.definition)) {
            return { reason: "Rules with arguments, options or named actions cannot be converted." };
        }

        if (LeftRecursionRefactoring.hasUnsafeAlternatives(info)) {
            return { reason: "Labeled recursive references or actions cannot be converted safely." };
        }

        const recursiveAlts = info.alternatives.filter((alternative) => {
            return alternative.kind === "infix" || alternative.kind === "postfix";
        });
        if (recursiveAlts.length !== 1) {
            return { reason: "The rule has multiple precedence levels. Use the precedence cascade conversion." };
        }

        const primaryAlts = info.alternatives.filter((alternative) => {
            return alternative.kind === "primary" || alternative.kind === "prefix";
        });
        if (primaryAlts.length === 0) {
            return { reason: "The rule has no non-recursive alternatives." };
        }

        if (primaryAlts.some((alternative) => {
            return alternative.label !== undefined;
        })) {
            return { reason: "Alternative labels cannot be preserved in EBNF loop form." };
        }

        const atomTexts = primaryAlts.map((alternative) => {
            return alternative.text;
        });
        const atomText = atomTexts.length === 1 ? atomTexts[0] : `(${atomTexts.join(" | ")})`;
        const recursiveAlt = recursiveAlts[0];
        const operatorText = recursiveAlt.operatorText ?? "";
        let body: string;
        if (recursiveAlt.kind === "infix") {
            body = recursiveAlt.associativity === "right"
                ? `${atomText} (${operatorText} ${info.definition.name})?`
                : `${atomText} (${operatorText} ${atomText})*`;
        } else {
            body = `${atomText} (${operatorText})*`;
        }

        if (recursiveAlt.label) {
            body += ` # ${recursiveAlt.label}`;
        }

        const lineEnding = GrammarSyntaxHelpers.lineEnding(context.text);
        const ruleStart = GrammarSyntaxHelpers.startOffset(info.definition.spec);
        const indent = GrammarSyntaxHelpers.indentationAt(context.text, ruleStart);
        const newText = LeftRecursionRefactoring.formatRule(info.definition.name, [body], indent, lineEnding, false);
        const edits: IOffsetEdit[] = [{
            start: ruleStart,
            end: GrammarSyntaxHelpers.ruleEndOffset(info.definition),
            newText,
        }];

        return { edit: LeftRecursionRefactoring.toWorkspaceEdit(context, edits) };
    }

    private static planRightRecursion(context: IRefactoringContext,
        definition: IRuleDefinition): IRightRecursionPlan {
        const alternatives = GrammarSyntaxHelpers.ruleAlternatives(definition).map((labeledAlt) => {
            const alternative = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_alternative)
                ?? labeledAlt;
            const elements = GrammarSyntaxHelpers.childContexts(alternative, grammarRules.RULE_element);
            const parts = elements.map((element) => {
                return LeftRecursionRefactoring.elementParts(context.text, definition.name, element);
            });
            const selfIndices = parts.map((part, index) => {
                return part.isSelfReference ? index : -1;
            }).filter((index) => {
                return index >= 0;
            });
            const nestedSelfReference = parts.some((part) => {
                return part.referencesSelf && !part.isSelfReference;
            });
            const unsafe = parts.some((part) => {
                return part.info.hasAction || part.info.hasArguments || part.info.hasElementOptions
                    || (part.isSelfReference && part.info.label !== undefined);
            });
            const labelIdentifier = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_identifier);
            const label = labelIdentifier ? GrammarSyntaxHelpers.identifierText(labelIdentifier) : undefined;

            let kind: IRightRecursionAlternative["kind"];
            if (nestedSelfReference || unsafe || elements.length === 0) {
                kind = "unsupported";
            } else if (selfIndices.length === 0) {
                kind = "base";
            } else if (selfIndices.length === 1 && selfIndices[0] === parts.length - 1 && parts.length >= 2) {
                kind = "recursive";
            } else {
                kind = "unsupported";
            }

            const text = elements.length > 0
                ? LeftRecursionRefactoring.elementsText(context.text, parts, 0, parts.length)
                : "";
            const prefixText = kind === "recursive"
                ? LeftRecursionRefactoring.elementsText(context.text, parts, 0, parts.length - 1)
                : "";
            const result: IRightRecursionAlternative = { kind, text, prefixText };
            if (label !== undefined) {
                result.label = label;
            }

            return result;
        });

        if (!alternatives.some((alternative) => {
            return alternative.kind === "recursive";
        })) {
            return { recognized: false };
        }

        if (GrammarSyntaxHelpers.ruleHasComplexHeader(definition)) {
            return {
                recognized: true,
                reason: "Rules with arguments, options or named actions cannot be converted.",
            };
        }

        if (alternatives.some((alternative) => {
            return alternative.kind === "unsupported";
        })) {
            return {
                recognized: true,
                reason: "Only direct right-recursive alternatives can be converted to EBNF loops.",
            };
        }

        if (alternatives.some((alternative) => {
            return alternative.label !== undefined;
        })) {
            return {
                recognized: true,
                reason: "Alternative labels cannot be preserved in EBNF loop form.",
            };
        }

        const recursiveAlts = alternatives.filter((alternative) => {
            return alternative.kind === "recursive";
        });
        const baseAlts = alternatives.filter((alternative) => {
            return alternative.kind === "base";
        });
        if (baseAlts.length === 0) {
            return {
                recognized: true,
                reason: "The rule has no non-recursive alternatives.",
            };
        }

        const prefixTexts = [...new Set(recursiveAlts.map((alternative) => {
            return alternative.prefixText;
        }))];
        const prefix = prefixTexts.length === 1 ? prefixTexts[0] : prefixTexts.join(" | ");
        const baseText = baseAlts.length === 1
            ? baseAlts[0].text
            : `(${baseAlts.map((alternative) => {
                return alternative.text;
            }).join(" | ")})`;
        const body = `(${prefix})* ${baseText}`;

        const lineEnding = GrammarSyntaxHelpers.lineEnding(context.text);
        const ruleStart = GrammarSyntaxHelpers.startOffset(definition.spec);
        const indent = GrammarSyntaxHelpers.indentationAt(context.text, ruleStart);
        const newText = LeftRecursionRefactoring.formatRule(definition.name, [body], indent, lineEnding, false);
        const edits: IOffsetEdit[] = [{
            start: ruleStart,
            end: GrammarSyntaxHelpers.ruleEndOffset(definition),
            newText,
        }];

        return { recognized: true, edit: LeftRecursionRefactoring.toWorkspaceEdit(context, edits) };
    }

    private static hasUnsafeAlternatives(info: ILeftRecursionRuleInfo): boolean {
        return info.alternatives.some((alternative) => {
            if (alternative.kind === "unsupported") {
                return true;
            }

            return alternative.elements.some((element) => {
                return element.info.hasAction || element.info.hasArguments || element.info.hasElementOptions
                    || (element.isSelfReference && element.info.label !== undefined);
            });
        });
    }

    private static uniqueName(base: string, names: Set<string>): string {
        if (!names.has(base)) {
            names.add(base);

            return base;
        }

        let index = 2;
        while (names.has(`${base}_${index}`)) {
            index++;
        }

        const result = `${base}_${index}`;
        names.add(result);

        return result;
    }

    private static ruleHeader(text: string, definition: IRuleDefinition): string {
        const start = GrammarSyntaxHelpers.startOffset(definition.spec);

        return text.substring(start, definition.nameTokenStart) + definition.name;
    }

    private static formatRule(header: string, alternatives: string[], indent: string, lineEnding: string,
        includeFirstIndent: boolean): string {
        const innerIndent = indent + "    ";
        const lines: string[] = [`${includeFirstIndent ? indent : ""}${header}`];
        alternatives.forEach((alternative, index) => {
            lines.push(`${innerIndent}${index === 0 ? ": " : "| "}${alternative}`);
        });
        lines.push(`${innerIndent};`);

        return lines.join(lineEnding);
    }

    private static ruleRemovalEdit(text: string, definition: IRuleDefinition): IOffsetEdit {
        const ruleStart = GrammarSyntaxHelpers.startOffset(definition.spec);
        let start = GrammarSyntaxHelpers.lineStartOffset(text, ruleStart);
        if (text.substring(start, ruleStart).trim().length > 0) {
            start = ruleStart;
        }

        let end = GrammarSyntaxHelpers.ruleEndOffset(definition);
        const lineEnd = GrammarSyntaxHelpers.lineEndOffset(text, end);
        if (text.substring(end, lineEnd).trim().length === 0) {
            end = lineEnd;
            if (text[end] === "\r" && text[end + 1] === "\n") {
                end += 2;
            } else if (text[end] === "\n") {
                end++;
            }
        }

        return { start, end, newText: "" };
    }

    private static toWorkspaceEdit(context: IRefactoringContext, edits: IOffsetEdit[]): IWorkspaceEdit {
        return {
            changes: {
                [context.uri]: GrammarSyntaxHelpers.toTextEdits(context.text, edits),
            },
        };
    }

    private static enabledAction(title: string, edit: IWorkspaceEdit): ICodeAction {
        return {
            title,
            kind: CodeActionKind.RefactorRewrite,
            edit,
        };
    }

    private static disabledAction(title: string, reason: string): ICodeAction {
        return {
            title,
            kind: CodeActionKind.RefactorRewrite,
            disabled: { reason },
        };
    }

    private static resultOf(edit: IWorkspaceEdit | undefined, reason: string | undefined): IRefactoringResult {
        if (edit) {
            return { edit };
        }

        return { reason: reason ?? "The conversion is not applicable." };
    }
}
