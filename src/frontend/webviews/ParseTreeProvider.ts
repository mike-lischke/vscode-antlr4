/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { basename } from "path";

import {
    commands, debug, Position, Range, TextEditorRevealType, Uri, Webview, window, workspace,
} from "vscode";

import { WebviewProvider } from "./WebviewProvider.js";
import type { IWebviewMessage, IWebviewShowOptions } from "./WebviewProvider.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { toVSCodeRange } from "../frontend-utilities.js";
import type { IDebuggerConsumer } from "../AntlrDebugAdapter.js";
import { GrammarDebugger } from "../../backend/GrammarDebugger.js";
import type { IGrammarStackFrame } from "../../backend/GrammarDebugger.js";
import { ParseTreeLayoutMode } from "../../types.js";
import type { IParseTreeNode } from "../../types.js";
import parseTreeTemplate from "./templates/ParseTree.html?raw";

export class ParseTreeProvider extends WebviewProvider implements IDebuggerConsumer {

    public debugger!: GrammarDebugger;

    private renderedHtml = "";
    private treeData?: IParseTreeNode;
    private sessionGrammarUri?: Uri;
    private selectedNodeId?: number;
    private suppressStackSync = false;
    private stackSyncSuppressionId = 0;
    private autoShowOnStop = false;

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

    /**
     * @returns The grammar URI of the current parse tree session.
     */
    public get sessionGrammar(): Uri | undefined {
        return this.sessionGrammarUri;
    }

    /**
     * @returns Whether the parse tree webview is currently open for the session grammar.
     */
    public get hasOpenParseTree(): boolean {
        return this.sessionGrammarUri !== undefined && this.hasWebview(this.sessionGrammarUri);
    }

    /**
     * @param uri The grammar URI to check.
     *
     * @returns Whether the parse tree webview is currently open for the given grammar URI.
     */
    public hasOpenParseTreeFor(uri: Uri): boolean {
        return this.hasWebview(uri);
    }

    /**
     * @returns The id of the parse tree node currently selected for synchronization, if any.
     */
    public get selectedParseTreeNodeId(): number | undefined {
        return this.selectedNodeId;
    }

    /**
     * Remembers the grammar of the current debug session for automatic updates.
     *
     * @param grammarUri The grammar URI used by the debug session.
     */
    public setSessionGrammar(grammarUri: Uri): void {
        this.sessionGrammarUri = grammarUri;
    }

    /**
     * Enables or disables automatically showing the parse tree webview when a debug session stops.
     *
     * @param enabled Whether the parse tree should be shown when debugging stops.
     */
    public setAutoShowOnStop(enabled: boolean): void {
        this.autoShowOnStop = enabled;
    }

    /** Shows the parse tree webview for the current debug session if it is enabled and not open yet. */
    public showIfHidden(): void {
        if (!this.autoShowOnStop || !this.sessionGrammarUri || this.hasWebview(this.sessionGrammarUri)) {
            return;
        }

        // Don't take focus away from the debug view, otherwise the active stack frame is lost.
        this.showWebview(this.sessionGrammarUri, {
            title: "Parse Tree: " + basename(this.sessionGrammarUri.fsPath),
        }, true);
    }

    /**
     * Shows or hides the loading overlay in the currently open parse tree webview.
     *
     * @param loading Whether a new parse tree is being prepared.
     */
    public setLoading(loading: boolean): void {
        if (this.sessionGrammarUri && this.hasWebview(this.sessionGrammarUri)) {
            this.sendMessage(this.sessionGrammarUri, {
                command: "setParseTreeLoading",
                loading,
            });
        }
    }

    /**
     * Highlights the parse tree node that corresponds to a selected debug stack frame.
     *
     * @param frameId The debug protocol frame id.
     */
    public highlightStackFrame(frameId: number): void {
        if (this.suppressStackSync) {
            return;
        }

        const frame = this.debugger.currentStackTrace.at(frameId);
        if (frame?.nodeId === undefined) {
            return;
        }

        this.selectedNodeId = frame.nodeId;
        this.sendSelectedNode();
    }

    /**
     * Selects the stack frame and grammar rule that correspond to a selected parse tree node.
     *
     * @param nodeId The id of the selected parse tree node.
     */
    public selectParseTreeNode(nodeId: number): void {
        this.selectedNodeId = nodeId;
        const rule = this.findRuleForNode(nodeId);
        if (!rule) {
            return;
        }

        const frames = this.debugger.currentStackTrace;
        const frameIndex = frames.findIndex((frame) => {
            return frame.nodeId === rule.id;
        });
        if (frameIndex >= 0) {
            void this.selectStackFrame(frameIndex);
        }

        void this.revealRuleDefinition(rule.name, frameIndex >= 0 ? frames[frameIndex] : undefined);
    }

    public refresh(uri: Uri): void {
        this.updateContent(uri);
    }

    public override generateContent(webview: Webview, uri: Uri, _options: IWebviewShowOptions): string {
        const graph = this.debugger.currentParseTree;
        const baseName = basename(uri.fsPath);
        const basePath = FrontendUtils.getOutPath("", this.context, webview) + "/";

        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/ParseTreeRenderer.mjs", this.context,
            webview);
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const graphLibPath = FrontendUtils.getNodeModulesPath(webview, "d3/dist/d3.js", this.context);
        const nonce = this.generateNonce();
        const hiddenTokenNames = this.hiddenTokenNames();

        const html = this.fillHtmlTemplate(parseTreeTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            basePath,
            nonce,
            graphLibPath,
            rendererScriptPath,
            exportScriptPath,
            baseName: this.escapeHtml(baseName),
            hiddenTokenNames: this.serializeForScript(hiddenTokenNames),
            layout: this.serializeForScript(this.layoutMode()),
            parseTreeData: this.serializeForScript(graph),
            selectedNodeId: this.serializeForScript(this.selectedNodeId),
        });
        this.renderedHtml = html;
        this.treeData = graph;

        return html;
    }

    public override updateContent(uri: Uri): boolean {
        const graph = this.debugger.currentParseTree;
        if (!graph && this.treeData) {
            this.sendMessage(uri, {
                command: "setParseTreeLoading",
                loading: true,
            });

            return true;
        }

        this.treeData = graph;
        this.sendMessage(uri, {
            command: "updateParseTreeData",
            treeData: graph,
            selectedNodeId: this.selectedNodeId,
            hiddenTokenNames: this.hiddenTokenNames(),
            layout: this.layoutMode(),
        });

        return true;
    }

    protected override handleMessage(message: IWebviewMessage, _uri: Uri): boolean {
        switch (message.command) {
            case "parseTreeReady": {
                this.sendSelectedNode();

                return true;
            }

            case "parseTreeNodeSelected": {
                if (typeof message.nodeId === "number") {
                    this.selectParseTreeNode(message.nodeId);
                }

                return true;
            }

            default: {
                return false;
            }
        }
    }

    private sendSelectedNode(): void {
        if (this.selectedNodeId !== undefined && this.sessionGrammarUri) {
            this.sendMessage(this.sessionGrammarUri, {
                command: "selectParseTreeNode",
                nodeId: this.selectedNodeId,
            });
        }
    }

    private hiddenTokenNames(): string {
        return workspace.getConfiguration("antlr4.parse-tree").get<string>("hiddenTokenNames") ?? "";
    }

    private layoutMode(): ParseTreeLayoutMode {
        const layout = workspace.getConfiguration("antlr4.parse-tree").get<string>("layout");

        return layout === "unclustered" ? ParseTreeLayoutMode.Unclustered : ParseTreeLayoutMode.Clustered;
    }

    private findRuleForNode(nodeId: number): IParseTreeNode | undefined {
        if (!this.treeData) {
            return undefined;
        }

        const path = this.findNodePath(this.treeData, nodeId);
        if (!path) {
            return undefined;
        }

        for (let i = path.length - 1; i >= 0; --i) {
            if (path[i].type === "rule") {
                return path[i];
            }
        }

        return undefined;
    }

    private findNodePath(node: IParseTreeNode, nodeId: number): IParseTreeNode[] | undefined {
        if (node.id === nodeId) {
            return [node];
        }

        for (const child of node.children) {
            const path = this.findNodePath(child, nodeId);
            if (path) {
                return [node, ...path];
            }
        }

        return undefined;
    }

    private async selectStackFrame(frameIndex: number): Promise<void> {
        const active = debug.activeStackItem;
        if (!active) {
            return;
        }

        if (active.session.type !== "antlr-debug") {
            return;
        }

        if ("frameId" in active && active.frameId === frameIndex) {
            return;
        }

        const suppressionId = ++this.stackSyncSuppressionId;
        this.suppressStackSync = true;
        try {
            await commands.executeCommand("workbench.action.debug.callStackTop");
            for (let index = 0; index < frameIndex; ++index) {
                await commands.executeCommand("workbench.action.debug.callStackDown");
            }
        } finally {
            setTimeout(() => {
                if (this.stackSyncSuppressionId === suppressionId) {
                    this.suppressStackSync = false;
                }
            }, 200);
        }
    }

    private async revealRuleDefinition(ruleName: string, frame?: IGrammarStackFrame): Promise<void> {
        if (!this.sessionGrammarUri) {
            return;
        }

        const info = await this.service.getSymbolInfo(this.sessionGrammarUri.toString(), ruleName);
        let uri: Uri | undefined;
        let range: Range | undefined;
        if (info?.definition) {
            uri = Uri.parse(info.uri);
            range = toVSCodeRange(info.definition.range);
        } else if (frame?.source && frame.next.length > 0) {
            uri = Uri.file(frame.source);
            const start = frame.next[0].start;
            const position = new Position(Math.max(0, start.row - 1), start.column);
            range = new Range(position, position);
        }

        if (!uri || !range) {
            return;
        }

        const document = await workspace.openTextDocument(uri);
        const selection = new Range(range.start, range.start);
        const editor = await window.showTextDocument(document, {
            preview: false,
            selection,
        });
        editor.revealRange(range, TextEditorRevealType.InCenterIfOutsideViewport);
    }
}
