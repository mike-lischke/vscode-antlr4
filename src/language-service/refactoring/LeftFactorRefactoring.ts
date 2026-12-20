/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParserRuleContext } from "antlr4ng";

import { CodeActionKind } from "../api/types.js";
import type {
    ICodeAction, IImprovement, ILeftFactorRequest, IPosition, IRefactoringResult, IWorkspaceEdit,
} from "../api/types.js";
import { grammarRules, grammarTokens } from "../syntax/GrammarSyntaxParser.js";
import { offsetAt, positionAt } from "../workspace/ls-utilities.js";
import { GrammarSyntaxHelpers } from "./GrammarSyntaxHelpers.js";
import { InlineRuleRefactoring } from "./InlineRuleRefactoring.js";
import type {
    IElementInfo, IFactorSegment, IOffsetEdit, IRefactoringContext,
} from "./RefactoringTypes.js";

interface IAltInfo {
    context: ParserRuleContext;
    elements: IElementInfo[];
    altLabel: string | undefined;
    hasCommands: boolean;
    hasLeadingOptions: boolean;
}

interface ICandidate {
    anchor: ParserRuleContext;
    block: ParserRuleContext | undefined;
    blockHasLocalConfig: boolean;
    lexer: boolean;
    alts: IAltInfo[];
}

interface IFactorGroup {
    start: number;
    end: number;
    prefixLength: number;
}

interface IFactorPlan {
    candidate: ICandidate;
    group: IFactorGroup;
    segmentsPerAlt: IFactorSegment[][];
    expanded: boolean;
    reason?: string;
    edit?: IWorkspaceEdit;
}

/** Implements left factoring of alternatives with a common prefix. */
export class LeftFactorRefactoring {
    /**
     * Computes the code action for the position. Left factoring is anchored at the block, so the action is only
     * offered on the first line of the factorable block.
     *
     * @param context The parsed grammar.
     * @param position The cursor position.
     *
     * @returns Zero or one code action.
     */
    public static analyze(context: IRefactoringContext, position: IPosition): ICodeAction[] {
        const plan = LeftFactorRefactoring.planFor(context, position);
        if (!plan) {
            return [];
        }

        const anchorLine = positionAt(context.text, GrammarSyntaxHelpers.startOffset(plan.candidate.anchor)).line;
        if (position.line !== anchorLine) {
            return [];
        }

        if (plan.reason || !plan.edit) {
            return [{
                title: "Left factor alternatives",
                kind: CodeActionKind.RefactorRewrite,
                disabled: { reason: plan.reason ?? "The alternatives cannot be factored." },
            }];
        }

        return [{
            title: "Left factor alternatives",
            kind: CodeActionKind.RefactorRewrite,
            edit: plan.edit,
        }];
    }

    /**
     * Collects all left factoring improvements of the grammar, each anchored at its factorable block.
     *
     * @param context The parsed grammar.
     *
     * @returns The improvements found in the document.
     */
    public static improvements(context: IRefactoringContext): IImprovement[] {
        const result: IImprovement[] = [];
        const containerRules = [
            grammarRules.RULE_block, grammarRules.RULE_ruleBlock,
            grammarRules.RULE_lexerBlock, grammarRules.RULE_lexerRuleBlock,
        ];

        for (const ruleIndex of containerRules) {
            for (const container of GrammarSyntaxHelpers.contextsOfRule(context.tree, ruleIndex)) {
                for (const candidate of LeftFactorRefactoring.candidatesForContext(context.text, container)) {
                    const plan = LeftFactorRefactoring.planForCandidate(context, candidate);
                    if (!plan || plan.reason || !plan.edit) {
                        continue;
                    }

                    result.push(LeftFactorRefactoring.improvementOf(context, plan));
                }
            }
        }

        return result;
    }

    /**
     * Applies the left factoring refactoring at the given position.
     *
     * @param context The parsed grammar.
     * @param request The refactoring request.
     *
     * @returns The workspace edit or the reason why the refactoring was refused.
     */
    public static apply(context: IRefactoringContext, request: ILeftFactorRequest): IRefactoringResult {
        const plan = LeftFactorRefactoring.planFor(context, request.position);
        if (!plan) {
            return { reason: "No alternatives with a common prefix were found at this position." };
        }

        if (plan.reason || !plan.edit) {
            return { reason: plan.reason ?? "The alternatives cannot be factored." };
        }

        return { edit: plan.edit };
    }

    private static planFor(context: IRefactoringContext, position: IPosition): IFactorPlan | undefined {
        const offset = offsetAt(context.text, position);
        const node = GrammarSyntaxHelpers.nodeAt(context.tree, offset);
        const nodeContext = node instanceof ParserRuleContext
            ? node
            : node?.parent instanceof ParserRuleContext
                ? node.parent
                : undefined;
        if (!nodeContext) {
            return undefined;
        }

        for (const candidate of LeftFactorRefactoring.candidates(context, nodeContext)) {
            const plan = LeftFactorRefactoring.planForCandidate(context, candidate);
            if (plan) {
                return plan;
            }
        }

        return undefined;
    }

    private static planForCandidate(context: IRefactoringContext, candidate: ICandidate):
        IFactorPlan | undefined {
        const directSegments = candidate.alts.map((alt) => {
            return alt.elements.map((element) => {
                return LeftFactorRefactoring.segmentOf(element);
            });
        });

        let segmentsPerAlt = directSegments;
        let group = LeftFactorRefactoring.findGroup(segmentsPerAlt);
        let expanded = false;
        if (!group) {
            const expandedSegments = LeftFactorRefactoring.expandAlternatives(context, candidate);
            if (expandedSegments) {
                const groupFromExpansion = LeftFactorRefactoring.findGroup(expandedSegments);
                if (groupFromExpansion) {
                    segmentsPerAlt = expandedSegments;
                    group = groupFromExpansion;
                    expanded = true;
                }
            }
        }

        if (!group) {
            return undefined;
        }

        const reason = LeftFactorRefactoring.refusalReason(candidate, group, segmentsPerAlt);
        if (reason) {
            return { candidate, group, segmentsPerAlt, expanded, reason };
        }

        return {
            candidate,
            group,
            segmentsPerAlt,
            expanded,
            edit: LeftFactorRefactoring.buildEdit(context, candidate, group, segmentsPerAlt),
        };
    }

    private static candidates(context: IRefactoringContext, nodeContext: ParserRuleContext): ICandidate[] {
        const result: ICandidate[] = [];
        for (const ancestor of GrammarSyntaxHelpers.ancestors(nodeContext)) {
            if (ancestor.ruleIndex === grammarRules.RULE_ruleSpec) {
                break;
            }

            result.push(...LeftFactorRefactoring.candidatesForContext(context.text, ancestor));
        }

        return result;
    }

    private static candidatesForContext(text: string, container: ParserRuleContext): ICandidate[] {
        if (container.ruleIndex === grammarRules.RULE_block) {
            const altList = GrammarSyntaxHelpers.childContext(container, grammarRules.RULE_altList);

            return altList ? [LeftFactorRefactoring.parserCandidate(text, altList, container)] : [];
        }

        if (container.ruleIndex === grammarRules.RULE_ruleBlock) {
            const altList = GrammarSyntaxHelpers.childContext(container, grammarRules.RULE_ruleAltList);

            return altList ? [LeftFactorRefactoring.parserRuleCandidate(text, altList)] : [];
        }

        if (container.ruleIndex === grammarRules.RULE_lexerBlock) {
            const altList = GrammarSyntaxHelpers.childContext(container, grammarRules.RULE_lexerAltList);

            return altList ? [LeftFactorRefactoring.lexerCandidate(text, altList, container)] : [];
        }

        if (container.ruleIndex === grammarRules.RULE_lexerRuleBlock) {
            const altList = GrammarSyntaxHelpers.childContext(container, grammarRules.RULE_lexerAltList);

            return altList ? [LeftFactorRefactoring.lexerCandidate(text, altList, undefined)] : [];
        }

        return [];
    }

    private static parserCandidate(text: string, altList: ParserRuleContext, block: ParserRuleContext):
    ICandidate {
        const alts = GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_alternative).map((alt) => {
            return {
                context: alt,
                elements: GrammarSyntaxHelpers.alternativeElements(text, alt),
                altLabel: undefined,
                hasCommands: false,
                hasLeadingOptions: GrammarSyntaxHelpers.childContext(alt, grammarRules.RULE_elementOptions)
                    !== undefined,
            };
        });

        const blockHasLocalConfig = GrammarSyntaxHelpers.childContext(block, grammarRules.RULE_optionsSpec)
            !== undefined
            || GrammarSyntaxHelpers.childContexts(block, grammarRules.RULE_ruleAction).length > 0;

        return { anchor: block, block, blockHasLocalConfig, lexer: false, alts };
    }

    private static parserRuleCandidate(text: string, altList: ParserRuleContext): ICandidate {
        const alts = GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_labeledAlt).map((labeledAlt) => {
            const alt = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_alternative);
            const label = GrammarSyntaxHelpers.childContext(labeledAlt, grammarRules.RULE_identifier);

            return {
                context: alt ?? labeledAlt,
                elements: alt ? GrammarSyntaxHelpers.alternativeElements(text, alt) : [],
                altLabel: label ? GrammarSyntaxHelpers.identifierText(label) : undefined,
                hasCommands: false,
                hasLeadingOptions: alt
                    ? GrammarSyntaxHelpers.childContext(alt, grammarRules.RULE_elementOptions) !== undefined
                    : false,
            };
        });

        return { anchor: altList, block: undefined, blockHasLocalConfig: false, lexer: false, alts };
    }

    private static lexerCandidate(text: string, altList: ParserRuleContext, block: ParserRuleContext | undefined):
    ICandidate {
        const alts = GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_lexerAlt).map((alt) => {
            const elementsContext = GrammarSyntaxHelpers.childContext(alt, grammarRules.RULE_lexerElements);

            return {
                context: alt,
                elements: elementsContext
                    ? GrammarSyntaxHelpers.alternativeElements(text, elementsContext)
                    : [],
                altLabel: undefined,
                hasCommands: GrammarSyntaxHelpers.childContext(alt, grammarRules.RULE_lexerCommands) !== undefined,
                hasLeadingOptions: false,
            };
        });

        return { anchor: block ?? altList, block, blockHasLocalConfig: false, lexer: true, alts };
    }

    private static improvementOf(context: IRefactoringContext, plan: IFactorPlan): IImprovement {
        const anchor = plan.candidate.anchor;
        const range = GrammarSyntaxHelpers.toRange(context.text, GrammarSyntaxHelpers.startOffset(anchor),
            GrammarSyntaxHelpers.endOffset(anchor));
        const prefix = plan.segmentsPerAlt[plan.group.start].slice(0, plan.group.prefixLength).map((segment) => {
            return segment.text;
        }).join(" ");

        const description = plan.expanded
            ? `The alternatives share the prefix "${prefix}" after expanding rule references. `
                + "Factoring it out reduces lookahead and avoids ambiguity."
            : `The alternatives share the prefix "${prefix}". `
                + "Factoring it out reduces lookahead and avoids ambiguity.";

        return {
            id: `leftFactor:${LeftFactorRefactoring.anchorKey(anchor)}`,
            range,
            title: "Left factor alternatives",
            description,
            edit: plan.edit,
        };
    }

    private static anchorKey(anchor: ParserRuleContext): string {
        const parts: number[] = [];
        let current: ParserRuleContext = anchor;
        let ruleName = "";
        while (true) {
            const parent: ParserRuleContext | null = current.parent;
            if (!parent) {
                break;
            }

            parts.push(parent.children.indexOf(current));
            if (parent.ruleIndex === grammarRules.RULE_parserRuleSpec
                || parent.ruleIndex === grammarRules.RULE_lexerRuleSpec) {
                const nameType = parent.ruleIndex === grammarRules.RULE_parserRuleSpec
                    ? grammarTokens.RULE_REF
                    : grammarTokens.TOKEN_REF;
                const nameToken = GrammarSyntaxHelpers.terminalNode(parent, nameType);
                ruleName = nameToken?.symbol.text ?? "";
                break;
            }

            current = parent;
        }

        parts.reverse();

        return `${ruleName}@${parts.join(".")}`;
    }

    private static segmentOf(element: IElementInfo): IFactorSegment {
        return {
            key: element.key,
            text: element.text,
            hasLabel: element.label !== undefined,
            hasAction: element.hasAction || element.hasArguments,
            hasElementOptions: element.hasElementOptions,
        };
    }

    private static expandAlternatives(context: IRefactoringContext, candidate: ICandidate):
        IFactorSegment[][] | undefined {
        let expandedAny = false;
        const rules = GrammarSyntaxHelpers.ruleDefinitions(context.tree);
        const segmentsPerAlt: IFactorSegment[][] = [];

        for (const alt of candidate.alts) {
            const segments = alt.elements.map((element) => {
                return LeftFactorRefactoring.segmentOf(element);
            });

            if (alt.elements.length > 0) {
                const first = alt.elements[0];
                if (first.plainRuleReference !== undefined) {
                    const rule = rules.find((candidateRule) => {
                        return candidateRule.name === first.plainRuleReference
                            && candidateRule.lexerRule === candidate.lexer;
                    });
                    const body = rule ? InlineRuleRefactoring.inlineableElements(context, rule) : undefined;
                    if (rule && body) {
                        const expandedSegments = body.map((element) => {
                            return LeftFactorRefactoring.segmentOf(element);
                        });
                        for (const element of alt.elements.slice(1)) {
                            expandedSegments.push(LeftFactorRefactoring.segmentOf(element));
                        }

                        segmentsPerAlt.push(expandedSegments);
                        expandedAny = true;
                        continue;
                    }
                }
            }

            segmentsPerAlt.push(segments);
        }

        return expandedAny ? segmentsPerAlt : undefined;
    }

    private static findGroup(segmentsPerAlt: IFactorSegment[][]): IFactorGroup | undefined {
        let best: IFactorGroup | undefined;
        for (let start = 0; start < segmentsPerAlt.length - 1; start++) {
            for (let end = start + 1; end < segmentsPerAlt.length; end++) {
                const prefixLength = LeftFactorRefactoring.commonPrefixLength(segmentsPerAlt, start, end);
                if (prefixLength === 0) {
                    continue;
                }

                let allIdentical = true;
                for (let i = start; i <= end; i++) {
                    if (segmentsPerAlt[i].length !== prefixLength) {
                        allIdentical = false;
                        break;
                    }
                }

                if (allIdentical) {
                    continue;
                }

                if (!best || prefixLength > best.prefixLength
                    || (prefixLength === best.prefixLength && (end - start) > (best.end - best.start))) {
                    best = { start, end, prefixLength };
                }
            }
        }

        return best;
    }

    private static commonPrefixLength(segmentsPerAlt: IFactorSegment[][], start: number, end: number): number {
        let length = Number.MAX_SAFE_INTEGER;
        for (let i = start; i <= end; i++) {
            length = Math.min(length, segmentsPerAlt[i].length);
        }

        for (let position = 0; position < length; position++) {
            const key = segmentsPerAlt[start][position].key;
            for (let i = start + 1; i <= end; i++) {
                if (segmentsPerAlt[i][position].key !== key) {
                    return position;
                }
            }
        }

        return length;
    }

    private static refusalReason(candidate: ICandidate, group: IFactorGroup,
        segmentsPerAlt: IFactorSegment[][]): string | undefined {
        if (candidate.blockHasLocalConfig) {
            return "The block has local options or actions.";
        }

        for (let i = group.start; i <= group.end; i++) {
            const alt = candidate.alts[i];
            if (alt.altLabel !== undefined) {
                return "Alternatives with labels cannot be factored.";
            }

            if (alt.hasCommands) {
                return "Alternatives with lexer commands cannot be factored.";
            }

            if (alt.hasLeadingOptions) {
                return "Alternatives with element options cannot be factored.";
            }
        }

        const prefix = segmentsPerAlt[group.start].slice(0, group.prefixLength);
        if (prefix.some((segment) => {
            return segment.hasLabel;
        })) {
            return "The common prefix contains labels that would change their meaning.";
        }

        if (prefix.some((segment) => {
            return segment.hasAction;
        })) {
            return "The common prefix contains actions or predicates.";
        }

        return undefined;
    }

    private static buildEdit(context: IRefactoringContext, candidate: ICandidate, group: IFactorGroup,
        segmentsPerAlt: IFactorSegment[][]): IWorkspaceEdit {
        const prefixText = segmentsPerAlt[group.start].slice(0, group.prefixLength).map((segment) => {
            return segment.text;
        }).join(" ");

        const rests: string[] = [];
        for (let i = group.start; i <= group.end; i++) {
            rests.push(segmentsPerAlt[i].slice(group.prefixLength).map((segment) => {
                return segment.text;
            }).join(" "));
        }

        const start = GrammarSyntaxHelpers.startOffset(candidate.alts[group.start].context);
        const end = GrammarSyntaxHelpers.endOffset(candidate.alts[group.end].context);
        const edits: IOffsetEdit[] = [{
            start,
            end,
            newText: `${prefixText} (${rests.join(" | ")})`,
        }];

        return {
            changes: {
                [context.uri]: GrammarSyntaxHelpers.toTextEdits(context.text, edits),
            },
        };
    }
}
