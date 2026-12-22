/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { basename, extname } from "path";

import { TextEditor, Uri, Webview, workspace } from "vscode";

import { SymbolKind } from "../../language-service/api/index.js";
import type { IRRDDiagramNode, RRDDiagramAlignment } from "../../webview-scripts/types.js";
import type { IWebviewMessage, IWebviewShowOptions } from "./WebviewProvider.js";
import { WebviewProvider } from "./WebviewProvider.js";
import { FrontendUtils } from "../FrontendUtils.js";
import railroadDiagramEmptyTemplate from "./templates/RailroadDiagramEmpty.html?raw";
import railroadDiagramFullListTemplate from "./templates/RailroadDiagramFullList.html?raw";
import railroadDiagramTemplate from "./templates/RailroadDiagram.html?raw";

export class RailroadDiagramProvider extends WebviewProvider {
    protected override get webviewKind(): string {
        return "rrd";
    }

    public setRule(ruleName: string | undefined, ruleIndex: number | undefined): void {
        this.currentRule = ruleName;
        this.currentRuleIndex = ruleIndex;
    }

    public override async generateContent(webview: Webview, uri: Uri,
        options: IWebviewShowOptions): Promise<string> {
        const fileName = uri.fsPath;
        const baseName = basename(fileName, extname(fileName));
        const nonce = this.generateNonce();
        const contentSecurityPolicy = this.generateContentSecurityPolicy(webview, nonce);

        const currentRule = this.currentRule;
        const currentRuleIndex = this.currentRuleIndex;

        const basePath = FrontendUtils.getOutPath("", this.context, webview) + "/";
        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/RailroadDiagramRenderer.mjs", this.context,
            webview);
        const minimapScriptPath = FrontendUtils.getOutPath("webview-scripts/RailroadMinimap.mjs", this.context,
            webview);
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const graphLibPath = FrontendUtils.getNodeModulesPath(webview, "d3/dist/d3.js", this.context);
        const stripNamePart = workspace.getConfiguration("antlr4.rrd").get<string>("stripNamePart") ?? "";
        const wrapAfter = workspace.getConfiguration("antlr4.rrd").get<number>("wrapAfter") ?? 0;

        const templateValues: Record<string, string> = {
            contentSecurityPolicy,
            styles: this.getStyles(webview),
            basePath,
            nonce,
            graphLibPath,
            grammarName: this.escapeHtml(basename(fileName)),
            rendererScriptPath,
            minimapScriptPath,
            exportScriptPath,
        };

        if (options.fullList) {
            const entries: Array<{
                name: string;
                diagram: IRRDDiagramNode;
                alignment: RRDDiagramAlignment;
            }> = [];
            const symbols = await this.service.getDocumentSymbols(uri.toString());
            for (const symbol of symbols) {
                if (symbol.kind === SymbolKind.LexerRule
                    || symbol.kind === SymbolKind.ParserRule
                    || symbol.kind === SymbolKind.FragmentLexerToken) {
                    const result = await this.service.getRailroadDiagram(uri.toString(), symbol.name,
                        { stripNamePart, wrapAfter });
                    entries.push({
                        name: symbol.name,
                        diagram: result.diagram,
                        alignment: result.wrapped ? "left" : "center",
                    });
                }
            }

            return this.fillHtmlTemplate(railroadDiagramFullListTemplate, {
                ...templateValues,
                baseName: this.escapeHtml(baseName),
                ruleCount: String(entries.length),
                diagramEntries: this.serializeForScript(entries),
            });
        }

        if (!currentRule || currentRuleIndex === undefined) {
            return this.fillHtmlTemplate(railroadDiagramEmptyTemplate, {
                contentSecurityPolicy,
            });
        }

        const result = await this.service.getRailroadDiagram(uri.toString(), currentRule,
            { stripNamePart, wrapAfter });

        return this.fillHtmlTemplate(railroadDiagramTemplate, {
            ...templateValues,
            ruleName: this.escapeHtml(currentRule),
            ruleIndex: `#${currentRuleIndex}`,
            alignment: this.serializeForScript(result.wrapped ? "left" : "center"),
            diagramData: this.serializeForScript(result.diagram),
            diagramStateKey: this.serializeForScript(`single:${currentRule}`),
        });
    }

    /**
     * Called when the webview must be updated. This can happen when:
     * - The user switched to another editor, which holds an antlr-ng grammar.
     * - The user moved the caret in an editor holding a grammar.
     * - New data was generated for the grammar in that editor.
     *
     * @param editor The editor that holds a grammar.
     * @param forced If true update regardless of the selected rule (e.g. when new ATN data was generated).
     */
    public override update(editor: TextEditor, forced = false): void {
        void this.updateForEditor(editor, forced);
    }

    protected override handleMessage(message: IWebviewMessage, uri: Uri): boolean {
        if (message.command !== "getRailroadDiagram") {
            return false;
        }

        const requestId = message.requestId;
        const ruleName = message.ruleName;
        if (typeof requestId !== "number" || typeof ruleName !== "string") {
            return true;
        }

        const stripNamePart = workspace.getConfiguration("antlr4.rrd").get<string>("stripNamePart") ?? "";
        const wrapAfter = workspace.getConfiguration("antlr4.rrd").get<number>("wrapAfter") ?? 0;
        void this.service.getRailroadDiagram(uri.toString(), ruleName, { stripNamePart, wrapAfter }).then(
            (result) => {
                this.sendMessage(uri, {
                    command: "railroadDiagram",
                    requestId,
                    diagram: result.diagram,
                });
            },
            (reason: unknown) => {
                this.sendMessage(uri, {
                    command: "railroadDiagram",
                    requestId,
                    error: String(reason),
                });
            },
        );

        return true;
    }

    private async updateForEditor(editor: TextEditor, forced: boolean): Promise<void> {
        // The full diagram list does not depend on the caret position, so caret moves must not rebuild it.
        if (this.getWebviewOptions(editor.document.uri)?.fullList) {
            if (forced) {
                super.update(editor);
            }

            return;
        }

        // Keep track of the currently selected rule in the given editor and update an open single-rule
        // diagram when the rule changes.
        const caret = editor.selection.active;
        const ruleAtPosition = await this.service.getRuleAtPosition(editor.document.uri.toString(),
            { line: caret.line, character: caret.character });

        if (ruleAtPosition?.index === undefined) {
            this.setRule(undefined, undefined);
            super.update(editor);

            return;
        }

        if (this.currentRule !== ruleAtPosition.name || this.currentRuleIndex !== ruleAtPosition.index || forced) {
            this.setRule(ruleAtPosition.name, ruleAtPosition.index);
            super.update(editor);
        }
    }
}
