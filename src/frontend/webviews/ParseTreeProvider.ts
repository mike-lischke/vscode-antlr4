/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { basename } from "path";

import { Uri, Webview } from "vscode";

import { WebviewProvider, IWebviewShowOptions } from "./WebviewProvider.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { IDebuggerConsumer } from "../AntlrDebugAdapter.js";
import { GrammarDebugger } from "../../backend/GrammarDebugger.js";
import type { IParseTreeNode } from "../../types.js";
import parseTreeTemplate from "./templates/ParseTree.html?raw";

export class ParseTreeProvider extends WebviewProvider implements IDebuggerConsumer {

    public debugger!: GrammarDebugger;

    private renderedHtml = "";
    private treeData?: IParseTreeNode;

    /**
     * @returns The last generated parse tree webview HTML.
     */
    public get lastWebviewHtml(): string {
        return this.renderedHtml;
    }

    /**
     * @returns The parse tree data last sent to the parse tree webview.
     */
    public get lastParseTree(): IParseTreeNode | undefined {
        return this.treeData;
    }

    public refresh(uri: Uri): void {
        this.updateContent(uri);
    }

    public override generateContent(webview: Webview, uri: Uri, _options: IWebviewShowOptions): string {
        const graph = this.debugger.currentParseTree;
        const baseName = basename(uri.fsPath);
        const ruleName = graph?.name ?? "";
        const basePath = FrontendUtils.getOutPath("", this.context, webview) + "/";

        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/ParseTreeRenderer.mjs", this.context,
            webview);
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const graphLibPath = FrontendUtils.getNodeModulesPath(webview, "d3/dist/d3.js", this.context);
        const nonce = this.generateNonce();

        const html = this.fillHtmlTemplate(parseTreeTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            basePath,
            nonce,
            graphLibPath,
            rendererScriptPath,
            exportScriptPath,
            grammarName: this.escapeHtml(baseName),
            ruleName: this.escapeHtml(ruleName),
            baseName: this.escapeHtml(baseName),
            parseTreeData: this.serializeForScript(graph),
        });
        this.renderedHtml = html;
        this.treeData = graph;

        return html;
    }

    public override updateContent(uri: Uri): boolean {
        const graph = this.debugger.currentParseTree;
        this.treeData = graph;
        this.sendMessage(uri, {
            command: "updateParseTreeData",
            treeData: graph,
        });

        return true;
    }
}
