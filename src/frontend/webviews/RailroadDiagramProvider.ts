/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { basename, extname } from "path";

import { TextEditor, Uri, Webview, workspace } from "vscode";

import { SymbolKind } from "../../types.js";
import { WebviewProvider, IWebviewShowOptions } from "./WebviewProvider.js";
import { FrontendUtils } from "../FrontendUtils.js";
import railroadDiagramEmptyTemplate from "./templates/RailroadDiagramEmpty.html?raw";
import railroadDiagramFullListTemplate from "./templates/RailroadDiagramFullList.html?raw";
import railroadDiagramTemplate from "./templates/RailroadDiagram.html?raw";

export class RailroadDiagramProvider extends WebviewProvider {
    public override generateContent(webview: Webview, uri: Uri, options: IWebviewShowOptions): string {
        const fileName = uri.fsPath;
        const baseName = basename(fileName, extname(fileName));
        const nonce = this.generateNonce();
        const contentSecurityPolicy = this.generateContentSecurityPolicy(webview, nonce);

        const currentRule = this.currentRule;
        const currentRuleIndex = this.currentRuleIndex;
        if (!currentRule || currentRuleIndex === undefined) {
            return this.fillHtmlTemplate(railroadDiagramEmptyTemplate, {
                contentSecurityPolicy,
            });
        }

        const basePath = FrontendUtils.getOutPath("", this.context, webview) + "/";
        const diagramScriptPath = FrontendUtils.getMiscPath("railroad-diagrams.js", this.context, webview);
        const diagramImports = `import { Start, Choice, ComplexDiagram, Diagram, Sequence, Stack, ` +
            `Comment, Terminal, NonTerminal, Optional, ZeroOrMore, OneOrMore, Options } from "${diagramScriptPath}";\n`;
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const stripPattern = new RegExp(workspace.getConfiguration("antlr4.rrd").get<string>("stripNamePart") ?? "");
        const wrapAfter = workspace.getConfiguration("antlr4.rrd").get<number>("wrapAfter") ?? 0;

        const templateValues: Record<string, string> = {
            contentSecurityPolicy,
            styles: this.getStyles(webview),
            basePath,
            nonce,
            diagramImports,
            exportScriptPath,
        };

        if (options.fullList) {
            let diagramEntries = "";
            const symbols = this.backend.listTopLevelSymbols(fileName, false);
            for (const symbol of symbols) {
                if (symbol.kind === SymbolKind.LexerRule
                    || symbol.kind === SymbolKind.ParserRule
                    || symbol.kind === SymbolKind.FragmentLexerToken) {
                    const [code, wrapped] = this.backend.getRRDScript(fileName, symbol.name, stripPattern, wrapAfter);
                    const name = this.serializeForScript(symbol.name);

                    diagramEntries += `Options.INTERNAL_ALIGNMENT = ${wrapped ? "'left'" : "'center'"};
                        {
                            const name = ${name};
                            const heading = document.createElement("h3");
                            heading.textContent = name;
                            heading.id = name;
                            parent.appendChild(heading);
                            const svg = ${code}.addTo(parent);
                            svg.setAttribute("id", name);
                            svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                            svg.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
                        }
                        `;
                }
            }

            return this.fillHtmlTemplate(railroadDiagramFullListTemplate, {
                ...templateValues,
                baseName: this.escapeHtml(baseName),
                diagramEntries,
            });
        }

        const [code, wrapped] = this.backend.getRRDScript(fileName, currentRule, stripPattern, wrapAfter);

        return this.fillHtmlTemplate(railroadDiagramTemplate, {
            ...templateValues,
            ruleName: this.escapeHtml(currentRule),
            ruleIndex: String(currentRuleIndex),
            alignment: wrapped ? "'left'" : "'center'",
            diagramCode: code,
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
        // Keep track of the currently selected rule in the given editor and trigger a visual update
        // if the ATN graph is currently visible.
        const caret = editor.selection.active;
        const [rule, index] = this.backend.ruleFromPosition(editor.document.fileName, caret.character, caret.line + 1);

        if (!rule || index === undefined) {
            super.update(editor);

            return;
        }

        if (this.currentRule !== rule || this.currentRuleIndex !== index || forced) {
            this.currentRule = rule;
            this.currentRuleIndex = index;

            super.update(editor);
        }
    }
}
