/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    Disposable, Event, EventEmitter, ProviderResult, ThemeColor, ThemeIcon, TreeDataProvider, TreeItem,
    TreeItemCollapsibleState, TreeView,
} from "vscode";

import type { IGrammarConversionReportEntry } from "../language-service/api/types.js";
import type { IGrammarConversionSnapshot } from "../types.js";

/** Shows the report of the last legacy grammar conversion in the sidebar. */
export class GrammarConversionReportProvider implements TreeDataProvider<TreeItem>, Disposable {
    private readonly changeEvent = new EventEmitter<void>();
    private snapshot: IGrammarConversionSnapshot | undefined;
    private view: TreeView<TreeItem> | undefined;

    public get onDidChangeTreeData(): Event<void> {
        return this.changeEvent.event;
    }

    /**
     * The conversion result currently shown in the report view.
     *
     * @returns The conversion snapshot, if available.
     */
    public get current(): IGrammarConversionSnapshot | undefined {
        return this.snapshot;
    }

    /**
     * Associates the tree view so its description can show conversion statistics.
     *
     * @param view The tree view displaying the report.
     */
    public attachTreeView(view: TreeView<TreeItem>): void {
        this.view = view;
        this.updateView();
    }

    /**
     * Replaces the displayed conversion report.
     *
     * @param snapshot The new conversion snapshot, or undefined to clear the report.
     */
    public setSnapshot(snapshot: IGrammarConversionSnapshot | undefined): void {
        this.snapshot = snapshot;
        this.updateView();
        this.changeEvent.fire();
    }

    public dispose(): void {
        this.changeEvent.dispose();
    }

    public getTreeItem(element: TreeItem): TreeItem {
        return element;
    }

    public getChildren(element?: TreeItem): ProviderResult<TreeItem[]> {
        if (element || !this.snapshot) {
            return [];
        }

        if (this.snapshot.report.length === 0) {
            const item = new TreeItem("No conversion issues reported.", TreeItemCollapsibleState.None);
            item.iconPath = new ThemeIcon("info", new ThemeColor("editorInfo.foreground"));

            return [item];
        }

        const sourceUri = this.snapshot.sourceUri;

        return this.snapshot.report.map((entry) => {
            return this.createReportItem(entry, sourceUri);
        });
    }

    private createReportItem(entry: IGrammarConversionReportEntry, sourceUri: string): TreeItem {
        const item = new TreeItem(entry.title, TreeItemCollapsibleState.None);
        item.description = `Ln ${entry.line}`;
        item.tooltip = `${entry.title}\n\n${entry.detail}\n\nSource line ${entry.line}`;
        item.iconPath = entry.severity === "warning"
            ? new ThemeIcon("warning", new ThemeColor("editorWarning.foreground"))
            : new ThemeIcon("info", new ThemeColor("editorInfo.foreground"));
        item.contextValue = "conversionReportEntry";
        item.command = {
            title: "Reveal Report Entry in Source",
            command: "antlr.conversion.revealReportEntry",
            arguments: [sourceUri, entry.line],
        };

        return item;
    }

    private updateView(): void {
        if (!this.view) {
            return;
        }

        if (!this.snapshot) {
            this.view.description = undefined;

            return;
        }

        const warnings = this.snapshot.report.filter((entry) => {
            return entry.severity === "warning";
        }).length;
        const infos = this.snapshot.report.filter((entry) => {
            return entry.severity === "info";
        }).length;
        this.view.description = `${this.snapshot.sourceLabel} · ${warnings} warning${warnings === 1 ? "" : "s"} · `
            + `${infos} info`;
    }
}
