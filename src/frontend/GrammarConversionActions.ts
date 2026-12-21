/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";

import {
    commands, TabInputText, TabInputTextDiff, Uri, window, workspace,
} from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";
import type { IGrammarConversionSnapshot } from "../types.js";
import { FrontendUtils } from "./FrontendUtils.js";
import type { GrammarConversionReportProvider } from "./GrammarConversionReportProvider.js";

/** Implements the legacy grammar conversion commands and their report/diff integration. */
export class GrammarConversionActions {
    private generatedUri: Uri | undefined;

    public constructor(private readonly service: IAntlrLanguageService,
        private readonly reportProvider: GrammarConversionReportProvider) { }

    /**
     * Converts the given legacy grammar and opens the result in the VS Code diff editor.
     *
     * @param sourceUri The URI of the grammar to convert.
     */
    public async convert(sourceUri: Uri): Promise<void> {
        const conversion = await this.service.convertLegacyGrammar(sourceUri.toString());
        if (conversion.text === undefined) {
            this.reportProvider.setSnapshot(undefined);
            void FrontendUtils.switchVsCodeContext("antlr4.hasConversionReport", false);
            void window.showErrorMessage(conversion.reason ?? "The grammar could not be converted.");

            return;
        }

        const fallbackName = path.basename(sourceUri.fsPath, path.extname(sourceUri.fsPath));
        const grammarName = conversion.grammarName ?? fallbackName;
        const file = conversion.files?.[0];
        const fileName = file?.fileName ?? `${grammarName}.g4`;
        const text = file?.text ?? conversion.text;
        const outputDirectoryPath = path.dirname(sourceUri.fsPath);
        const snapshot: IGrammarConversionSnapshot = {
            sourceUri: sourceUri.toString(),
            sourceLabel: this.sourceLabel(sourceUri),
            grammarName,
            fileName,
            outputDirectoryPath,
            outputPath: path.join(outputDirectoryPath, fileName),
            text,
            report: [...conversion.report],
        };

        await this.closeGeneratedTabs();
        this.reportProvider.setSnapshot(snapshot);
        await Promise.resolve(FrontendUtils.switchVsCodeContext("antlr4.hasConversionReport", true));
        try {
            await commands.executeCommand("antlr4.conversionReport.focus");
        } catch {
            // The view may not be focusable yet. The user can open it from the activity bar.
        }

        await this.openConvertedDiff(snapshot);
    }

    /**
     * Writes the last converted grammar to the source folder.
     */
    public async write(): Promise<void> {
        const snapshot = this.reportProvider.current;
        if (!snapshot) {
            return;
        }

        if (fs.existsSync(snapshot.outputPath)) {
            const choice = await window.showWarningMessage(
                `${snapshot.fileName} already exists in this folder. Overwrite?`,
                { modal: true },
                "Overwrite",
            );
            if (choice !== "Overwrite") {
                return;
            }
        }

        try {
            await fs.promises.writeFile(snapshot.outputPath, snapshot.text, "utf8");
        } catch (error: unknown) {
            void window.showErrorMessage("The converted grammar could not be written: "
                + (error instanceof Error ? error.message : String(error)));

            return;
        }

        void window.showInformationMessage(`Converted grammar written to ${snapshot.outputPath}.`);
    }

    /**
     * Reopens the VS Code diff between the source grammar and the last conversion result.
     */
    public async showDiff(): Promise<void> {
        const snapshot = this.reportProvider.current;
        if (!snapshot) {
            return;
        }

        await this.openConvertedDiff(snapshot);
    }

    /**
     * Clears the conversion report and hides the report view.
     */
    public clear(): void {
        void this.closeGeneratedTabs();
        this.reportProvider.setSnapshot(undefined);
        void FrontendUtils.switchVsCodeContext("antlr4.hasConversionReport", false);
    }

    /**
     * Opens the conversion diff and selects the line of a report entry in the original grammar side.
     *
     * @param sourceUri The URI of the source grammar.
     * @param line The 1-based source line.
     */
    public async revealReportEntry(sourceUri: string, line: number): Promise<void> {
        const snapshot = this.reportProvider.current;
        if (snapshot === undefined || !Number.isFinite(line)) {
            return;
        }

        if (snapshot.sourceUri !== sourceUri) {
            return;
        }

        const document = await workspace.openTextDocument(Uri.parse(sourceUri));
        const lineIndex = Math.min(Math.max(Math.floor(line) - 1, 0), Math.max(document.lineCount - 1, 0));
        const lineLength = document.lineAt(lineIndex).text.length;
        const lineNumber = lineIndex + 1;

        await this.openConvertedDiff(snapshot);

        // The secondary diff side is the original grammar (left side) where the report line numbers refer to.
        await commands.executeCommand("workbench.action.compareEditor.focusSecondarySide");
        await commands.executeCommand("setSelection", {
            selection: {
                selectionStartLineNumber: lineNumber,
                selectionStartColumn: 1,
                positionLineNumber: lineNumber,
                positionColumn: lineLength + 1,
            },
        });
        await commands.executeCommand("revealLine", { lineNumber, at: "center" });
    }

    private async openConvertedDiff(snapshot: IGrammarConversionSnapshot): Promise<void> {
        const sourceDocument = await workspace.openTextDocument(Uri.parse(snapshot.sourceUri));
        let generatedDocument = this.generatedUri
            ? workspace.textDocuments.find((document) => {
                return document.uri.toString() === this.generatedUri?.toString();
            })
            : undefined;
        if (!generatedDocument) {
            generatedDocument = await workspace.openTextDocument({
                language: "antlr",
                content: snapshot.text,
            });
            this.generatedUri = generatedDocument.uri;
        }

        await commands.executeCommand("vscode.diff", sourceDocument.uri, generatedDocument.uri,
            `${path.basename(sourceDocument.uri.fsPath)} ↔ ${snapshot.fileName}`);
    }

    private async closeGeneratedTabs(): Promise<void> {
        const generated = this.generatedUri;
        this.generatedUri = undefined;
        if (!generated) {
            return;
        }

        const generatedString = generated.toString();
        const tabs = window.tabGroups.all.flatMap((group) => {
            return group.tabs;
        }).filter((tab) => {
            const input = tab.input;
            if (input instanceof TabInputText) {
                return input.uri.toString() === generatedString;
            }

            if (input instanceof TabInputTextDiff) {
                return input.modified.toString() === generatedString;
            }

            return false;
        });
        if (tabs.length > 0) {
            await window.tabGroups.close(tabs);
        }
    }

    private sourceLabel(uri: Uri): string {
        const relative = workspace.asRelativePath(uri, false);
        const label = relative.length > 0 ? relative : uri.fsPath;

        return label.replaceAll(path.sep, "/");
    }
}
