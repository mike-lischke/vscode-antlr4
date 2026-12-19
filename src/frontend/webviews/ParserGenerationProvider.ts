/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { existsSync } from "node:fs";
import * as path from "path";

import {
    CancellationToken, commands, ExtensionContext, TextDocument, TextEditor, Uri, Webview, WebviewView,
    WebviewViewProvider, WebviewViewResolveContext, window,
} from "vscode";

import type { IAntlrLanguageService } from "../../language-service/api/index.js";
import { defaultTargetLanguageNames } from "../../language-service/analysis/target-generators.js";
import type { IParserGenerationSettings, IParserGenerationState } from "../../webview-scripts/types.js";
import {
    defaultParserGenerationSettings, normalizeParserGenerationSettings, parserGenerationSettingsEqual,
} from "../../webview-scripts/ParserGenerationOptions.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { WebviewProvider } from "./WebviewProvider.js";
import parserGenerationTemplate from "./templates/ParserGeneration.html?raw";

interface IParserGenerationViewMessage {
    command?: unknown;
    filePath?: unknown;
    settings?: unknown;
    field?: unknown;
    current?: unknown;
}

export class ParserGenerationProvider extends WebviewProvider implements WebviewViewProvider {
    private view: WebviewView | undefined;
    private documentUri: Uri | undefined;
    private settings: IParserGenerationSettings = { ...defaultParserGenerationSettings };
    private saveTimer: ReturnType<typeof setTimeout> | undefined;
    private generating = false;

    public constructor(service: IAntlrLanguageService, context: ExtensionContext,
        private readonly generator: (uri: Uri, settings: IParserGenerationSettings) => Promise<void>) {
        super(service, context);
    }

    public resolveWebviewView(webviewView: WebviewView, _context: WebviewViewResolveContext,
        _token: CancellationToken): void {
        if (!this.documentUri) {
            this.updateForEditor(window.activeTextEditor);
        }

        this.view = webviewView;
        webviewView.webview.options = { enableScripts: true };

        webviewView.onDidDispose(() => {
            if (this.view === webviewView) {
                this.view = undefined;
            }

            this.flushSave();
        });

        webviewView.webview.onDidReceiveMessage((message: unknown) => {
            this.handleViewMessage(message);
        });

        webviewView.webview.html = this.generateHtml(webviewView.webview);
    }

    /**
     * Updates the grammar shown in the view for the given active editor.
     *
     * @param editor The active text editor.
     */
    public updateForEditor(editor: TextEditor | undefined): void {
        if (editor && FrontendUtils.isGrammarFile(editor.document)) {
            this.setDocument(editor.document);
        }
    }

    /**
     * Clears the view when the grammar it currently shows is closed.
     *
     * @param uri The URI of the closed grammar document.
     */
    public documentClosed(uri: Uri): void {
        if (this.documentUri?.toString() !== uri.toString()) {
            return;
        }

        this.flushSave();
        this.documentUri = undefined;

        const editor = window.activeTextEditor;
        if (editor && FrontendUtils.isGrammarFile(editor.document)
            && editor.document.uri.toString() !== uri.toString()) {
            this.setDocument(editor.document);
        } else {
            this.settings = { ...defaultParserGenerationSettings };
            this.postState();
        }
    }

    /**
     * Shows the parser generation view for the given grammar and focuses it.
     *
     * @param document The grammar document to configure.
     */
    public async showForDocument(document: TextDocument): Promise<void> {
        this.setDocument(document);

        try {
            await commands.executeCommand("antlr4.parserGeneration.focus");
        } catch {
            // The view may not be focusable yet. The user can open it manually.
        }

        this.view?.show(false);
    }

    /**
     * Generates parser files for the given grammar with its current settings, without opening the view.
     *
     * @param document The grammar document to generate.
     */
    public async generateForDocument(document: TextDocument): Promise<void> {
        this.setDocument(document);
        await this.runGeneration();
    }

    private setDocument(document: TextDocument): void {
        const uri = document.uri;
        if (this.documentUri?.toString() === uri.toString()) {
            return;
        }

        this.flushSave();
        this.documentUri = uri;
        this.settings = this.loadSettings(uri);
        this.postState();
    }

    private loadSettings(uri: Uri): IParserGenerationSettings {
        const stored = this.context.workspaceState.get<unknown>(this.storageKey(uri.fsPath));

        return normalizeParserGenerationSettings(stored, defaultParserGenerationSettings);
    }

    private storageKey(filePath: string): string {
        return "antlr4.parserGeneration.settings." + FrontendUtils.hashForPath(filePath);
    }

    private scheduleSave(): void {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
        }

        this.saveTimer = setTimeout(() => {
            this.saveTimer = undefined;
            this.saveSettingsNow();
        }, 250);
    }

    private cancelSave(): void {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = undefined;
        }
    }

    private flushSave(): void {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = undefined;
            this.saveSettingsNow();
        }
    }

    private saveSettingsNow(): void {
        const uri = this.documentUri;
        if (!uri) {
            return;
        }

        const key = this.storageKey(uri.fsPath);
        if (parserGenerationSettingsEqual(this.settings, defaultParserGenerationSettings)) {
            void this.context.workspaceState.update(key, undefined);
        } else {
            void this.context.workspaceState.update(key, { ...this.settings });
        }
    }

    private resetToDefaults(): void {
        const uri = this.documentUri;
        if (!uri) {
            return;
        }

        this.cancelSave();
        this.settings = { ...defaultParserGenerationSettings };
        void this.context.workspaceState.update(this.storageKey(uri.fsPath), undefined);
        this.postState();
    }

    private browseDirectory(filePath: string, field: "outputDir" | "importDir", current: string): void {
        const grammarDirectory = path.dirname(filePath);
        const trimmed = current.trim();
        let defaultPath = grammarDirectory;
        if (trimmed.length > 0) {
            const resolved = path.isAbsolute(trimmed) ? trimmed : path.join(grammarDirectory, trimmed);
            if (existsSync(resolved)) {
                defaultPath = resolved;
            }
        }

        void window.showOpenDialog({
            defaultUri: Uri.file(defaultPath),
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: "Select Folder",
        }).then((selection) => {
            const selected = selection?.[0];
            if (selected && this.documentUri?.fsPath === filePath) {
                this.postMessage({
                    command: "directorySelected",
                    filePath,
                    field,
                    path: selected.fsPath,
                });
            }
        });
    }

    private async runGeneration(): Promise<void> {
        const uri = this.documentUri;
        if (!uri || this.generating) {
            return;
        }

        this.generating = true;
        this.postMessage({ command: "generationStarted", filePath: uri.fsPath });
        this.saveSettingsNow();
        const settings = { ...this.settings };
        try {
            await this.generator(uri, settings);
            if (this.documentUri?.toString() === uri.toString()) {
                this.postMessage({
                    command: "generationFinished",
                    filePath: uri.fsPath,
                    success: true,
                    outputDir: this.resolveOutputDir(uri, settings),
                });
            }
        } catch (reason: unknown) {
            if (this.documentUri?.toString() === uri.toString()) {
                this.postMessage({
                    command: "generationFinished",
                    filePath: uri.fsPath,
                    success: false,
                    message: reason instanceof Error ? reason.message : String(reason),
                });
            }
        } finally {
            this.generating = false;
            if (this.documentUri?.toString() !== uri.toString()) {
                this.postState();
            }
        }
    }

    private resolveOutputDir(uri: Uri, settings: IParserGenerationSettings): string {
        const basePath = path.dirname(uri.fsPath);
        const outputDir = settings.outputDir.trim();
        if (!outputDir) {
            return basePath;
        }

        return path.isAbsolute(outputDir) ? outputDir : path.join(basePath, outputDir);
    }

    private handleViewMessage(message: unknown): void {
        if (!message || typeof message !== "object") {
            return;
        }

        const { command, filePath, settings, field, current } = message as IParserGenerationViewMessage;
        const currentPath = this.documentUri?.fsPath;
        switch (command) {
            case "ready": {
                this.postState();

                break;
            }

            case "settingsChanged": {
                if (typeof filePath === "string" && filePath === currentPath) {
                    this.settings = normalizeParserGenerationSettings(settings, defaultParserGenerationSettings);
                    this.scheduleSave();
                }

                break;
            }

            case "generate": {
                if (typeof filePath === "string" && filePath === currentPath) {
                    this.settings = normalizeParserGenerationSettings(settings, defaultParserGenerationSettings);
                    void this.runGeneration();
                }

                break;
            }

            case "resetDefaults": {
                if (typeof filePath === "string" && filePath === currentPath) {
                    this.resetToDefaults();
                }

                break;
            }

            case "browseDirectory": {
                if (typeof filePath === "string" && filePath === currentPath
                    && (field === "outputDir" || field === "importDir")) {
                    this.browseDirectory(filePath, field, typeof current === "string" ? current : "");
                }

                break;
            }

            default: {
                break;
            }
        }
    }

    private buildState(): IParserGenerationState {
        const uri = this.documentUri;

        return {
            filePath: uri?.fsPath ?? "",
            grammarName: uri ? path.basename(uri.fsPath) : "",
            settings: { ...this.settings },
            languages: defaultTargetLanguageNames(),
            generating: this.generating,
        };
    }

    private generateHtml(webview: Webview): string {
        const nonce = this.generateNonce();
        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/ParserGenerationRenderer.mjs",
            this.context, webview);

        return this.fillHtmlTemplate(parserGenerationTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            nonce,
            rendererScriptPath,
            initialData: this.serializeForScript(this.buildState()),
        });
    }

    private postState(): void {
        this.postMessage({ command: "updateState", state: this.buildState() });
    }

    private postMessage(message: Record<string, unknown>): void {
        void this.view?.webview.postMessage(message);
    }
}
