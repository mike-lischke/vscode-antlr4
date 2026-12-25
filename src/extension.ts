/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ExtensionContext, ExtensionMode } from "vscode";
import type { IExtensionTestApi } from "./types.js";
import { ExtensionHost } from "./ExtensionHost.js";
import { WebviewProvider } from "./frontend/webviews/WebviewProvider.js";
import { LocalAntlrLanguageService } from "./language-service/LocalAntlrLanguageService.js";

let extensionHost: ExtensionHost;

/**
 * Entry function for the extension. Called when the extension is activated.
 *
 * @param context The extension context from vscode.
 *
 * @returns A test API when running integration tests, undefined otherwise.
 */
export const activate = (context: ExtensionContext): IExtensionTestApi | undefined => {
    extensionHost = new ExtensionHost(context);

    LocalAntlrLanguageService.initialize();

    if (context.extensionMode === ExtensionMode.Test) {
        return {
            getTreeViewItems: (viewId, parentLabel) => {
                return extensionHost.getTreeViewItems(viewId, parentLabel);
            },
            getPrecedenceAssistantState: () => {
                return extensionHost.getPrecedenceAssistantState();
            },
            getGrammarConversionState: () => {
                return extensionHost.getGrammarConversionState();
            },
            setDebugInput: (value) => {
                extensionHost.setDebugInput(value);
            },
            getParseTreeWebviewHtml: () => {
                return extensionHost.getParseTreeWebviewHtml();
            },
            getParseTreeData: () => {
                return extensionHost.getParseTreeData();
            },
            getParseTreeSelection: () => {
                return extensionHost.getParseTreeSelection();
            },
            selectParseTreeNode: (nodeId) => {
                extensionHost.selectParseTreeNode(nodeId);
            },
            showWhatsNewIfNeeded: () => {
                return extensionHost.showWhatsNewIfNeeded();
            },
            resetWhatsNewState: () => {
                return extensionHost.resetWhatsNewState();
            },
        };
    }

    return undefined;
};

/**
 * Called by VS Code when the extension host shuts down. Keeps the remembered webviews when panels are disposed
 * during shutdown.
 */
export const deactivate = (): void => {
    WebviewProvider.beginShutdown();
};
