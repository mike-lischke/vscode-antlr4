/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParserRuleContext } from "antlr4ng";

import { CodeActionKind } from "../api/types.js";
import type {
    ICodeAction, IInlineRuleRequest, IPosition, IRefactoringResult, IWorkspaceEdit,
} from "../api/types.js";
import { grammarRules, grammarTokens } from "../syntax/GrammarSyntaxParser.js";
import { offsetAt } from "../workspace/ls-utilities.js";
import { GrammarSyntaxHelpers } from "./GrammarSyntaxHelpers.js";
import type { IElementInfo, IOffsetEdit, IRefactoringContext, IRuleDefinition } from "./RefactoringTypes.js";

interface IInlineTarget {
    ruleName: string;
    lexerRule: boolean;
    reference: ParserRuleContext;
}

interface IReferenceInfo {
    context: ParserRuleContext;
    start: number;
    end: number;
    unsafeReason: string | undefined;
}

interface IInlineAnalysis {
    target?: IInlineTarget;
    rule?: IRuleDefinition;
    bodyText?: string;
    reason?: string;
    references: IReferenceInfo[];
}

/** Implements the inline-rule refactoring (replacing rule references with the rule body). */
export class InlineRuleRefactoring {
    /**
     * Computes the code action(s) for the position.
     *
     * @param context The parsed grammar.
     * @param position The cursor position.
     * @param options Refactoring options.
     * @param options.keepRule Whether the rule definition should be kept when inlining all references.
     *
     * @returns Zero or more code actions.
     */
    public static analyze(context: IRefactoringContext, position: IPosition,
        options?: { keepRule?: boolean; }): ICodeAction[] {
        const analysis = InlineRuleRefactoring.analyzeTarget(context, position);
        if (!analysis.target) {
            return [];
        }

        const { target } = analysis;

        if (analysis.reason) {
            return [InlineRuleRefactoring.disabledAction(`Inline rule '${target.ruleName}'`, analysis.reason)];
        }

        if (!analysis.rule || analysis.bodyText === undefined) {
            return [];
        }

        const allSafe = analysis.references.every((reference) => {
            return reference.unsafeReason === undefined;
        });
        const unsafeReason = analysis.references.find((reference) => {
            return reference.unsafeReason !== undefined;
        })?.unsafeReason ?? "A reference to the rule has arguments or element options.";

        if (analysis.references.length === 0) {
            return [InlineRuleRefactoring.disabledAction(
                `Inline rule '${target.ruleName}'`,
                `The rule '${target.ruleName}' is not referenced.`,
            )];
        }

        const actions: ICodeAction[] = [];
        const removeRule = options?.keepRule !== true;
        const current = analysis.references.find((reference) => {
            return reference.context === target.reference;
        });
        if (!current) {
            return [];
        }

        if (allSafe) {
            actions.push(InlineRuleRefactoring.enabledAction(
                `Inline rule '${target.ruleName}'`,
                InlineRuleRefactoring.buildEdit(context, analysis.rule, analysis.bodyText, analysis.references,
                    removeRule),
            ));
        } else {
            actions.push(InlineRuleRefactoring.disabledAction(`Inline rule '${target.ruleName}'`, unsafeReason));
        }

        if (current.unsafeReason !== undefined) {
            actions.push(InlineRuleRefactoring.disabledAction(
                `Inline rule '${target.ruleName}' (this occurrence)`,
                current.unsafeReason,
            ));
        } else {
            actions.push(InlineRuleRefactoring.enabledAction(
                `Inline rule '${target.ruleName}' (this occurrence)`,
                InlineRuleRefactoring.buildEdit(context, analysis.rule, analysis.bodyText, [current], false),
            ));
        }

        return actions;
    }

    /**
     * Applies the inline-rule refactoring.
     *
     * @param context The parsed grammar.
     * @param request The refactoring request.
     *
     * @returns The workspace edit or the reason why the refactoring was refused.
     */
    public static apply(context: IRefactoringContext, request: IInlineRuleRequest): IRefactoringResult {
        const analysis = InlineRuleRefactoring.analyzeTarget(context, request.position);
        const target = analysis.target;
        if (!target) {
            return { reason: "No rule reference at this position." };
        }

        if (analysis.reason) {
            return { reason: analysis.reason };
        }

        if (!analysis.rule || analysis.bodyText === undefined) {
            return { reason: "The rule cannot be inlined." };
        }

        if (analysis.references.length === 0) {
            return { reason: `The rule '${analysis.rule.name}' is not referenced.` };
        }

        const allOccurrences = request.allOccurrences !== false;
        let references = analysis.references;
        if (!allOccurrences) {
            const current = analysis.references.find((reference) => {
                return reference.context === target.reference;
            });
            if (!current) {
                return { reason: "No rule reference at this position." };
            }

            references = [current];
        }

        const unsafe = references.find((reference) => {
            return reference.unsafeReason !== undefined;
        });
        if (unsafe) {
            return { reason: unsafe.unsafeReason ?? "The rule reference cannot be inlined." };
        }

        const removeRule = allOccurrences && request.keepRule !== true;

        return {
            edit: InlineRuleRefactoring.buildEdit(context, analysis.rule, analysis.bodyText, references, removeRule),
        };
    }

    /**
     * Returns the body elements of a rule when the rule can safely be expanded into an alternative. This is used
     * by the left factoring refactoring to make a common prefix visible across rule references.
     *
     * @param context The parsed grammar.
     * @param rule The rule to expand.
     *
     * @returns The body elements of a single-alternative, safe rule, or undefined.
     */
    public static inlineableElements(context: IRefactoringContext, rule: IRuleDefinition):
        IElementInfo[] | undefined {
        if (InlineRuleRefactoring.validateRule(context, rule)) {
            return undefined;
        }

        const info = InlineRuleRefactoring.alternativeInfo(context.text, rule);
        if (info.count !== 1 || !info.elements || info.elements.length === 0) {
            return undefined;
        }

        return info.elements;
    }

    private static enabledAction(title: string, edit: IWorkspaceEdit): ICodeAction {
        return {
            title,
            kind: CodeActionKind.RefactorInline,
            edit,
        };
    }

    private static disabledAction(title: string, reason: string): ICodeAction {
        return {
            title,
            kind: CodeActionKind.RefactorInline,
            disabled: { reason },
        };
    }

    private static analyzeTarget(context: IRefactoringContext, position: IPosition): IInlineAnalysis {
        const target = InlineRuleRefactoring.resolveTarget(context, position);
        if (!target) {
            return { references: [] };
        }

        const rule = GrammarSyntaxHelpers.ruleDefinitions(context.tree).find((candidate) => {
            return candidate.name === target.ruleName && candidate.lexerRule === target.lexerRule;
        });
        if (!rule) {
            return {
                target,
                reason: `The rule '${target.ruleName}' is defined in another grammar.`,
                references: [],
            };
        }

        const body = InlineRuleRefactoring.ruleBody(context, rule);
        if (body.reason || body.text === undefined) {
            return {
                target,
                rule,
                reason: body.reason ?? `The rule '${rule.name}' cannot be inlined.`,
                references: [],
            };
        }

        const references = InlineRuleRefactoring.collectReferences(context, rule);

        return {
            target,
            rule,
            bodyText: body.text,
            references,
        };
    }

    private static resolveTarget(context: IRefactoringContext, position: IPosition): IInlineTarget | undefined {
        const offset = offsetAt(context.text, position);
        const terminal = GrammarSyntaxHelpers.terminalAtOffset(context.tree, offset);
        if (!terminal) {
            return undefined;
        }

        let current: ParserRuleContext | null = terminal.parent instanceof ParserRuleContext
            ? terminal.parent
            : null;
        while (current) {
            if (current.ruleIndex === grammarRules.RULE_ruleref) {
                const nameToken = GrammarSyntaxHelpers.terminalNode(current, grammarTokens.RULE_REF);
                if (nameToken) {
                    return {
                        ruleName: nameToken.symbol.text ?? "",
                        lexerRule: false,
                        reference: current,
                    };
                }
            }

            if (current.ruleIndex === grammarRules.RULE_terminalDef) {
                const nameToken = GrammarSyntaxHelpers.terminalNode(current, grammarTokens.TOKEN_REF);
                if (nameToken) {
                    const ruleSpec = GrammarSyntaxHelpers.findAncestor(current, grammarRules.RULE_ruleSpec);
                    if (ruleSpec && GrammarSyntaxHelpers.childContext(ruleSpec, grammarRules.RULE_lexerRuleSpec)) {
                        return {
                            ruleName: nameToken.symbol.text ?? "",
                            lexerRule: true,
                            reference: current,
                        };
                    }

                    return undefined;
                }
            }

            if (current.ruleIndex === grammarRules.RULE_parserRuleSpec
                || current.ruleIndex === grammarRules.RULE_lexerRuleSpec) {
                return undefined;
            }

            current = current.parent;
        }

        return undefined;
    }

    private static ruleBody(context: IRefactoringContext, rule: IRuleDefinition):
    { text?: string; reason?: string; } {
        const reason = InlineRuleRefactoring.validateRule(context, rule);
        if (reason) {
            return { reason };
        }

        const bodyText = InlineRuleRefactoring.bodyTextOf(context.text, rule);
        if (bodyText === undefined) {
            return { reason: `The rule '${rule.name}' has an empty body.` };
        }

        return { text: bodyText };
    }

    private static validateRule(context: IRefactoringContext, rule: IRuleDefinition): string | undefined {
        const { spec, block } = rule;
        const name = rule.name;

        if (!rule.lexerRule) {
            const hasPrequel = [
                grammarRules.RULE_argActionBlock, grammarRules.RULE_ruleReturns, grammarRules.RULE_throwsSpec,
                grammarRules.RULE_localsSpec, grammarRules.RULE_rulePrequel,
            ].some((ruleIndex) => {
                return GrammarSyntaxHelpers.childContext(spec, ruleIndex) !== undefined;
            });
            const exceptionGroup = GrammarSyntaxHelpers.childContext(spec, grammarRules.RULE_exceptionGroup);
            if (hasPrequel || (exceptionGroup && exceptionGroup.children.length > 0)) {
                return `The rule '${name}' has arguments, return values, locals or actions.`;
            }
        } else if (GrammarSyntaxHelpers.childContext(spec, grammarRules.RULE_optionsSpec)) {
            return `The rule '${name}' has local options.`;
        }

        const contexts = GrammarSyntaxHelpers.descendantContexts(block);
        if (contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_labeledElement;
        })) {
            return `The rule '${name}' uses labels that cannot be inlined.`;
        }

        if (contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_labeledAlt
                && GrammarSyntaxHelpers.terminalNode(candidate, grammarTokens.POUND) !== undefined;
        })) {
            return `The rule '${name}' uses alternative labels that cannot be inlined.`;
        }

        if (contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_actionBlock
                || candidate.ruleIndex === grammarRules.RULE_predicateOptions
                || GrammarSyntaxHelpers.terminalNode(candidate, grammarTokens.SEMPRED) !== undefined;
        })) {
            return `The rule '${name}' contains actions or predicates.`;
        }

        if (contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_elementOptions
                || candidate.ruleIndex === grammarRules.RULE_predicateOptions;
        })) {
            return `The rule '${name}' contains element options.`;
        }

        if (contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_argActionBlock;
        })) {
            return `The rule '${name}' contains rule references with arguments.`;
        }

        if (contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_lexerCommands;
        })) {
            return `The rule '${name}' contains lexer commands.`;
        }

        const selfReference = rule.lexerRule
            ? GrammarSyntaxHelpers.contextsOfRule(block, grammarRules.RULE_terminalDef).some((candidate) => {
                return GrammarSyntaxHelpers.terminalNode(candidate, grammarTokens.TOKEN_REF)?.symbol.text === name;
            })
            : GrammarSyntaxHelpers.contextsOfRule(block, grammarRules.RULE_ruleref).some((candidate) => {
                return GrammarSyntaxHelpers.terminalNode(candidate, grammarTokens.RULE_REF)?.symbol.text === name;
            });
        if (selfReference) {
            return `The recursive rule '${name}' cannot be inlined.`;
        }

        return undefined;
    }

    private static alternativeInfo(text: string, rule: IRuleDefinition):
    { count: number; elements?: IElementInfo[]; } {
        const { block } = rule;
        if (!rule.lexerRule) {
            const altList = GrammarSyntaxHelpers.childContext(block, grammarRules.RULE_ruleAltList);
            if (!altList) {
                return { count: 0 };
            }

            const alternatives = GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_labeledAlt);
            if (alternatives.length === 1) {
                const alternative = GrammarSyntaxHelpers.childContext(alternatives[0], grammarRules.RULE_alternative);

                return {
                    count: alternatives.length,
                    elements: alternative ? GrammarSyntaxHelpers.alternativeElements(text, alternative) : [],
                };
            }

            return { count: alternatives.length };
        }

        const altList = GrammarSyntaxHelpers.childContext(block, grammarRules.RULE_lexerAltList);
        if (!altList) {
            return { count: 0 };
        }

        const alternatives = GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_lexerAlt);
        if (alternatives.length === 1) {
            const elementsContext = GrammarSyntaxHelpers.childContext(alternatives[0],
                grammarRules.RULE_lexerElements);

            return {
                count: alternatives.length,
                elements: elementsContext
                    ? GrammarSyntaxHelpers.alternativeElements(text, elementsContext)
                    : [],
            };
        }

        return { count: alternatives.length };
    }

    private static bodyTextOf(text: string, rule: IRuleDefinition): string | undefined {
        const { block } = rule;
        if (GrammarSyntaxHelpers.startOffset(block) < 0 || GrammarSyntaxHelpers.endOffset(block) < 0) {
            return undefined;
        }

        const info = InlineRuleRefactoring.alternativeInfo(text, rule);
        if (info.count === 0) {
            return undefined;
        }

        if (info.count === 1) {
            if (!info.elements || info.elements.length === 0) {
                return undefined;
            }

            if (info.elements.length === 1) {
                const element = info.elements[0];

                return GrammarSyntaxHelpers.elementHasSuffix(element.context)
                    ? `(${element.text})`
                    : element.text;
            }
        }

        return `(${GrammarSyntaxHelpers.contextText(text, block)})`;
    }

    private static collectReferences(context: IRefactoringContext, rule: IRuleDefinition): IReferenceInfo[] {
        const result: IReferenceInfo[] = [];
        if (!rule.lexerRule) {
            const references = GrammarSyntaxHelpers.contextsOfRule(context.tree, grammarRules.RULE_ruleref);
            for (const reference of references) {
                const nameToken = GrammarSyntaxHelpers.terminalNode(reference, grammarTokens.RULE_REF);
                if (nameToken?.symbol.text !== rule.name) {
                    continue;
                }

                const hasArguments = GrammarSyntaxHelpers.childContext(reference, grammarRules.RULE_argActionBlock);
                const hasOptions = GrammarSyntaxHelpers.childContext(reference, grammarRules.RULE_elementOptions);
                result.push({
                    context: reference,
                    start: GrammarSyntaxHelpers.startOffset(reference),
                    end: GrammarSyntaxHelpers.endOffset(reference),
                    unsafeReason: hasArguments || hasOptions
                        ? "The rule reference has arguments or element options."
                        : undefined,
                });
            }
        } else {
            const references = GrammarSyntaxHelpers.contextsOfRule(context.tree, grammarRules.RULE_terminalDef);
            for (const reference of references) {
                const nameToken = GrammarSyntaxHelpers.terminalNode(reference, grammarTokens.TOKEN_REF);
                if (nameToken?.symbol.text !== rule.name) {
                    continue;
                }

                const ruleSpec = GrammarSyntaxHelpers.findAncestor(reference, grammarRules.RULE_ruleSpec);
                if (!ruleSpec) {
                    continue;
                }

                if (!GrammarSyntaxHelpers.childContext(ruleSpec, grammarRules.RULE_lexerRuleSpec)) {
                    result.push({
                        context: reference,
                        start: GrammarSyntaxHelpers.startOffset(reference),
                        end: GrammarSyntaxHelpers.endOffset(reference),
                        unsafeReason: "The rule is referenced as a token in a parser rule.",
                    });
                    continue;
                }

                const hasOptions = GrammarSyntaxHelpers.childContext(reference, grammarRules.RULE_elementOptions);
                result.push({
                    context: reference,
                    start: GrammarSyntaxHelpers.startOffset(reference),
                    end: GrammarSyntaxHelpers.endOffset(reference),
                    unsafeReason: hasOptions ? "The rule reference has element options." : undefined,
                });
            }

            const setElements = GrammarSyntaxHelpers.contextsOfRule(context.tree, grammarRules.RULE_setElement);
            for (const setElement of setElements) {
                const nameToken = GrammarSyntaxHelpers.terminalNode(setElement, grammarTokens.TOKEN_REF);
                if (nameToken?.symbol.text === rule.name) {
                    result.push({
                        context: setElement,
                        start: GrammarSyntaxHelpers.startOffset(setElement),
                        end: GrammarSyntaxHelpers.endOffset(setElement),
                        unsafeReason: "The rule is referenced in a set and cannot be inlined.",
                    });
                }
            }
        }

        return result;
    }

    private static buildEdit(context: IRefactoringContext, rule: IRuleDefinition, bodyText: string,
        references: IReferenceInfo[], removeRule: boolean): IWorkspaceEdit {
        const edits: IOffsetEdit[] = references.map((reference) => {
            return {
                start: reference.start,
                end: reference.end,
                newText: bodyText,
            };
        });

        if (removeRule) {
            edits.push(InlineRuleRefactoring.ruleRemovalEdit(context.text, rule));
        }

        edits.sort((left, right) => {
            return left.start - right.start;
        });

        return {
            changes: {
                [context.uri]: GrammarSyntaxHelpers.toTextEdits(context.text, edits),
            },
        };
    }

    private static ruleRemovalEdit(text: string, rule: IRuleDefinition): IOffsetEdit {
        const specStart = GrammarSyntaxHelpers.startOffset(rule.spec);
        const specEnd = GrammarSyntaxHelpers.endOffset(rule.spec);
        const start = GrammarSyntaxHelpers.lineStartOffset(text, specStart);
        let end = GrammarSyntaxHelpers.lineEndOffset(text, specEnd);
        if (end < text.length) {
            const newline = text.indexOf("\n", end);
            end = newline < 0 ? text.length : newline + 1;
        }

        if (end < text.length) {
            const nextLineEnd = text.indexOf("\n", end);
            const nextLine = text.substring(end, nextLineEnd < 0 ? text.length : nextLineEnd);
            if (nextLine.trim().length === 0) {
                end = nextLineEnd < 0 ? text.length : nextLineEnd + 1;
            }
        }

        return { start, end, newText: "" };
    }
}
