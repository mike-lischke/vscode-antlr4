/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { basename } from "path";

import { Uri, Webview, workspace } from "vscode";

import { WebviewProvider, IWebviewShowOptions } from "./WebviewProvider.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { IDebuggerConsumer } from "../AntlrDebugAdapter.js";
import { GrammarDebugger } from "../../backend/GrammarDebugger.js";
import parseTreeTemplate from "./templates/ParseTree.html?raw";

export class ParseTreeProvider extends WebviewProvider implements IDebuggerConsumer {

    public debugger!: GrammarDebugger;

    public debuggerStopped(uri: Uri): void {
        this.updateContent(uri);
    }

    public override generateContent(webview: Webview, uri: Uri, _options: IWebviewShowOptions): string {
        const graph = this.debugger.currentParseTree;

        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/ParseTreeRenderer.mjs", this.context,
            webview);
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const graphLibPath = FrontendUtils.getNodeModulesPath(webview, "d3/dist/d3.js", this.context);

        const settings = workspace.getConfiguration("antlr4.debug");
        const horizontal = settings.get<boolean>("visualParseTreeHorizontal", true);
        const clustered = settings.get<boolean>("visualParseTreeClustered", false);
        const nonce = this.generateNonce();

        return this.fillHtmlTemplate(parseTreeTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            nonce,
            graphLibPath,
            rendererScriptPath,
            exportScriptPath,
            baseName: this.escapeHtml(basename(uri.fsPath)),
            parseTreeData: this.serializeForScript(graph),
            useCluster: clustered.toString(),
            horizontal: horizontal.toString(),
            initialTranslateX: String(horizontal ? 200 : 500),
            initialTranslateY: String(horizontal ? 400 : 50),
        });
    }

    public override updateContent(uri: Uri): boolean {
        const graph = this.debugger.currentParseTree;
        this.sendMessage(uri, {
            command: "updateParseTreeData",
            treeData: graph,
        });

        return true;
    }
}
