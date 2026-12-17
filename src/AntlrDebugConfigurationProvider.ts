/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    CancellationToken, DebugConfiguration, DebugConfigurationProvider, Uri, workspace, WorkspaceFolder, window,
} from "vscode";

import { FrontendUtils } from "./frontend/FrontendUtils.js";
import { WebviewProvider } from "./frontend/webviews/WebviewProvider.js";

/**
 * Validates launch configuration for grammar debugging.
 */
export class AntlrDebugConfigurationProvider implements DebugConfigurationProvider {
    public async resolveDebugConfiguration(_folder: WorkspaceFolder | undefined, config: DebugConfiguration,
        _token?: CancellationToken): Promise<DebugConfiguration | undefined | null> {

        if (workspace.getConfiguration("antlr4.generation").mode === "none") {
            void window.showErrorMessage("Interpreter data generation is disabled in the preferences (see " +
                "'antlr4.generation'). Set this at least to 'internal' to enable debugging.");

            return null;
        }

        if (!config.grammar) {
            const grammarFile = await this.findGrammarFile();
            if (!grammarFile) {
                void window.showInformationMessage(
                    "The ANTLR debugger can only be started for antlr-ng grammars.",
                );

                return undefined;
            }

            config.grammar = grammarFile;
        }

        if (!config.type) {
            config.type = "antlr-debug";
        }
        if (!config.request) {
            config.request = "launch";
        }
        if (!config.name) {
            config.name = "Debug Current Grammar";
        }
        config.printParseTree ??= true;

        return config;
    }

    private async findGrammarFile(): Promise<string | undefined> {
        const activeEditor = window.activeTextEditor;
        if (activeEditor && FrontendUtils.isGrammarFile(activeEditor.document)) {
            return activeEditor.document.fileName;
        }

        const webviewUri = WebviewProvider.getActiveGrammarUri();
        if (webviewUri) {
            await this.activateGrammarEditor(webviewUri);

            return webviewUri.fsPath;
        }

        const visibleGrammarEditor = window.visibleTextEditors.find((editor) => {
            return FrontendUtils.isGrammarFile(editor.document);
        });
        if (visibleGrammarEditor) {
            await window.showTextDocument(visibleGrammarEditor.document, {
                viewColumn: visibleGrammarEditor.viewColumn,
                preserveFocus: false,
                preview: false,
            });

            return visibleGrammarEditor.document.fileName;
        }

        const openGrammarDocuments = workspace.textDocuments.filter((document) => {
            return FrontendUtils.isGrammarFile(document);
        });
        if (openGrammarDocuments.length === 1) {
            const document = openGrammarDocuments[0];
            await window.showTextDocument(document, { preserveFocus: false, preview: false });

            return document.fileName;
        }

        return undefined;
    }

    private async activateGrammarEditor(uri: Uri): Promise<void> {
        const visibleEditor = window.visibleTextEditors.find((editor) => {
            return editor.document.uri.toString() === uri.toString();
        });
        if (visibleEditor) {
            await window.showTextDocument(visibleEditor.document, {
                viewColumn: visibleEditor.viewColumn,
                preserveFocus: false,
                preview: false,
            });

            return;
        }

        const document = await workspace.openTextDocument(uri);
        await window.showTextDocument(document, { preserveFocus: false, preview: false });
    }
}
