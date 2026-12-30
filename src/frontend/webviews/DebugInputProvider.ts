/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { randomBytes } from "node:crypto";

import {
    CancellationToken, commands, EventEmitter, ExtensionContext, WebviewView, WebviewViewProvider,
    WebviewViewResolveContext,
} from "vscode";
import type { Event } from "vscode";

import { applyHtmlTemplate } from "./HtmlTemplate.js";
import { FrontendUtils } from "../FrontendUtils.js";
import debugInputTemplate from "./templates/DebugInput.html?raw";

interface IDebugInputMessage {
    command?: unknown;
    value?: unknown;
}

export class DebugInputProvider implements WebviewViewProvider {
    private static readonly storageKey = "antlr4.debugInput";
    private static readonly inputDebounce = 500;

    private readonly inputChangeEmitter = new EventEmitter<string>();

    private view: WebviewView | undefined;
    private input: string;
    private saveTimer: ReturnType<typeof setTimeout> | undefined;
    private pendingInput: Promise<string | undefined> | undefined;
    private resolvePendingInput: ((value: string | undefined) => void) | undefined;

    public constructor(private context: ExtensionContext) {
        this.input = context.workspaceState.get<string>(DebugInputProvider.storageKey) ?? "";
    }

    /**
     * @returns An event that fires when the persisted debug input changed.
     */
    public get onDidChangeInput(): Event<string> {
        return this.inputChangeEmitter.event;
    }

    /**
     * @returns The current debug input.
     */
    public get currentInput(): string {
        return this.input;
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

        webviewView.webview.html = applyHtmlTemplate(debugInputTemplate, {
            contentSecurityPolicy,
            nonce,
        });
    }

    public async requestInput(): Promise<string | undefined> {
        if (this.input.length > 0) {
            return this.input;
        }

        this.pendingInput ??= new Promise<string | undefined>((resolve) => {
            this.resolvePendingInput = resolve;
        });

        // The debug views are only visible while a grammar is debugged. The input is requested while the launch is
        // still pending, so the context must be switched on before the view can be focused.
        await Promise.resolve(FrontendUtils.switchVsCodeContext("antlr4.isDebugging", true));
        try {
            await commands.executeCommand("antlr4.debugInput.focus");
        } catch {
            // The view may not be focusable yet. The user can open it manually.
        }

        this.view?.show(false);
        this.postMessage({ command: "requestInput" });

        return this.pendingInput;
    }

    public cancelInputRequest(): void {
        const resolve = this.resolvePendingInput;
        if (!resolve) {
            return;
        }

        this.resolvePendingInput = undefined;
        this.pendingInput = undefined;
        this.postMessage({ command: "cancelInput" });
        resolve(undefined);
    }

    /**
     * Sets and persists the debug input immediately. Used by the integration tests to start a debug session
     * without interacting with the input view.
     *
     * @param value The test input to remember.
     * @param notify Whether listeners should be notified about the change.
     */
    public setInput(value: string, notify = true): void {
        const changed = value !== this.input;
        this.input = value;
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = undefined;
        }

        void this.context.workspaceState.update(DebugInputProvider.storageKey, this.input);
        if (changed && notify) {
            this.inputChangeEmitter.fire(this.input);
        }
    }

    private handleMessage(message: unknown): void {
        if (!message || typeof message !== "object") {
            return;
        }

        const { command, value } = message as IDebugInputMessage;
        switch (command) {
            case "ready": {
                this.postMessage({ command: "setInput", value: this.input });
                if (this.pendingInput) {
                    this.postMessage({ command: "requestInput" });
                }

                break;
            }

            case "inputChanged": {
                if (typeof value === "string") {
                    this.scheduleInputSave(value);
                }

                break;
            }

            case "submitInput": {
                if (typeof value === "string" && value.length > 0) {
                    this.setInput(value);
                    const resolve = this.resolvePendingInput;
                    this.resolvePendingInput = undefined;
                    this.pendingInput = undefined;
                    resolve?.(value);
                }

                break;
            }

            case "cancelInput": {
                this.cancelInputRequest();

                break;
            }

            default:
        }
    }

    private scheduleInputSave(value: string): void {
        this.input = value;
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
        }

        this.saveTimer = setTimeout(() => {
            this.saveTimer = undefined;
            void this.context.workspaceState.update(DebugInputProvider.storageKey, this.input);
            this.inputChangeEmitter.fire(this.input);
        }, DebugInputProvider.inputDebounce);
    }

    private postMessage(message: unknown): void {
        void this.view?.webview.postMessage(message);
    }
}
