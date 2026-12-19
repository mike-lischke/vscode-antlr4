/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";

import { Uri, Webview, window } from "vscode";

import { SymbolKind } from "../../language-service/api/index.js";
import type { ISentenceGenerationOptions } from "../../types.js";
import type { ISentenceGenerationRule } from "../../webview-scripts/types.js";
import {
    defaultSentenceGenerationOptions, validateSentenceGenerationOptions,
} from "../../webview-scripts/SentenceGenerationOptions.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { IWebviewShowOptions, WebviewProvider } from "./WebviewProvider.js";
import sentenceGenerationTemplate from "./templates/SentenceGeneration.html?raw";

interface ISentenceGenerationInitialData {
    filePath: string;
    rules: ISentenceGenerationRule[];
    selectedRule: string;
    options: ISentenceGenerationOptions;
    defaults: Required<ISentenceGenerationOptions>;
}

export class SentenceGenerationProvider extends WebviewProvider {
    protected override get webviewKind(): string {
        return "sentences";
    }

    public setRule(ruleName: string | undefined): void {
        this.currentRule = ruleName;
    }

    public override async generateContent(webview: Webview, uri: Uri,
        _options: IWebviewShowOptions): Promise<string> {
        const filePath = uri.fsPath;
        const currentRule = this.currentRule;
        const rules = await this.collectRules(uri.toString());
        const initialData: ISentenceGenerationInitialData = {
            filePath,
            rules,
            selectedRule: this.selectRule(rules, currentRule),
            options: this.loadOptions(filePath),
            defaults: defaultSentenceGenerationOptions,
        };

        const nonce = this.generateNonce();
        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/SentenceGenerationRenderer.mjs",
            this.context, webview);

        return this.fillHtmlTemplate(sentenceGenerationTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            nonce,
            grammarName: this.escapeHtml(path.basename(filePath)),
            rendererScriptPath,
            initialData: this.serializeForScript(initialData),
        });
    }

    protected override handleMessage(message: Record<string, unknown>): boolean {
        switch (message.command) {
            case "generateSentences": {
                void this.generateSentences(message);

                return true;
            }

            case "browseActionFile": {
                this.browseActionFile(message);

                return true;
            }

            default: {
                return false;
            }
        }
    }

    protected override async updateContent(uri: Uri): Promise<boolean> {
        const filePath = uri.fsPath;
        const currentRule = this.currentRule;
        const rules = await this.collectRules(uri.toString());

        return this.sendMessage(uri, {
            command: "updateGrammar",
            filePath,
            rules,
            selectedRule: this.selectRule(rules, currentRule),
        });
    }

    private async collectRules(uri: string): Promise<ISentenceGenerationRule[]> {
        const parserRules: ISentenceGenerationRule[] = [];
        const lexerRules: ISentenceGenerationRule[] = [];
        for (const symbol of await this.service.getDocumentSymbols(uri)) {
            switch (symbol.kind) {
                case SymbolKind.ParserRule: {
                    parserRules.push({ name: symbol.name, kind: "parser" });

                    break;
                }

                case SymbolKind.LexerRule:
                case SymbolKind.FragmentLexerToken: {
                    lexerRules.push({ name: symbol.name, kind: "lexer" });

                    break;
                }

                default: {
                    break;
                }
            }
        }

        return [...parserRules, ...lexerRules];
    }

    private selectRule(rules: ISentenceGenerationRule[], requestedRule: string | undefined): string {
        if (requestedRule && rules.some((rule) => {
            return rule.name === requestedRule;
        })) {
            return requestedRule;
        }

        return rules[0]?.name ?? "";
    }

    private storageKey(filePath: string): string {
        return "antlr4.sentenceGeneration.options." + FrontendUtils.hashForPath(filePath);
    }

    private loadOptions(filePath: string): ISentenceGenerationOptions {
        const stored = this.context.workspaceState.get<unknown>(this.storageKey(filePath));
        const result = validateSentenceGenerationOptions(stored);
        if (result.options) {
            return result.options;
        }

        return { ...defaultSentenceGenerationOptions, ruleMappings: {} };
    }

    private saveOptions(filePath: string, options: ISentenceGenerationOptions): void {
        void this.context.workspaceState.update(this.storageKey(filePath), options);
    }

    private async generateSentences(message: Record<string, unknown>): Promise<void> {
        const filePath = message.filePath;
        if (typeof filePath !== "string") {
            return;
        }

        const rule = message.rule;
        if (typeof rule !== "string" || rule.length === 0) {
            this.sendGenerationError(filePath, "No rule selected.");

            return;
        }

        const validation = validateSentenceGenerationOptions(message.options);
        if (!validation.options) {
            this.sendGenerationError(filePath, validation.error ?? "Invalid generation options.");

            return;
        }

        const options: ISentenceGenerationOptions = { ...validation.options };
        const actionFile = options.actionFile ?? "";
        if (actionFile.length > 0) {
            const resolvedActionFile = path.isAbsolute(actionFile)
                ? actionFile
                : path.join(path.dirname(filePath), actionFile);
            if (!fs.existsSync(resolvedActionFile)) {
                this.sendGenerationError(filePath, `Action file not found: ${resolvedActionFile}`);

                return;
            }

            options.actionFile = resolvedActionFile;
        }

        this.saveOptions(filePath, validation.options);

        const sentences: string[] = [];
        const start = Date.now();
        try {
            const iterable = this.service.generateSentences(Uri.file(filePath).toString(), rule, options);
            for await (const sentence of iterable) {
                sentences.push(sentence);
            }
        } catch (error: unknown) {
            this.sendGenerationError(filePath, error instanceof Error ? error.message : String(error));

            return;
        }

        this.sendMessage(Uri.file(filePath), {
            command: "sentencesGenerated",
            filePath,
            rule,
            sentences,
            durationMs: Date.now() - start,
        });
    }

    private browseActionFile(message: Record<string, unknown>): void {
        const filePath = message.filePath;
        if (typeof filePath !== "string") {
            return;
        }

        const current = typeof message.current === "string" ? message.current : "";
        const grammarDirectory = path.dirname(filePath);
        const defaultPath = current.length > 0
            ? (path.isAbsolute(current) ? current : path.join(grammarDirectory, current))
            : grammarDirectory;

        void window.showOpenDialog({
            defaultUri: Uri.file(defaultPath),
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            openLabel: "Select Action File",
            filters: {
                "JavaScript Files": ["js", "mjs", "cjs"],
                "All Files": ["*"],
            },
        }).then((selection) => {
            const selected = selection?.[0];
            if (selected) {
                this.sendMessage(Uri.file(filePath), {
                    command: "actionFileSelected",
                    filePath,
                    actionFile: selected.fsPath,
                });
            }
        });
    }

    private sendGenerationError(filePath: string, message: string): void {
        this.sendMessage(Uri.file(filePath), {
            command: "generationError",
            filePath,
            message,
        });
    }
}
