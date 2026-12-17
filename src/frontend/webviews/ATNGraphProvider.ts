/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs-extra";
import * as path from "path";

import { ATNState } from "antlr4ng";

import { TextEditor, Uri, Webview, window, workspace } from "vscode";

import {
    IATNGraphData, IATNGraphLayoutNode, IATNGraphRendererData, IATNStateSaveMessage,
} from "../../webview-scripts/types.js";
import { FrontendUtils } from "../FrontendUtils.js";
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

    public override generateContent(webview: Webview, uri: Uri): string {
        const graphData = this.prepareRenderData(uri);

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
            ruleName: this.escapeHtml(name),
            ruleIndex: String(this.currentRuleIndex),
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
        // Keep track of the currently selected rule in the given editor and trigger a visual update
        // if the ATN graph is currently visible.
        const caret = editor.selection.active;
        const [selectedRule, selectedRuleIndex] =
            this.backend.ruleFromPosition(editor.document.fileName, caret.character, caret.line + 1);

        if (this.currentRule !== selectedRule || forced) {
            this.currentRule = selectedRule;
            this.currentRuleIndex = selectedRuleIndex;
            super.update(editor);
        }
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
        const ruleEntry: IATNStateEntry = {
            scale,
            translation: { x: translateX / scale, y: translateY / scale },
            statePositions: {},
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

    protected override updateContent(uri: Uri): boolean {
        const graphData = this.prepareRenderData(uri);

        this.sendMessage(uri, {
            command: "updateATNTreeData",
            graphData,
            ruleIndex: this.currentRuleIndex,
        });

        return true;
    }

    private prepareRenderData(uri: Uri): IATNGraphRendererData {
        const ruleName = this.currentRule ? this.currentRule.replace(/\$/g, "$$") : undefined;

        const configuration = workspace.getConfiguration("antlr4.atn");
        const maxLabelCount = configuration.get<number>("maxLabelCount", 3);

        const hash = FrontendUtils.hashForPath(uri.fsPath);
        const fileTransformations = ATNGraphProvider.cachedATNTransformations[hash] ?? {};

        let initialScale = 0.5;
        let initialTranslation = {};

        const setPosition = (node: IATNGraphLayoutNode, position?: IATNStatePosition): void => {
            // If no transformation data is available, give the start and end nodes a fixed vertical
            // position and a horizontal initial position (which is not the same as a fixed position)
            // to get the graph rendered near the svg center.
            // The same positions are used when the user resets the transformation.
            const fx = position?.fx;
            const fy = position?.fy;
            switch (node.type) {
                case ATNState.RULE_START: {
                    node.fy = fy ?? 0;
                    if (fx !== undefined) {
                        node.fx = fx;
                    } else {
                        node.x = -1000;
                    }
                    break;
                }

                case ATNState.RULE_STOP: {
                    node.fy = fy ?? 0;
                    if (fx !== undefined) {
                        node.fx = fx;
                    } else {
                        node.x = 1000;
                    }
                    break;
                }

                default: {
                    node.fx = position?.fx;
                    node.fy = position?.fy;

                    break;
                }
            }
        };

        let graphData: IATNGraphData | undefined;
        if (ruleName) {
            try {
                graphData = this.backend.getATNGraph(uri.fsPath, ruleName);

                if (graphData) {
                    const ruleTransformation = fileTransformations[ruleName];
                    if (ruleTransformation) {
                        initialScale = ruleTransformation.scale;

                        initialTranslation = ruleTransformation.translation;

                        for (const node of graphData.nodes as IATNGraphLayoutNode[]) {
                            setPosition(node, ruleTransformation.statePositions[node.id]);
                        }
                    } else {
                        for (const node of graphData.nodes as IATNGraphLayoutNode[]) {
                            setPosition(node);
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
        };

        return result;
    }
}
