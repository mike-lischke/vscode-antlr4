/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";
import { Uri, Webview } from "vscode";

import { WebviewProvider } from "./WebviewProvider.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { ICallGraphEntry } from "../../webview-scripts/types.js";
import callGraphTemplate from "./templates/CallGraph.html?raw";

export class CallGraphProvider extends WebviewProvider {

    public override generateContent(webview: Webview, uri: Uri): string {
        const fileName = uri.fsPath;
        const baseName = path.basename(fileName, path.extname(fileName));

        const graph = this.backend.getReferenceGraph(fileName);
        const data: ICallGraphEntry[] = [];
        for (const entry of graph) {
            data.push({
                name: entry[0],
                kind: entry[1].kind,
                rules: Array.from(entry[1].rules),
                tokens: Array.from(entry[1].tokens),
            });
        }

        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/CallGraphRenderer.mjs", this.context,
            webview);
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const graphLibPath = FrontendUtils.getNodeModulesPath(webview, "d3/dist/d3.js", this.context);
        const nonce = this.generateNonce();

        return this.fillHtmlTemplate(callGraphTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            nonce,
            graphLibPath,
            baseName: this.escapeHtml(baseName),
            rendererScriptPath,
            exportScriptPath,
            data: this.serializeForScript(data),
        });
    }
}
