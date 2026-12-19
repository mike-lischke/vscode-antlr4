/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs-extra";
import * as path from "path";

import { TextEditor, Uri, Webview, window, workspace } from "vscode";

import {
    IATNGraphData, IATNGraphLayoutNode, IATNGraphRendererData, IATNStateSaveMessage,
} from "../../webview-scripts/types.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { buildATNGraph } from "../ATNGraphBuilder.js";
import { IWebviewMessage, WebviewProvider } from "./WebviewProvider.js";
import atnGraphTemplate from "./templates/ATNGraph.html?raw";

interface IATNStatePosition {
    fx?: number;
    fy?: number;
}

// ATN graph state info for a single rule.
interface IATNStateEntry {
    scale: number;
    translation: { x: number | undefined; y: number | undefined; };
    statePositions: Record<number, IATNStatePosition>;
    edgeLanes?: Record<string, number>;
}

type IATNStateMap = Record<string, IATNStateEntry | undefined>;

type IATNFileStateMap = Record<string, IATNStateMap | undefined>;

export class ATNGraphProvider extends WebviewProvider {

    // All ATN state entries per file, per rule. Initially filled from the extension code.
    public static cachedATNTransformations: IATNFileStateMap = {};

    public static addStatesForGrammar(root: string, grammar: string): void {
        const hash = FrontendUtils.hashForPath(grammar);
        const atnCacheFile = path.join(root, "cache", hash + ".atn");
        if (fs.existsSync(atnCacheFile)) {
            const data = fs.readFileSync(atnCacheFile, { encoding: "utf-8" });
            try {
                const fileEntry = JSON.parse(data) as IATNStateMap;
                ATNGraphProvider.cachedATNTransformations[hash] = fileEntry;
            } catch {
                // Ignore cache loading errors.
            }
        }
    }

    public setRule(ruleName: string | undefined, ruleIndex: number | undefined): void {
        this.currentRule = ruleName;
        this.currentRuleIndex = ruleIndex;
    }

    protected override get webviewKind(): string {
        return "atn";
    }

    public override async generateContent(webview: Webview, uri: Uri): Promise<string> {
        const ruleIndex = this.currentRuleIndex;
        const graphData = await this.prepareRenderData(uri);

        const basePath = FrontendUtils.getOutPath("", this.context, webview) + "/";
        const rendererScriptPath = FrontendUtils.getOutPath("webview-scripts/ATNGraphRenderer.mjs", this.context,
            webview);
        const exportScriptPath = FrontendUtils.getOutPath("webview-scripts/GraphExport.mjs", this.context,
            webview);
        const graphLibPath = FrontendUtils.getNodeModulesPath(webview, "d3/dist/d3.js", this.context);

        const name = graphData.ruleName ?? "";
        const nonce = this.generateNonce();

        return this.fillHtmlTemplate(atnGraphTemplate, {
            contentSecurityPolicy: this.generateContentSecurityPolicy(webview, nonce),
            styles: this.getStyles(webview),
            basePath,
            nonce,
            graphLibPath,
            grammarName: this.escapeHtml(path.basename(uri.fsPath)),
            ruleName: this.escapeHtml(name),
            ruleIndex: ruleIndex === undefined ? "" : `#${ruleIndex}`,
            rendererScriptPath,
            exportScriptPath,
            graphData: this.serializeForScript(graphData),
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

    protected override handleMessage(message: IWebviewMessage): boolean {
        if (message.command !== "saveATNState") {
            return false;
        }

        const saveMessage = message as IATNStateSaveMessage;
        if (typeof saveMessage.filePath !== "string") {
            return true;
        }

        // This is the bounce back from the script code for our call to `cacheATNLayout` triggered from
        // the `update()` function.
        const hash = FrontendUtils.hashForPath(saveMessage.filePath);
        const basePath = path.dirname(saveMessage.filePath);
        const atnCachePath = path.join(basePath, ".antlr/cache");

        let fileEntry = ATNGraphProvider.cachedATNTransformations[hash];
        fileEntry ??= {};

        const { x: translateX, y: translateY, k: scale } = saveMessage.transform;

        // Convert the given translation back to what it was before applying the scaling, as that is what we need
        // to specify when we restore the translation.
        const edgeLanes: Record<string, number> = {};
        if (saveMessage.edgeLanes) {
            for (const [linkIndex, laneY] of Object.entries(saveMessage.edgeLanes)) {
                if (typeof laneY === "number") {
                    edgeLanes[linkIndex] = laneY;
                }
            }
        }

        const ruleEntry: IATNStateEntry = {
            scale,
            translation: { x: translateX / scale, y: translateY / scale },
            statePositions: {},
            edgeLanes,
        };

        for (const node of saveMessage.nodes) {
            ruleEntry.statePositions[node.id] = {
                fx: node.fx ?? undefined,
                fy: node.fy ?? undefined,
            };
        }

        fileEntry[saveMessage.rule] = ruleEntry;
        ATNGraphProvider.cachedATNTransformations[hash] = fileEntry;

        fs.ensureDirSync(atnCachePath);
        try {
            fs.writeFileSync(path.join(atnCachePath, hash + ".atn"), JSON.stringify(fileEntry),
                { encoding: "utf-8" });
        } catch {
            void window.showErrorMessage(`Couldn't write ATN state data for: ${saveMessage.filePath} (${hash})`);
        }

        return true;
    }

    protected override async updateContent(uri: Uri): Promise<boolean> {
        const ruleIndex = this.currentRuleIndex;
        const graphData = await this.prepareRenderData(uri);

        this.sendMessage(uri, {
            command: "updateATNTreeData",
            graphData,
            ruleIndex,
        });

        return true;
    }

    private async updateForEditor(editor: TextEditor, forced: boolean): Promise<void> {
        // Keep track of the currently selected rule in the given editor and trigger a visual update
        // if the ATN graph is currently visible.
        const caret = editor.selection.active;
        const ruleAtPosition = await this.service.getRuleAtPosition(editor.document.uri.toString(),
            { line: caret.line, character: caret.character });

        if (this.currentRule !== ruleAtPosition?.name || forced) {
            this.setRule(ruleAtPosition?.name, ruleAtPosition?.index);
            super.update(editor);
        }
    }

    private async prepareRenderData(uri: Uri): Promise<IATNGraphRendererData> {
        const ruleName = this.currentRule ? this.currentRule.replace(/\$/g, "$$") : undefined;

        const configuration = workspace.getConfiguration("antlr4.atn");
        const maxLabelCount = configuration.get<number>("maxLabelCount", 3);

        const hash = FrontendUtils.hashForPath(uri.fsPath);
        const fileTransformations = ATNGraphProvider.cachedATNTransformations[hash] ?? {};

        let initialScale = 0.5;
        let initialTranslation = {};
        let edgeLanes: Record<string, number> | undefined;

        const applySavedPosition = (node: IATNGraphLayoutNode, position?: IATNStatePosition): void => {
            if (typeof position?.fx === "number" && typeof position.fy === "number") {
                node.fx = position.fx;
                node.fy = position.fy;
            }
        };

        let graphData: IATNGraphData | undefined;
        if (ruleName) {
            try {
                const snapshot = await this.service.getAnalysisSnapshot(uri.toString());
                graphData = buildATNGraph(snapshot.lexer, snapshot.parser, ruleName);

                if (graphData) {
                    const ruleTransformation = fileTransformations[ruleName];
                    if (ruleTransformation) {
                        initialScale = ruleTransformation.scale;

                        initialTranslation = ruleTransformation.translation;
                        edgeLanes = ruleTransformation.edgeLanes;

                        for (const node of graphData.nodes as IATNGraphLayoutNode[]) {
                            applySavedPosition(node, ruleTransformation.statePositions[node.id]);
                        }
                    }
                }
            } catch {
                // Ignore errors.
            }
        }

        const result = {
            filePath: uri.fsPath,
            ruleName,
            maxLabelCount,
            graphData,
            initialScale,
            initialTranslation,
            edgeLanes,
        };

        return result;
    }
}
