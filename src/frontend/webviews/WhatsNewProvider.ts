/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { randomBytes } from "node:crypto";

import { env, Uri, ViewColumn, window } from "vscode";
import type { ExtensionContext, Webview, WebviewPanel } from "vscode";

import { FrontendUtils } from "../FrontendUtils.js";
import { applyHtmlTemplate } from "./HtmlTemplate.js";
import whatsNewTemplate from "./templates/WhatsNew.html?raw";

interface IWhatsNewMessage {
    command?: unknown;
    url?: unknown;
}

/**
 * Shows the What's New page once per extension version and provides the command to reopen it.
 */
export class WhatsNewProvider {
    private static readonly storageKey = "antlr4.whatsNew.lastShownVersion";
    private static readonly panelTitle = "What's New";

    private panel: WebviewPanel | undefined;

    public constructor(private readonly context: ExtensionContext) { }

    /**
     * @returns The version of the installed extension.
     */
    public get currentVersion(): string {
        const packageJSON: unknown = this.context.extension.packageJSON;
        if (typeof packageJSON === "object" && packageJSON !== null && "version" in packageJSON
            && typeof packageJSON.version === "string") {
            return packageJSON.version;
        }

        return "0.0.0";
    }

    /**
     * @returns The extension version for which the What's New page was last shown.
     */
    public get lastShownVersion(): string | undefined {
        return this.context.globalState.get<string>(WhatsNewProvider.storageKey);
    }

    /**
     * Opens the What's New page when it has not been shown for the current extension version yet.
     *
     * @returns True when the page was opened, false when it was already shown for this version.
     */
    public async showIfNeeded(): Promise<boolean> {
        const version = this.currentVersion;
        if (this.lastShownVersion === version) {
            return false;
        }

        this.show();
        await this.context.globalState.update(WhatsNewProvider.storageKey, version);

        return true;
    }

    /**
     * Opens the What's New page for the current extension version.
     */
    public show(): void {
        if (this.panel) {
            this.panel.title = WhatsNewProvider.panelTitle;
            this.panel.reveal(undefined, false);

            return;
        }

        const panel = window.createWebviewPanel("antlr4.whatsNew", WhatsNewProvider.panelTitle, ViewColumn.Active, {
            enableScripts: true,
        });
        this.panel = panel;
        panel.iconPath = Uri.file(FrontendUtils.getMiscPath("antlr-ng-logo.png", this.context));
        panel.webview.html = this.generateHtml(panel.webview);

        panel.webview.onDidReceiveMessage((message: unknown) => {
            this.handleMessage(panel, message);
        });

        panel.onDidDispose(() => {
            if (this.panel === panel) {
                this.panel = undefined;
            }
        });
    }

    /**
     * Forgets the version for which the page was last shown. Used by integration tests to verify the
     * once-per-version behavior.
     *
     * @returns A promise that resolves when the remembered version was cleared.
     */
    public async resetLastShownVersion(): Promise<void> {
        await this.context.globalState.update(WhatsNewProvider.storageKey, undefined);
    }

    private handleMessage(panel: WebviewPanel, message: unknown): void {
        if (!message || typeof message !== "object") {
            return;
        }

        const { command, url } = message as IWhatsNewMessage;
        switch (command) {
            case "openLink": {
                if (typeof url === "string" && (url.startsWith("https://github.com/mike-lischke/vscode-antlr4/")
                    || url.startsWith("https://antlr-ng.org"))) {
                    void env.openExternal(Uri.parse(url));
                }

                break;
            }

            case "close": {
                panel.dispose();

                break;
            }

            default: {
                break;
            }
        }
    }

    private generateHtml(webview: Webview): string {
        const nonce = randomBytes(16).toString("hex");
        const contentSecurityPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
            `script-src 'nonce-${nonce}'; style-src ${webview.cspSource} 'unsafe-inline'; ` +
            `img-src ${webview.cspSource}; font-src ${webview.cspSource};" />`;
        const imageUri = (fileName: string): string => {
            return this.escapeHtml(
                webview.asWebviewUri(Uri.joinPath(this.context.extensionUri, "images", fileName)).toString(),
            );
        };

        return applyHtmlTemplate(whatsNewTemplate, {
            contentSecurityPolicy,
            nonce,
            version: this.escapeHtml(this.currentVersion),
            logo: this.escapeHtml(webview.asWebviewUri(Uri.joinPath(this.context.extensionUri,
                "misc", "antlr-ng-logo.png")).toString()),
            parserGenerationImage: imageUri("parser-generation.png"),
            debuggingImage: imageUri("debugging.png"),
            railroadImage: imageUri("railroad-diagrams.png"),
            improvementsImage: imageUri("sidebar-improvements.png"),
            conversionImage: imageUri("legacy-conversion.png"),
            sentenceImage: imageUri("sentence-generation.png"),
        });
    }

    private escapeHtml(value: string): string {
        return value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll("\"", "&quot;")
            .replaceAll("'", "&#39;");
    }
}
