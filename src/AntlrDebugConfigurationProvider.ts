/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    CancellationToken, DebugConfiguration, DebugConfigurationProvider, ProviderResult, workspace, WorkspaceFolder,
    window,
} from "vscode";

import { FrontendUtils } from "./frontend/FrontendUtils.js";

/**
 * Validates launch configuration for grammar debugging.
 */
export class AntlrDebugConfigurationProvider implements DebugConfigurationProvider {
    public resolveDebugConfiguration(_folder: WorkspaceFolder | undefined, config: DebugConfiguration,
        _token?: CancellationToken): ProviderResult<DebugConfiguration> {

        if (workspace.getConfiguration("antlr4.generation").mode === "none") {
            void window.showErrorMessage("Interpreter data generation is disabled in the preferences (see " +
                "'antlr4.generation'). Set this at least to 'internal' to enable debugging.");

            return null;
        }

        if (!config.grammar) {
            const editor = window.activeTextEditor;
            if (!editor || !FrontendUtils.isGrammarFile(editor.document)) {
                void window.showInformationMessage(
                    "The ANTLR debugger can only be started for antlr-ng grammars.",
                );

                return undefined;
            }

            config.grammar = editor.document.fileName;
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
        config.input ??= "input.txt";
        config.printParseTree ??= true;

        return config;
    }
}
