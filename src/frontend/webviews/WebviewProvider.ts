/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { randomBytes } from "node:crypto";
import { basename, dirname, extname, join } from "path";

import { ExtensionContext, TextEditor, Uri, ViewColumn, Webview, WebviewPanel, window, workspace } from "vscode";

import type { IAntlrLanguageService } from "../../language-service/api/index.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { applyHtmlTemplate } from "./HtmlTemplate.js";
import type { IWebviewRestoreState } from "./WebviewRestoreState.js";
import { WebviewRestoreState } from "./WebviewRestoreState.js";

export interface IWebviewShowOptions {
    fullList?: boolean;

    title: string;
}

export type IWebviewMessage = Record<string, unknown>;

/**
 * The base class for all text document content providers, holding a number of support members needed by them.
 */
export class WebviewProvider {
    private static readonly graphTypes = new Set(["rrd", "atn", "parse-tree"]);
    private static readonly grammarIcons = new Map<string, { light: string; dark: string }>([
        [".g4", { light: "file-icons/grammar-light.svg", dark: "file-icons/grammar-dark.svg" }],
        [".g", { light: "file-icons/legacy-grammar-light.svg", dark: "file-icons/legacy-grammar-dark.svg" }],
        [".g2", { light: "file-icons/legacy-grammar-light.svg", dark: "file-icons/legacy-grammar-dark.svg" }],
        [".g3", { light: "file-icons/legacy-grammar-light.svg", dark: "file-icons/legacy-grammar-dark.svg" }],
    ]);
    private static readonly webviewSources = new Map<WebviewPanel, Uri>();
    private static activeWebviewPanel: WebviewPanel | undefined;
    private static shuttingDown = false;

    protected currentRule: string | undefined;
    protected currentRuleIndex: number | undefined;

    // Keep track of all created panels, to avoid duplicates.
    private webViewMap = new Map<string, [WebviewPanel, IWebviewShowOptions]>();

    // Panels that are closed programmatically, for example because their grammar was closed. Their remembered
    // state must survive so that the webviews are restored when the grammar is opened again.
    private readonly closingPanels = new Set<WebviewPanel>();

    public constructor(protected service: IAntlrLanguageService, protected context: ExtensionContext) { }

    /**
     * Marks the webview providers as shutting down so panel disposal during shutdown does not forget the
     * webviews that should be restored on the next start.
     */
    public static beginShutdown(): void {
        WebviewProvider.shuttingDown = true;
    }

    public static getActiveGrammarUri(): Uri | undefined {
        const activePanel = WebviewProvider.activeWebviewPanel;
        if (activePanel) {
            return WebviewProvider.webviewSources.get(activePanel);
        }

        const sources = new Map<string, Uri>();
        for (const [panel, uri] of WebviewProvider.webviewSources) {
            if (panel.visible) {
                sources.set(uri.toString(), uri);
            }
        }

        if (sources.size === 0) {
            for (const uri of WebviewProvider.webviewSources.values()) {
                sources.set(uri.toString(), uri);
            }
        }

        if (sources.size === 1) {
            return sources.values().next().value;
        }

        return undefined;
    }

    private static grammarIconPath(uri: Uri, context: ExtensionContext): { light: Uri; dark: Uri } | undefined {
        const icon = WebviewProvider.grammarIcons.get(extname(uri.fsPath).toLowerCase());
        if (!icon) {
            return undefined;
        }

        return {
            light: Uri.file(FrontendUtils.getMiscPath(icon.light, context)),
            dark: Uri.file(FrontendUtils.getMiscPath(icon.dark, context)),
        };
    }

    /**
     * Shows the webview for the given grammar document, creating it if necessary.
     *
     * @param uri The URI of the grammar document.
     * @param options The display options for the webview.
     * @param preserveFocus If true, the webview is shown without taking the keyboard focus.
     */
    public showWebview(uri: Uri, options: IWebviewShowOptions, preserveFocus = false): void {
        const uriString = uri.toString();
        const iconPath = WebviewProvider.grammarIconPath(uri, this.context);
        this.storeRestoreState(uri, options);

        if (this.webViewMap.has(uriString)) {
            const [existingPanel] = this.webViewMap.get(uriString)!;
            existingPanel.title = options.title;
            existingPanel.iconPath = iconPath;
            this.webViewMap.set(uriString, [existingPanel, options]);
            existingPanel.reveal(undefined, preserveFocus);
            void this.refreshPanel(existingPanel, uri, options);

            return;
        }

        const showOptions = preserveFocus
            ? { viewColumn: ViewColumn.Two, preserveFocus: true }
            : ViewColumn.Two;
        const panel = window.createWebviewPanel("antlr4-vscode-webview", options.title, showOptions, {
            enableScripts: true,
            retainContextWhenHidden: true,
        });
        panel.iconPath = iconPath;
        this.webViewMap.set(uriString, [panel, options]);
        WebviewProvider.webviewSources.set(panel, uri);
        if (panel.active) {
            WebviewProvider.activeWebviewPanel = panel;
        }

        const stateListener = panel.onDidChangeViewState((event) => {
            if (event.webviewPanel.active) {
                WebviewProvider.activeWebviewPanel = event.webviewPanel;
            } else if (WebviewProvider.activeWebviewPanel === event.webviewPanel) {
                WebviewProvider.activeWebviewPanel = undefined;
            }
        });

        panel.onDidDispose(() => {
            stateListener.dispose();
            if (this.webViewMap.get(uriString)?.[0] === panel) {
                this.webViewMap.delete(uriString);
            }

            WebviewProvider.webviewSources.delete(panel);
            if (WebviewProvider.activeWebviewPanel === panel) {
                WebviewProvider.activeWebviewPanel = undefined;
            }

            if (this.closingPanels.delete(panel)) {
                return;
            }

            this.removeRestoreState(uri);
        });

        void this.loadPanel(panel, uri, options);
        if (!preserveFocus) {
            panel.reveal(undefined, false);
        }

        const messageListener = panel.webview.onDidReceiveMessage((message: IWebviewMessage) => {
            if (this.handleMessage(message, uri)) {
                return;
            }

            switch (message.command) {
                case "saveSVG": { // Save a single file, with confirmation.
                    if (typeof message.svg === "string" && typeof message.name === "string") {
                        const css: string[] = [];
                        css.push(FrontendUtils.getMiscPath("light.css", this.context));

                        const customStyles = workspace.getConfiguration("antlr4")
                            .customCSS as string | string[] | undefined;
                        if (customStyles && Array.isArray(customStyles)) {
                            for (const style of customStyles) {
                                css.push(style);
                            }
                        } else if (customStyles) {
                            css.push(customStyles);
                        }

                        let svg = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n';
                        svg += '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" ' +
                            '"http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' + message.svg;

                        let cssText = `<defs><style type="text/css"><![CDATA[\n`;
                        for (const stylesheet of css) {
                            const styles = FrontendUtils.readFile(stylesheet);
                            cssText += styles + "\n";
                        }
                        cssText += ` ]]>\n</style></defs></svg>`;

                        svg = svg.replace("</svg>", cssText);

                        if (typeof message.type === "string" && WebviewProvider.graphTypes.has(message.type)) {
                            const type = message.type;
                            const safeName = basename(message.name);
                            if (safeName.length > 0 && safeName !== "." && safeName !== "..") {
                                const section = "antlr4." + type;
                                const saveDir = this.getExportDirectory(type, section);
                                const target = join(saveDir, safeName + "." + type);
                                void FrontendUtils.exportDataWithConfirmation(target,
                                    { "Scalable Vector Graphic": ["svg"] }, svg, []).then((uri) => {
                                    if (uri) {
                                        this.rememberExportDirectory(type, dirname(uri.fsPath));
                                    }
                                });
                            }
                        }
                    }

                    break;
                }

                case "saveSVGList": { // Save a list of SVG files.
                    if (typeof message.type === "string" && WebviewProvider.graphTypes.has(message.type)) {
                        const type = message.type;
                        const section = "antlr4." + type;
                        const saveDir = this.getExportDirectory(type, section);
                        void window.showOpenDialog({
                            defaultUri: Uri.file(saveDir),
                            canSelectFolders: true,
                            canSelectFiles: false,
                            canSelectMany: false,
                        }).then((uri) => {
                            if (uri?.length === 1) {
                                this.rememberExportDirectory(type, uri[0].fsPath);

                                const css: string[] = [];
                                css.push(FrontendUtils.getMiscPath("light.css", this.context));

                                const customStyles = workspace.getConfiguration("antlr4")
                                    .customCSS as string | string[] | undefined;
                                if (customStyles && Array.isArray(customStyles)) {
                                    for (const style of customStyles) {
                                        css.push(style);
                                    }
                                } else if (customStyles) {
                                    css.push(customStyles);
                                }

                                let svg = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n';
                                svg += '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" ' +
                                    '"http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n';

                                let cssText = `<defs><style type="text/css"><![CDATA[\n`;
                                for (const stylesheet of css) {
                                    const styles = FrontendUtils.readFile(stylesheet);
                                    cssText += styles + "\n";
                                }
                                cssText += ` ]]>\n</style></defs></svg>`;

                                const promises: Array<Promise<void>> = [];
                                const data = message.data;
                                if (data && typeof data === "object") {
                                    for (const [key, value] of Object.entries(data)) {
                                        if (typeof value !== "string") {
                                            continue;
                                        }

                                        const safeName = basename(key);
                                        if (safeName.length === 0 || safeName === "." || safeName === "..") {
                                            continue;
                                        }

                                        const target = join(uri[0].fsPath, safeName + ".svg");
                                        const content = svg + value.replace("</svg>", cssText);
                                        promises.push(FrontendUtils.exportData(target, content));
                                    }
                                }

                                Promise.all(promises).then(() => {
                                    void window.showInformationMessage("Diagrams successfully written.");
                                }).catch((reason: unknown) => {
                                    void window.showErrorMessage("Could not write SVG files: " + String(reason));
                                });
                            }
                        });
                    }

                    break;
                }

                case "saveHTML": {
                    if (typeof message.type === "string" && WebviewProvider.graphTypes.has(message.type)
                        && typeof message.name === "string" && typeof message.html === "string") {
                        const type = message.type;
                        const safeName = basename(message.name);
                        if (safeName.length === 0 || safeName === "." || safeName === "..") {
                            break;
                        }

                        const css: string[] = [];
                        css.push(FrontendUtils.getMiscPath("common.css", this.context));
                        css.push(FrontendUtils.getMiscPath("light.css", this.context));
                        css.push(FrontendUtils.getMiscPath("dark.css", this.context));
                        const customStyles = workspace.getConfiguration("antlr4").customCSS as string | string[];
                        if (customStyles && Array.isArray(customStyles)) {
                            for (const style of customStyles) {
                                css.push(style);
                            }
                        }

                        const section = "antlr4." + type;
                        const saveDir = this.getExportDirectory(type, section);
                        const target = join(saveDir, safeName + "." + type);
                        void FrontendUtils.exportDataWithConfirmation(target, { HTML: ["html"] }, message.html, css)
                            .then((uri) => {
                                if (uri) {
                                    this.rememberExportDirectory(type, dirname(uri.fsPath));
                                }
                            });
                    }

                    break;
                }

                default: {
                    break;
                }
            }
        });
        this.context.subscriptions.push(messageListener);
    }

    /**
     * Closes the webview for the given grammar document without forgetting its remembered state.
     *
     * @param uri The URI of the grammar document.
     */
    public closeWebview(uri: Uri): void {
        const uriString = uri.toString();
        const entry = this.webViewMap.get(uriString);
        if (!entry) {
            return;
        }

        const [panel] = entry;
        this.closingPanels.add(panel);
        this.webViewMap.delete(uriString);
        WebviewProvider.webviewSources.delete(panel);
        if (WebviewProvider.activeWebviewPanel === panel) {
            WebviewProvider.activeWebviewPanel = undefined;
        }

        panel.dispose();
    }

    /**
     * Restores a remembered webview for the given grammar document, if one was open before.
     *
     * @param uri The URI of the grammar document.
     */
    public restoreWebview(uri: Uri): void {
        const kind = this.webviewKind;
        if (!kind || this.webViewMap.has(uri.toString())) {
            return;
        }

        const stored = WebviewRestoreState.parse(
            this.context.workspaceState.get<unknown>(WebviewRestoreState.keyFor(kind, uri.fsPath)),
        );
        if (!stored) {
            return;
        }

        this.currentRule = stored.ruleName;
        this.currentRuleIndex = stored.ruleIndex;
        this.showWebview(uri, { title: stored.title, fullList: stored.fullList }, true);
    }

    public update(editor: TextEditor): void {
        const entry = this.webViewMap.get(editor.document.uri.toString());
        if (entry) {
            const [panel, options] = entry;
            this.storeRestoreState(editor.document.uri, options);
            void this.refreshPanel(panel, editor.document.uri, options);
        }
    }

    public revealWebview(uri: Uri): boolean {
        const entry = this.webViewMap.get(uri.toString());
        if (!entry) {
            return false;
        }

        entry[0].reveal(undefined, false);

        return true;
    }

    /**
     * The identifier used to persist this webview for a grammar. Providers that return undefined do not
     * participate in automatic restoration.
     *
     * @returns The webview kind, or undefined when the provider does not participate in restoration.
     */
    protected get webviewKind(): string | undefined {
        return undefined;
    }

    protected generateContent(_webview: Webview, _source: Uri,
        _options: IWebviewShowOptions): string | Promise<string> {
        return "";
    }

    /**
     * Constructs the required CSP entry for webviews, which allows them to load local files.
     *
     * @param webview The view for which to return the CSP tag.
     * @param nonce A nonce for scripts.
     *
     * @returns The CSP string.
     */
    protected generateContentSecurityPolicy(webview: Webview, nonce: string): string {
        return `<meta http-equiv="Content-Security-Policy" content="default-src 'none';
            script-src 'nonce-${nonce}';
            script-src-attr 'unsafe-inline';
            font-src ${webview.cspSource};
            style-src ${webview.cspSource} 'self' 'unsafe-inline';
            img-src ${webview.cspSource} 'self' "/>
        `;
    }

    protected updateContent(_uri: Uri): boolean | Promise<boolean> {
        return false;
    }

    /**
     * @param uri The URI of the grammar document.
     *
     * @returns Whether a webview is currently open for the given grammar document.
     */
    protected hasWebview(uri: Uri): boolean {
        return this.webViewMap.has(uri.toString());
    }

    protected sendMessage(uri: Uri, args: IWebviewMessage): boolean {
        if (this.webViewMap.has(uri.toString())) {
            const [panel] = this.webViewMap.get(uri.toString())!;
            void panel.webview.postMessage(args);

            return true;
        }

        return false;
    }

    // Can be overridden by descendants to handle specific messages.
    // Must return true when default handling shouldn't take place.
    protected handleMessage(_message: IWebviewMessage, _uri: Uri): boolean {
        return false;
    }

    protected getStyles(webView: Webview): string {
        const baseStyles = [
            FrontendUtils.getMiscPath("common.css", this.context, webView),
            FrontendUtils.getMiscPath("light.css", this.context, webView),
            FrontendUtils.getMiscPath("dark.css", this.context, webView),
        ];

        const defaults = baseStyles.map((link) => {
            return `<link rel="stylesheet" type="text/css" href="${this.escapeHtml(link)}">`;
        }).join("\n");

        const paths = workspace.getConfiguration("antlr4").customCSS as string | string[];
        if (paths && Array.isArray(paths) && paths.length > 0) {
            return defaults + "\n" + paths.map((stylePath) => {
                const href = webView.asWebviewUri(Uri.parse(stylePath)).toString();

                return `<link rel="stylesheet" href="${this.escapeHtml(href)}" ` +
                    "type=\"text/css\" media=\"screen\" />";
            }).join("\n");
        }

        return defaults;
    }

    protected getWebviewOptions(uri: Uri): IWebviewShowOptions | undefined {
        return this.webViewMap.get(uri.toString())?.[1];
    }

    protected getScripts(nonce: string, scripts: string[]): string {
        return scripts.map((source) => {
            return `<script type="module" src="${this.escapeHtml(source)}" nonce="${nonce}"></script>`;
        }).join("\n");
    }

    protected escapeHtml(value: string): string {
        return value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll("\"", "&quot;")
            .replaceAll("'", "&#39;");
    }

    protected serializeForScript(value: unknown): string {
        if (value === undefined) {
            return "null";
        }

        const serialized = JSON.stringify(value);

        return serialized
            .replace(/</g, "\\u003c")
            .replace(/\u2028/g, "\\u2028")
            .replace(/\u2029/g, "\\u2029");
    }

    protected fillHtmlTemplate(template: string, values: Record<string, string>): string {
        return applyHtmlTemplate(template, values);
    }

    protected generateNonce(): string {
        return randomBytes(16).toString("hex");
    }

    private getExportDirectory(type: string, section: string): string {
        const lastDirectory = this.context.workspaceState.get<string>(`antlr4.export.lastDir.${type}`);
        if (lastDirectory && lastDirectory.length > 0) {
            return lastDirectory;
        }

        return workspace.getConfiguration(section).get<string>("saveDir") ?? "";
    }

    private rememberExportDirectory(type: string, directory: string): void {
        void this.context.workspaceState.update(`antlr4.export.lastDir.${type}`, directory);
    }

    private storeRestoreState(uri: Uri, options: IWebviewShowOptions): void {
        const kind = this.webviewKind;
        if (!kind) {
            return;
        }

        const state: IWebviewRestoreState = {
            title: options.title,
            fullList: options.fullList,
            ruleName: this.currentRule,
            ruleIndex: this.currentRuleIndex,
        };
        void this.context.workspaceState.update(WebviewRestoreState.keyFor(kind, uri.fsPath), state);
    }

    private removeRestoreState(uri: Uri): void {
        const kind = this.webviewKind;
        if (!kind || WebviewProvider.shuttingDown) {
            return;
        }

        void this.context.workspaceState.update(WebviewRestoreState.keyFor(kind, uri.fsPath), undefined);
    }

    private isCurrentPanel(uri: Uri, panel: WebviewPanel): boolean {
        return this.webViewMap.get(uri.toString())?.[0] === panel;
    }

    private async refreshPanel(panel: WebviewPanel, uri: Uri, options: IWebviewShowOptions): Promise<void> {
        const updated = await this.updateContent(uri);
        if (!this.isCurrentPanel(uri, panel)) {
            return;
        }

        if (!updated) {
            const html = await this.generateContent(panel.webview, uri, options);
            if (this.isCurrentPanel(uri, panel)) {
                panel.webview.html = html;
            }
        }
    }

    private async loadPanel(panel: WebviewPanel, uri: Uri, options: IWebviewShowOptions): Promise<void> {
        const html = await this.generateContent(panel.webview, uri, options);
        if (this.isCurrentPanel(uri, panel)) {
            panel.webview.html = html;
        }
    }
}
