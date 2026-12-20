/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";

import {
    CancellationToken, commands, ExtensionContext, TextDocument, TextEditor, Uri, Webview, WebviewView,
    WebviewViewProvider, WebviewViewResolveContext, window, workspace,
} from "vscode";

import type {
    IAntlrLanguageService, IPosition, IPrecedenceTableRequest,
} from "../../language-service/api/index.js";
import type {
    IPrecedenceAssistantEditorState, IPrecedenceAssistantState,
} from "../../webview-scripts/types.js";
import { parsePrecedenceAssistantEditorState } from "../../webview-scripts/PrecedenceAssistantOptions.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { toVSCodeWorkspaceEdit } from "../frontend-utilities.js";
import { WebviewProvider } from "./WebviewProvider.js";
import precedenceAssistantTemplate from "./templates/PrecedenceAssistant.html?raw";

interface IAssistantViewMessage {
    command?: unknown;
    requestId?: unknown;
    state?: unknown;
}

export class PrecedenceAssistantProvider extends WebviewProvider implements WebviewViewProvider {
    private view: WebviewView | undefined;
    private documentUri: Uri | undefined;
    private position: IPosition | undefined;
    private loadedKey: string | undefined;
    private loadId = 0;
    private state: IPrecedenceAssistantState = PrecedenceAssistantProvider.emptyState();

    public constructor(service: IAntlrLanguageService, context: ExtensionContext) {
        super(service, context);
    }

    private static emptyState(): IPrecedenceAssistantState {
        return {
            filePath: "",
            grammarName: "",
            ruleName: "",
            primary: "",
            operators: [],
            directlyLeftRecursive: false,
        };
    }

    /**
     * The state currently shown in the assistant.
     *
     * @returns The assistant state.
     */
    public get currentState(): IPrecedenceAssistantState {
        return this.state;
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

        webviewView.onDidChangeVisibility(() => {
            if (webviewView.visible) {
                void this.loadTable(false);
            }
        });

        webviewView.webview.onDidReceiveMessage((message: unknown) => {
            this.handleViewMessage(message);
        });

        webviewView.webview.html = this.generateHtml(webviewView.webview);
        this.updateForEditor(window.activeTextEditor);
    }

    /**
     * Follows the active grammar editor and loads the precedence table of the rule at the cursor when it changes.
     *
     * @param editor The active text editor.
     */
    public updateForEditor(editor: TextEditor | undefined): void {
        if (!editor || !FrontendUtils.isGrammarFile(editor.document)) {
            if (this.documentUri) {
                this.documentUri = undefined;
                this.position = undefined;
                this.loadedKey = undefined;
                this.state = PrecedenceAssistantProvider.emptyState();
                this.postState();
            }

            return;
        }

        this.documentUri = editor.document.uri;
        this.position = editor.selection.active;
        if (this.view?.visible) {
            void this.loadTable(false);
        }
    }

    /**
     * Clears the assistant when the grammar it shows is closed.
     *
     * @param uri The URI of the closed grammar document.
     */
    public documentClosed(uri: Uri): void {
        if (this.documentUri?.toString() !== uri.toString()) {
            return;
        }

        this.documentUri = undefined;
        this.position = undefined;
        this.loadedKey = undefined;
        this.state = PrecedenceAssistantProvider.emptyState();
        this.postState();
    }

    /**
     * Shows the precedence assistant for the given grammar document and focuses its view.
     *
     * @param document The grammar document.
     * @param position The cursor position inside a rule of the document.
     */
    public async showForDocument(document: TextDocument, position?: IPosition): Promise<void> {
        this.documentUri = document.uri;
        this.position = position ?? window.activeTextEditor?.selection.active ?? { line: 0, character: 0 };
        this.loadedKey = undefined;

        try {
            await commands.executeCommand("antlr4.precedenceAssistant.focus");
        } catch {
            // The view may not be focusable yet. The user can open it manually.
        }

        this.view?.show(false);
        await this.loadTable(true);
    }

    private async loadTable(force: boolean): Promise<void> {
        const uri = this.documentUri;
        const position = this.position;
        if (!uri || !position) {
            this.state = PrecedenceAssistantProvider.emptyState();
            this.postState();

            return;
        }

        const loadId = ++this.loadId;
        const uriString = uri.toString();
        const table = await this.service.getPrecedenceTable(uriString, position);
        if (loadId !== this.loadId) {
            return;
        }

        const key = `${uriString}|${table?.ruleName ?? ""}`;
        if (!force && key === this.loadedKey) {
            return;
        }
        this.loadedKey = key;

        const grammarName = path.basename(uri.fsPath);
        if (!table) {
            this.state = {
                filePath: uri.fsPath,
                grammarName,
                ruleName: "expr",
                primary: "primary",
                operators: [],
                directlyLeftRecursive: false,
            };
            this.postState();

            return;
        }

        const state: IPrecedenceAssistantState = {
            filePath: uri.fsPath,
            grammarName,
            ruleName: table.ruleName,
            primary: table.primary,
            operators: table.operators,
            directlyLeftRecursive: table.directlyLeftRecursive,
        };
        if (table.reason !== undefined) {
            state.reason = table.reason;
        }

        if (state.reason === undefined && state.operators.length > 0) {
            const preview = await this.previewFor(uriString, {
                ruleName: state.ruleName,
                primary: state.primary,
                operators: state.operators,
            });
            if (preview.preview !== undefined) {
                state.preview = preview.preview;
            } else if (preview.reason !== undefined) {
                state.previewReason = preview.reason;
            }
        }

        this.state = state;
        this.postState();
    }

    private async previewFor(uri: string, editorState: IPrecedenceAssistantEditorState): Promise<{
        preview?: string;
        reason?: string;
    }> {
        const request: IPrecedenceTableRequest = {
            kind: "precedenceTable",
            ruleName: editorState.ruleName,
            primary: editorState.primary,
            operators: editorState.operators,
        };
        if (this.position) {
            request.position = this.position;
        }

        const result = await this.service.getRefactoringEdits(uri, request);
        if (result.reason !== undefined) {
            return { reason: result.reason };
        }

        const newText = result.edit?.changes[uri]?.[0]?.newText;
        if (newText === undefined) {
            return { reason: "No rule could be generated from this table." };
        }

        return { preview: newText.trim() };
    }

    private async applyTable(editorState: IPrecedenceAssistantEditorState): Promise<void> {
        const uri = this.documentUri;
        if (!uri) {
            this.postMessage({ command: "error", message: "No grammar selected." });

            return;
        }

        const uriString = uri.toString();
        const request: IPrecedenceTableRequest = {
            kind: "precedenceTable",
            ruleName: editorState.ruleName,
            primary: editorState.primary,
            operators: editorState.operators,
        };
        if (this.position) {
            request.position = this.position;
        }

        const result = await this.service.getRefactoringEdits(uriString, request);
        if (result.reason !== undefined || !result.edit) {
            this.postMessage({
                command: "error",
                message: result.reason ?? "The rule could not be generated.",
            });

            return;
        }

        if (!await workspace.applyEdit(toVSCodeWorkspaceEdit(result.edit), { isRefactoring: true })) {
            this.postMessage({ command: "error", message: "The change could not be applied." });

            return;
        }

        const newText = result.edit.changes[uriString].at(0)?.newText ?? "";
        const ruleName = editorState.ruleName.trim();
        this.loadedKey = `${uriString}|${ruleName}`;
        this.state = {
            filePath: uri.fsPath,
            grammarName: path.basename(uri.fsPath),
            ruleName,
            primary: editorState.primary,
            operators: editorState.operators,
            directlyLeftRecursive: true,
            preview: newText.trim(),
        };
        this.postMessage({ command: "updateState", state: this.state, message: "Rule updated." });
    }

    private handleViewMessage(value: unknown): void {
        if (!value || typeof value !== "object") {
            return;
        }

        const message = value as IAssistantViewMessage;
        switch (message.command) {
            case "ready": {
                void this.loadTable(true);

                break;
            }

            case "reload": {
                if (window.activeTextEditor && FrontendUtils.isGrammarFile(window.activeTextEditor.document)) {
                    this.documentUri = window.activeTextEditor.document.uri;
                    this.position = window.activeTextEditor.selection.active;
                }
                this.loadedKey = undefined;
                void this.loadTable(true);

                break;
            }

            case "preview": {
                const requestId = typeof message.requestId === "number" ? message.requestId : 0;
                const editorState = parsePrecedenceAssistantEditorState(message.state);
                if (!editorState || !this.documentUri) {
                    this.postMessage({
                        command: "preview",
                        requestId,
                        reason: "No grammar selected.",
                    });

                    return;
                }

                void this.previewFor(this.documentUri.toString(), editorState).then((result) => {
                    this.postMessage({
                        command: "preview",
                        requestId,
                        preview: result.preview,
                        reason: result.reason,
                    });
                });

                break;
            }

            case "apply": {
                const editorState = parsePrecedenceAssistantEditorState(message.state);
                if (!editorState) {
                    this.postMessage({ command: "error", message: "Invalid precedence table state." });

                    return;
                }

                void this.applyTable(editorState);

                break;
            }

            default: {
                break;
            }
        }
    }

    private generateHtml(webview: Webview): string {
        const nonce = this.generateNonce();
        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/PrecedenceAssistantRenderer.mjs",
            this.context, webview);

        return this.fillHtmlTemplate(precedenceAssistantTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            nonce,
            rendererScriptPath,
            initialData: this.serializeForScript(this.state),
        });
    }

    private postState(): void {
        this.postMessage({ command: "updateState", state: this.state });
    }

    private postMessage(message: Record<string, unknown>): void {
        void this.view?.webview.postMessage(message);
    }
}
