/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParserRuleContext } from "antlr4ng";

import {
    CodeActionKind, RefactoringCommand,
} from "../api/types.js";
import type {
    ICodeAction, IExtractRuleCommandArguments, IExtractRuleRequest, IRange, IRefactoringResult,
} from "../api/types.js";
import { grammarRules } from "../syntax/GrammarSyntaxParser.js";
import { rangeOffset } from "../workspace/ls-utilities.js";
import { GrammarSyntaxHelpers } from "./GrammarSyntaxHelpers.js";
import type { IElementInfo, IOffsetEdit, IRefactoringContext } from "./RefactoringTypes.js";

interface IExtractSelection {
    lexerRule: boolean;
    parent: ParserRuleContext;
    elements: IElementInfo[];
    start: number;
    end: number;
    ruleSpec: ParserRuleContext;
}

interface ISelectionAnalysis {
    selection?: IExtractSelection;
    reason?: string;
}

/** Implements the extract-rule refactoring (moving a sequence of elements into a new rule). */
export class ExtractRuleRefactoring {
    private static readonly identifierPattern = /^[\p{L}][\p{L}\p{Nd}_]*$/u;

    /**
     * Computes the code action(s) for a selection range.
     *
     * @param context The parsed grammar.
     * @param range The selected range.
     *
     * @returns Zero or one code action.
     */
    public static analyze(context: IRefactoringContext, range: IRange): ICodeAction[] {
        const [rawStart, rawEnd] = rangeOffset(context.text, range);
        const [start, end] = ExtractRuleRefactoring.trimSelection(context.text, rawStart, rawEnd);
        if (start === end) {
            return [];
        }

        const analysis = ExtractRuleRefactoring.analyzeSelection(context, start, end);
        if (!analysis.selection && !analysis.reason) {
            return [];
        }

        if (!analysis.selection) {
            return [{
                title: "Extract rule",
                kind: CodeActionKind.RefactorExtract,
                disabled: { reason: analysis.reason ?? "The selection cannot be extracted." },
            }];
        }

        const { selection } = analysis;
        const commandArguments: IExtractRuleCommandArguments = {
            uri: context.uri,
            range: GrammarSyntaxHelpers.toRange(context.text, start, end),
            suggestedName: ExtractRuleRefactoring.suggestName(context, selection.lexerRule),
            lexerRule: selection.lexerRule,
            hasIdenticalOccurrences: ExtractRuleRefactoring.findIdenticalRuns(context, selection).length > 0,
        };

        return [{
            title: "Extract rule",
            kind: CodeActionKind.RefactorExtract,
            command: {
                title: "Extract rule",
                command: RefactoringCommand.ExtractRule,
                arguments: [commandArguments],
            },
        }];
    }

    /**
     * Applies the extract-rule refactoring.
     *
     * @param context The parsed grammar.
     * @param request The refactoring request.
     *
     * @returns The workspace edit or the reason why the refactoring was refused.
     */
    public static apply(context: IRefactoringContext, request: IExtractRuleRequest): IRefactoringResult {
        const [rawStart, rawEnd] = rangeOffset(context.text, request.range);
        const [start, end] = ExtractRuleRefactoring.trimSelection(context.text, rawStart, rawEnd);
        if (start === end) {
            return { reason: "Nothing is selected to extract." };
        }

        const analysis = ExtractRuleRefactoring.analyzeSelection(context, start, end);
        if (analysis.reason) {
            return { reason: analysis.reason };
        }

        if (!analysis.selection) {
            return { reason: "The selection is not inside a rule." };
        }

        const name = request.name.trim();
        const nameError = ExtractRuleRefactoring.validateRuleName(context, name, analysis.selection.lexerRule);
        if (nameError) {
            return { reason: nameError };
        }

        const { selection } = analysis;
        const edits: IOffsetEdit[] = [{
            start,
            end,
            newText: name,
        }];

        edits.push(ExtractRuleRefactoring.insertAfterRuleEdit(context, selection, name));

        if (request.replaceIdentical) {
            for (const run of ExtractRuleRefactoring.findIdenticalRuns(context, selection)) {
                edits.push({
                    start: run.start,
                    end: run.end,
                    newText: name,
                });
            }
        }

        edits.sort((left, right) => {
            return left.start - right.start;
        });

        return {
            edit: {
                changes: {
                    [context.uri]: GrammarSyntaxHelpers.toTextEdits(context.text, edits),
                },
            },
        };
    }

    /**
     * Validates a proposed rule name.
     *
     * @param context The parsed grammar.
     * @param name The proposed name.
     * @param lexerRule True for a lexer rule.
     *
     * @returns A reason string when the name is invalid, otherwise undefined.
     */
    public static validateRuleName(context: IRefactoringContext, name: string, lexerRule: boolean):
        string | undefined {
        if (!ExtractRuleRefactoring.identifierPattern.test(name)) {
            return "The rule name must start with a letter and may contain letters, digits and underscores.";
        }

        const firstChar = name.charAt(0);
        if (lexerRule && firstChar !== firstChar.toUpperCase()) {
            return "Lexer rule names must start with an uppercase letter.";
        }

        if (!lexerRule && firstChar === firstChar.toUpperCase()) {
            return "Parser rule names must start with a lowercase letter.";
        }

        if (GrammarSyntaxHelpers.declaredNames(context.tree).has(name)) {
            return `A rule named '${name}' already exists.`;
        }

        return undefined;
    }

    private static trimSelection(text: string, start: number, end: number): [number, number] {
        let trimmedStart = start;
        let trimmedEnd = end;
        while (trimmedStart < trimmedEnd && /\s/.test(text[trimmedStart])) {
            trimmedStart++;
        }

        while (trimmedEnd > trimmedStart && /\s/.test(text[trimmedEnd - 1])) {
            trimmedEnd--;
        }

        return [trimmedStart, trimmedEnd];
    }

    private static analyzeSelection(context: IRefactoringContext, start: number, end: number): ISelectionAnalysis {
        const ruleSpec = ExtractRuleRefactoring.enclosingRuleSpec(context, start, end);
        if (!ruleSpec) {
            return {};
        }

        const lexerRule = GrammarSyntaxHelpers.childContext(ruleSpec, grammarRules.RULE_lexerRuleSpec) !== undefined;
        const containerRule = lexerRule ? grammarRules.RULE_lexerElements : grammarRules.RULE_alternative;
        const containers = GrammarSyntaxHelpers.contextsOfRule(ruleSpec, containerRule);

        let best: IExtractSelection | undefined;
        for (const container of containers) {
            const elements = GrammarSyntaxHelpers.alternativeElements(context.text, container);
            const run = ExtractRuleRefactoring.findRun(elements, start, end);
            if (run && (!best || (run[run.length - 1].end - run[0].start) < (best.end - best.start))) {
                best = {
                    lexerRule,
                    parent: container,
                    elements: run,
                    start: run[0].start,
                    end: run[run.length - 1].end,
                    ruleSpec,
                };
            }
        }

        if (!best) {
            return {
                reason: "The selection must cover complete elements within a single alternative.",
            };
        }

        const refusal = ExtractRuleRefactoring.refusalForElements(best.elements);
        if (refusal) {
            return { reason: refusal };
        }

        return { selection: best };
    }

    private static findRun(elements: IElementInfo[], start: number, end: number): IElementInfo[] | undefined {
        for (let i = 0; i < elements.length; i++) {
            if (elements[i].start !== start) {
                continue;
            }

            const run: IElementInfo[] = [];
            for (let j = i; j < elements.length && elements[j].end <= end; j++) {
                run.push(elements[j]);
            }

            if (run.length > 0 && run[run.length - 1].end === end) {
                return run;
            }
        }

        return undefined;
    }

    private static refusalForElements(elements: IElementInfo[]): string | undefined {
        if (elements.some((element) => {
            return element.label !== undefined; 
        })) {
            return "The selection contains labels that would lose their meaning.";
        }

        if (elements.some((element) => {
            return element.hasAction; 
        })) {
            return "The selection contains actions or predicates that may reference rule-local context.";
        }

        if (elements.some((element) => {
            return element.hasArguments; 
        })) {
            return "The selection contains rule arguments.";
        }

        if (elements.some((element) => {
            return element.hasElementOptions; 
        })) {
            return "The selection contains element options.";
        }

        return undefined;
    }

    private static enclosingRuleSpec(context: IRefactoringContext, start: number, end: number):
        ParserRuleContext | undefined {
        const node = GrammarSyntaxHelpers.nodeAt(context.tree, start);
        if (!node) {
            return undefined;
        }

        const startContext = node instanceof ParserRuleContext ? node : node.parent;
        if (!(startContext instanceof ParserRuleContext)) {
            return undefined;
        }

        const ruleSpec = GrammarSyntaxHelpers.findAncestor(startContext, grammarRules.RULE_ruleSpec);
        if (!ruleSpec) {
            return undefined;
        }

        const specEnd = GrammarSyntaxHelpers.endOffset(ruleSpec);
        if (specEnd < end) {
            return undefined;
        }

        return ruleSpec;
    }

    private static insertAfterRuleEdit(context: IRefactoringContext, selection: IExtractSelection,
        name: string): IOffsetEdit {
        const ruleEnd = GrammarSyntaxHelpers.endOffset(selection.ruleSpec);
        const insertAt = GrammarSyntaxHelpers.lineEndOffset(context.text, ruleEnd);
        const eol = GrammarSyntaxHelpers.lineEnding(context.text);
        const indent = GrammarSyntaxHelpers.indentationAt(context.text, GrammarSyntaxHelpers.startOffset(
            selection.ruleSpec,
        ));
        const fragment = selection.lexerRule ? "fragment " : "";
        const body = context.text.substring(selection.start, selection.end);

        return {
            start: insertAt,
            end: insertAt,
            newText: `${eol}${eol}${indent}${fragment}${name}: ${body};`,
        };
    }

    private static suggestName(context: IRefactoringContext, lexerRule: boolean): string {
        const declared = GrammarSyntaxHelpers.declaredNames(context.tree);
        const base = lexerRule ? "EXTRACTED" : "extracted";
        if (!declared.has(base)) {
            return base;
        }

        for (let i = 1; ; i++) {
            const candidate = `${base}${i}`;
            if (!declared.has(candidate)) {
                return candidate;
            }
        }
    }

    private static findIdenticalRuns(context: IRefactoringContext, selection: IExtractSelection):
    Array<{ start: number; end: number; }> {
        const keys = selection.elements.map((element) => {
            return element.key;
        });
        const containerRule = selection.lexerRule
            ? grammarRules.RULE_lexerElements
            : grammarRules.RULE_alternative;
        const result: Array<{ start: number; end: number; }> = [];

        for (const container of GrammarSyntaxHelpers.contextsOfRule(context.tree, containerRule)) {
            const elements = GrammarSyntaxHelpers.alternativeElements(context.text, container);
            for (let i = 0; i + keys.length <= elements.length; i++) {
                let matches = true;
                for (let j = 0; j < keys.length; j++) {
                    if (elements[i + j].key !== keys[j]) {
                        matches = false;
                        break;
                    }
                }

                if (!matches) {
                    continue;
                }

                const run = elements.slice(i, i + keys.length);
                const runStart = run[0].start;
                const runEnd = run[run.length - 1].end;
                if ((runStart < selection.end && runEnd > selection.start)
                    || ExtractRuleRefactoring.refusalForElements(run) !== undefined) {
                    i += keys.length - 1;
                    continue;
                }

                result.push({ start: runStart, end: runEnd });
                i += keys.length - 1;
            }
        }

        return result;
    }
}
