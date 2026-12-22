/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { randomBytes } from "node:crypto";

import {
    CancellationToken, ExtensionContext, WebviewView, WebviewViewProvider, WebviewViewResolveContext,
} from "vscode";

import { applyHtmlTemplate } from "./HtmlTemplate.js";
import debugParsingTemplate from "./templates/DebugParsing.html?raw";

interface IDebugParsingMessage {
    command?: unknown;
    updateOnGrammarSave?: unknown;
    updateOnInputChange?: unknown;
}

export class DebugParsingProvider implements WebviewViewProvider {
    private static readonly grammarSaveStorageKey = "antlr4.debug.updateOnGrammarSave";
    private static readonly inputChangeStorageKey = "antlr4.debug.updateOnInputChange";

    private view: WebviewView | undefined;
    private autoUpdateOnGrammarSave: boolean;
    private autoUpdateOnInputChange: boolean;

    public constructor(private context: ExtensionContext) {
        this.autoUpdateOnGrammarSave = context.workspaceState.get<boolean>(
            DebugParsingProvider.grammarSaveStorageKey) ?? true;
        this.autoUpdateOnInputChange = context.workspaceState.get<boolean>(
            DebugParsingProvider.inputChangeStorageKey) ?? true;
    }

    /**
     * @returns Whether saving a grammar should automatically refresh the open parse tree.
     */
    public get updateOnGrammarSave(): boolean {
        return this.autoUpdateOnGrammarSave;
    }

    /**
     * @returns Whether changing the debug input should automatically refresh the open parse tree.
     */
    public get updateOnInputChange(): boolean {
        return this.autoUpdateOnInputChange;
    }

    public resolveWebviewView(webviewView: WebviewView, _context: WebviewViewResolveContext,
        _token: CancellationToken): void {
        this.view = webviewView;
        webviewView.webview.options = { enableScripts: true };

        webviewView.onDidDispose(() => {
            if (this.view === webviewView) {
                this.view = undefined;
            }
        });

        webviewView.webview.onDidReceiveMessage((message: unknown) => {
            this.handleMessage(message);
        });

        const nonce = randomBytes(16).toString("hex");
        const contentSecurityPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
            `script-src 'nonce-${nonce}'; ` +
            `style-src ${webviewView.webview.cspSource} 'unsafe-inline';" />`;

        webviewView.webview.html = applyHtmlTemplate(debugParsingTemplate, {
            contentSecurityPolicy,
            nonce,
        });
    }

    private handleMessage(message: unknown): void {
        if (!message || typeof message !== "object") {
            return;
        }

        const { command, updateOnGrammarSave, updateOnInputChange } = message as IDebugParsingMessage;
        switch (command) {
            case "ready": {
                this.postSettings();

                break;
            }

            case "updateSettings": {
                if (typeof updateOnGrammarSave === "boolean"
                    && updateOnGrammarSave !== this.autoUpdateOnGrammarSave) {
                    this.autoUpdateOnGrammarSave = updateOnGrammarSave;
                    void this.context.workspaceState.update(
                        DebugParsingProvider.grammarSaveStorageKey, updateOnGrammarSave);
                }

                if (typeof updateOnInputChange === "boolean"
                    && updateOnInputChange !== this.autoUpdateOnInputChange) {
                    this.autoUpdateOnInputChange = updateOnInputChange;
                    void this.context.workspaceState.update(
                        DebugParsingProvider.inputChangeStorageKey, updateOnInputChange);
                }

                break;
            }

            default:
        }
    }

    private postSettings(): void {
        void this.view?.webview.postMessage({
            command: "setSettings",
            updateOnGrammarSave: this.autoUpdateOnGrammarSave,
            updateOnInputChange: this.autoUpdateOnInputChange,
        });
    }
}
