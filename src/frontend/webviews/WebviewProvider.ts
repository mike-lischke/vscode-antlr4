/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { randomBytes } from "node:crypto";
import { basename, join } from "path";

import { ExtensionContext, TextEditor, Uri, ViewColumn, Webview, WebviewPanel, window, workspace } from "vscode";

import type { IAntlrLanguageService } from "../../language-service/api/index.js";
import { FrontendUtils } from "../FrontendUtils.js";
import { applyHtmlTemplate } from "./HtmlTemplate.js";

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
    private static readonly webviewSources = new Map<WebviewPanel, Uri>();
    private static activeWebviewPanel: WebviewPanel | undefined;

    protected currentRule: string | undefined;
    protected currentRuleIndex: number | undefined;

    // Keep track of all created panels, to avoid duplicates.
    private webViewMap = new Map<string, [WebviewPanel, IWebviewShowOptions]>();

    public constructor(protected service: IAntlrLanguageService, protected context: ExtensionContext) { }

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

    public showWebview(uri: Uri, options: IWebviewShowOptions): void {
        const uriString = uri.toString();

        if (this.webViewMap.has(uriString)) {
            const [existingPanel] = this.webViewMap.get(uriString)!;
            existingPanel.title = options.title;
            this.webViewMap.set(uriString, [existingPanel, options]);
            existingPanel.reveal(undefined, false);
            void this.refreshPanel(existingPanel, uri, options);

            return;
        }

        const panel = window.createWebviewPanel("antlr4-vscode-webview", options.title, ViewColumn.Two, {
            enableScripts: true,
            retainContextWhenHidden: true,
        });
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
            this.webViewMap.delete(uriString);
            WebviewProvider.webviewSources.delete(panel);
            if (WebviewProvider.activeWebviewPanel === panel) {
                WebviewProvider.activeWebviewPanel = undefined;
            }
        });

        void this.loadPanel(panel, uri, options);
        panel.reveal(undefined, false);

        const messageListener = panel.webview.onDidReceiveMessage((message: IWebviewMessage) => {
            if (this.handleMessage(message)) {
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
                            const safeName = basename(message.name);
                            if (safeName.length > 0 && safeName !== "." && safeName !== "..") {
                                const section = "antlr4." + message.type;
                                const saveDir = workspace.getConfiguration(section).get<string>("saveDir") ?? "";
                                const target = join(saveDir, safeName + "." + message.type);
                                FrontendUtils.exportDataWithConfirmation(target,
                                    { "Scalable Vector Graphic": ["svg"] }, svg, []);
                            }
                        }
                    }

                    break;
                }

                case "saveSVGList": { // Save a list of SVG files.
                    if (typeof message.type === "string" && WebviewProvider.graphTypes.has(message.type)) {
                        const section = "antlr4." + message.type;
                        const saveDir = workspace.getConfiguration(section).get<string>("saveDir");
                        void window.showOpenDialog({
                            defaultUri: Uri.file(saveDir ?? ""),
                            canSelectFolders: true,
                            canSelectFiles: false,
                            canSelectMany: false,
                        }).then((uri) => {
                            if (uri?.length === 1) {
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
                        const safeName = basename(message.name);
                        if (safeName.length === 0 || safeName === "." || safeName === "..") {
                            break;
                        }

                        const css: string[] = [];
                        css.push(FrontendUtils.getMiscPath("light.css", this.context));
                        css.push(FrontendUtils.getMiscPath("dark.css", this.context));
                        const customStyles = workspace.getConfiguration("antlr4").customCSS as string | string[];
                        if (customStyles && Array.isArray(customStyles)) {
                            for (const style of customStyles) {
                                css.push(style);
                            }
                        }

                        const section = "antlr4." + message.type;
                        const saveDir = workspace.getConfiguration(section).get<string>("saveDir") ?? "";
                        const target = join(saveDir, safeName + "." + message.type);
                        FrontendUtils.exportDataWithConfirmation(target, { HTML: ["html"] }, message.html, css);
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

    public update(editor: TextEditor): void {
        const uriString = editor.document.uri.toString();
        if (this.webViewMap.has(uriString)) {
            const [panel, options] = this.webViewMap.get(uriString)!;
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
    protected handleMessage(_message: IWebviewMessage): boolean {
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

    private async refreshPanel(panel: WebviewPanel, uri: Uri, options: IWebviewShowOptions): Promise<void> {
        const updated = await this.updateContent(uri);
        if (!updated) {
            panel.webview.html = await this.generateContent(panel.webview, uri, options);
        }
    }

    private async loadPanel(panel: WebviewPanel, uri: Uri, options: IWebviewShowOptions): Promise<void> {
        panel.webview.html = await this.generateContent(panel.webview, uri, options);
    }
}
