/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    commands, QuickPickItem, ThemeIcon, Uri, window, workspace,
} from "vscode";

import type {
    IAntlrLanguageService, IExtractRuleCommandArguments, IImprovement, IImprovementCommandArguments, IRange,
    IRefactoringResult,
} from "../language-service/api/index.js";
import { DismissedImprovements } from "./DismissedImprovements.js";
import { FrontendUtils } from "./FrontendUtils.js";
import { toVSCodeWorkspaceEdit } from "./frontend-utilities.js";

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

    private async applyImprovement(improvement: IImprovement): Promise<void> {
        if (improvement.command) {
            await commands.executeCommand(improvement.command.command, ...(improvement.command.arguments ?? []));
        } else if (improvement.edit) {
            await workspace.applyEdit(toVSCodeWorkspaceEdit(improvement.edit), { isRefactoring: true });
        }
    }

    private async applyResult(result: IRefactoringResult): Promise<void> {
        if (result.reason) {
            void window.showWarningMessage(result.reason);

            return;
        }

        if (result.edit) {
            await workspace.applyEdit(toVSCodeWorkspaceEdit(result.edit), { isRefactoring: true });
        }
    }
}
