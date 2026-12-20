/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    commands, QuickPickItem, TextDocument, ThemeIcon, Uri, window, workspace,
} from "vscode";

import { GrammarType } from "../language-service/api/index.js";
import type {
    IAntlrLanguageService, IExtractRuleCommandArguments, IImprovement, IImprovementCommandArguments, IPosition,
    IRange, IRefactoringResult, IWorkspaceEdit,
} from "../language-service/api/index.js";
import { DismissedImprovements } from "./DismissedImprovements.js";
import { FrontendUtils } from "./FrontendUtils.js";
import { toServiceRange, toVSCodeWorkspaceEdit } from "./frontend-utilities.js";

interface IImprovementQuickPickItem extends QuickPickItem {
    improvement: IImprovement;
}

/** Implements the interactive refactoring commands: the extract-rule prompt and the improvements list. */
export class RefactoringActions {
    private static readonly identifierPattern = /^[\p{L}][\p{L}\p{Nd}_]*$/u;

    public constructor(private service: IAntlrLanguageService, private dismissed: DismissedImprovements,
        private onChange: () => void) { }

    private static validateRuleName(lexerRule: boolean, name: string, existing: Set<string>):
        string | undefined {
        if (!RefactoringActions.identifierPattern.test(name)) {
            return "The rule name must start with a letter and may contain letters, digits and underscores.";
        }

        const firstChar = name.charAt(0);
        if (lexerRule && firstChar !== firstChar.toUpperCase()) {
            return "Lexer rule names must start with an uppercase letter.";
        }

        if (!lexerRule && firstChar === firstChar.toUpperCase()) {
            return "Parser rule names must start with a lowercase letter.";
        }

        if (existing.has(name)) {
            return `A rule named '${name}' already exists.`;
        }

        return undefined;
    }

    private static rangesEqual(left: IRange, right: IRange): boolean {
        return left.start.line === right.start.line
            && left.start.character === right.start.character
            && left.end.line === right.end.line
            && left.end.character === right.end.character;
    }

    private static comparePositions(left: IPosition, right: IPosition): number {
        return left.line - right.line || left.character - right.character;
    }

    private static rangeContains(range: IRange, position: IPosition): boolean {
        return RefactoringActions.comparePositions(position, range.start) >= 0
            && RefactoringActions.comparePositions(position, range.end) <= 0;
    }

    private static rangesOverlap(left: IRange, right: IRange): boolean {
        return RefactoringActions.comparePositions(left.start, right.end) < 0
            && RefactoringActions.comparePositions(right.start, left.end) < 0;
    }

    /**
     * Prompts for the name of a new rule and applies the extract-rule refactoring.
     *
     * @param args The command arguments supplied by the extract code action.
     */
    public async extractRule(args?: IExtractRuleCommandArguments): Promise<void> {
        if (!args) {
            return;
        }

        const info = await this.service.getGrammarInfo(args.uri);
        const existing = new Set<string>();
        for (const rule of info.rules) {
            existing.add(rule.name);
        }
        for (const token of info.tokens) {
            existing.add(token.name);
        }

        const name = await window.showInputBox({
            prompt: args.lexerRule ? "Name of the new fragment rule" : "Name of the new rule",
            value: args.suggestedName,
            validateInput: (value) => {
                return RefactoringActions.validateRuleName(args.lexerRule, value, existing);
            },
        });
        if (name === undefined) {
            return;
        }

        let replaceIdentical = false;
        if (args.hasIdenticalOccurrences) {
            const items: Array<QuickPickItem & { replaceIdentical: boolean; }> = [
                { label: "Only the selected occurrence", replaceIdentical: false },
                { label: "All identical occurrences in this grammar", replaceIdentical: true },
            ];
            const picked = await window.showQuickPick(items, {
                placeHolder: "Replace identical occurrences?",
            });
            if (!picked) {
                return;
            }

            replaceIdentical = picked.replaceIdentical;
        }

        const result = await this.service.getRefactoringEdits(args.uri, {
            kind: "extractRule",
            range: args.range,
            name,
            replaceIdentical,
        });

        await this.applyResult(result);
    }

    /**
     * Splits the active combined grammar into a lexer and a parser grammar.
     */
    public async splitGrammar(): Promise<void> {
        const document = this.activeGrammarDocument();
        if (!document) {
            return;
        }

        const result = await this.service.getRefactoringEdits(document.uri.toString(), {
            kind: "splitGrammar",
        });
        await this.applyResult(result);
    }

    /**
     * Combines the active parser grammar with its lexer grammar, or the active lexer grammar with a selected parser
     * grammar.
     */
    public async combineGrammar(): Promise<void> {
        const document = this.activeGrammarDocument();
        if (!document) {
            return;
        }

        const uri = document.uri.toString();
        const info = await this.service.getGrammarInfo(uri);
        if (info.type === GrammarType.Lexer) {
            const selection = await window.showOpenDialog({
                canSelectMany: false,
                filters: { "ANTLR Grammar": ["g4", "g"] },
                openLabel: "Select Parser Grammar",
            });
            if (!selection || selection.length === 0) {
                return;
            }

            const result = await this.service.getRefactoringEdits(uri, {
                kind: "combineGrammar",
                parserUri: selection[0].toString(),
            });
            await this.applyResult(result);

            return;
        }

        const result = await this.service.getRefactoringEdits(uri, {
            kind: "combineGrammar",
        });
        if (result.reason?.includes("tokenVocab") || result.reason?.includes("Cannot find the lexer grammar")) {
            const selection = await window.showOpenDialog({
                canSelectMany: false,
                filters: { "ANTLR Grammar": ["g4", "g"] },
                openLabel: "Select Lexer Grammar",
            });
            if (selection && selection.length > 0) {
                const combined = await this.service.getRefactoringEdits(uri, {
                    kind: "combineGrammar",
                    lexerUri: selection[0].toString(),
                });
                await this.applyResult(combined);

                return;
            }
        }

        await this.applyResult(result);
    }

    /**
     * Inlines all imports of the active grammar recursively.
     */
    public async inlineImports(): Promise<void> {
        const document = this.activeGrammarDocument();
        if (!document) {
            return;
        }

        const result = await this.service.getRefactoringEdits(document.uri.toString(), {
            kind: "inlineImports",
        });
        await this.applyResult(result);
    }

    /**
     * Moves the rules at the active selection (or cursor) into a new imported grammar.
     */
    public async extractRulesToGrammar(): Promise<void> {
        const editor = window.activeTextEditor;
        if (!editor || !FrontendUtils.isGrammarFile(editor.document)) {
            void window.showInformationMessage("Open a grammar file to extract rules.");

            return;
        }

        const uri = editor.document.uri.toString();
        const info = await this.service.getGrammarInfo(uri);
        const selectedRanges = editor.selections.map((selection) => {
            return toServiceRange(selection);
        });
        const selectedNames = new Set<string>();
        for (const rule of info.rules) {
            const definition = rule.definition;
            if (!definition) {
                continue;
            }

            const intersects = selectedRanges.some((range) => {
                const isEmpty = range.start.line === range.end.line
                    && range.start.character === range.end.character;
                if (isEmpty) {
                    return RefactoringActions.rangeContains(definition.range, range.start);
                }

                return RefactoringActions.rangesOverlap(definition.range, range);
            });
            if (intersects) {
                selectedNames.add(rule.name);
            }
        }

        if (selectedNames.size === 0) {
            void window.showInformationMessage("Place the cursor in a rule or select rules to move.");

            return;
        }

        const rules = info.rules.filter((rule) => {
            return selectedNames.has(rule.name);
        }).map((rule) => {
            return rule.name;
        });
        const grammarName = await window.showInputBox({
            prompt: "Name of the new grammar",
            value: `${info.name}Common`,
            validateInput: (value) => {
                if (!RefactoringActions.identifierPattern.test(value)) {
                    return "The grammar name must start with a letter and may contain letters, digits and underscores.";
                }

                return undefined;
            },
        });
        if (grammarName === undefined) {
            return;
        }

        const result = await this.service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules,
            grammarName,
        });
        await this.applyResult(result);
    }

    /**
     * Shows the improvements anchored at the given range and applies the selected one.
     *
     * @param args The command arguments supplied by the improvement code lens.
     */
    public async showImprovements(args?: IImprovementCommandArguments): Promise<void> {
        if (!args) {
            return;
        }

        const commandArgs = args;
        const uri = Uri.parse(commandArgs.uri);
        const improvements = this.dismissed.filter(uri, await this.service.getImprovements(commandArgs.uri))
            .filter((improvement) => {
                return RefactoringActions.rangesEqual(improvement.range, commandArgs.range);
            });
        if (improvements.length === 0) {
            void window.showInformationMessage("No improvements are available for this block.");

            return;
        }

        const items: IImprovementQuickPickItem[] = improvements.map((improvement) => {
            return {
                label: improvement.title,
                detail: improvement.description,
                improvement,
                buttons: [{
                    iconPath: new ThemeIcon("eye-closed"),
                    tooltip: "Ignore this improvement permanently",
                }],
            };
        });

        const quickPick = window.createQuickPick<IImprovementQuickPickItem>();
        quickPick.placeholder = "Select an improvement";
        quickPick.items = items;
        quickPick.onDidTriggerItemButton((event) => {
            this.dismissed.dismiss(uri, event.item.improvement);
            this.onChange();
            quickPick.items = quickPick.items.filter((item) => {
                return item !== event.item;
            });
            if (quickPick.items.length === 0) {
                quickPick.hide();
                void window.showInformationMessage("No improvements are available for this block.");
            }
        });
        quickPick.onDidAccept(() => {
            const selected = quickPick.selectedItems;
            const active = quickPick.activeItems;
            const picked = selected.length > 0 ? selected[0] : active.length > 0 ? active[0] : undefined;
            quickPick.hide();
            if (picked) {
                void this.applyImprovement(picked.improvement);
            }
        });
        quickPick.onDidHide(() => {
            quickPick.dispose();
        });
        quickPick.show();
    }

    /**
     * Clears all dismissed improvements of the active grammar so they are shown again.
     */
    public resetImprovements(): void {
        const document = window.activeTextEditor?.document;
        if (!document || !FrontendUtils.isGrammarFile(document)) {
            void window.showInformationMessage("Open a grammar file to reset dismissed improvements.");

            return;
        }

        this.dismissed.reset(document.uri);
        this.onChange();
        void window.showInformationMessage("Dismissed improvements have been reset.");
    }

    private activeGrammarDocument(): TextDocument | undefined {
        const document = window.activeTextEditor?.document;
        if (!document || !FrontendUtils.isGrammarFile(document)) {
            void window.showInformationMessage("Open a grammar file to run this refactoring.");

            return undefined;
        }

        return document;
    }

    private async applyImprovement(improvement: IImprovement): Promise<void> {
        if (improvement.command) {
            await commands.executeCommand(improvement.command.command, ...(improvement.command.arguments ?? []));
        } else if (improvement.edit) {
            await this.applyWorkspaceEdit(improvement.edit);
        }
    }

    private async applyResult(result: IRefactoringResult): Promise<void> {
        if (result.reason) {
            void window.showErrorMessage(result.reason);

            return;
        }

        if (result.warnings && result.warnings.length > 0) {
            void window.showWarningMessage(result.warnings.join(" "));
        }

        if (result.edit) {
            await this.applyWorkspaceEdit(result.edit);
        }
    }

    private async applyWorkspaceEdit(edit: IWorkspaceEdit): Promise<void> {
        const applied = await workspace.applyEdit(toVSCodeWorkspaceEdit(edit), { isRefactoring: true });
        if (!applied) {
            return;
        }

        for (const uri of Object.keys(edit.creates ?? {})) {
            await window.showTextDocument(Uri.parse(uri), { preview: false });
        }
    }
}
