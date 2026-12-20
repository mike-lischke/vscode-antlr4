/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";
import { TreeItem, TreeItemCollapsibleState, Uri } from "vscode";

import type { IAntlrLanguageService, IImprovement, IRange } from "../language-service/api/index.js";
import { AntlrTreeDataProvider } from "./AntlrTreeDataProvider.js";
import { DismissedImprovements } from "./DismissedImprovements.js";

interface IRuleImprovements {
    anchor: IRange;
    count: number;
    descriptions: string[];
}

/** Lists all rules that have improvements, with a placeholder when none are found. */
export class ImprovementsProvider extends AntlrTreeDataProvider<TreeItem> {
    public constructor(service: IAntlrLanguageService, private readonly dismissed: DismissedImprovements) {
        super(service);
    }

    public override async getChildren(element?: TreeItem): Promise<TreeItem[]> {
        if (element || !this.currentUri) {
            return [];
        }

        const improvements = this.dismissed.filter(Uri.parse(this.currentUri),
            await this.service.getImprovements(this.currentUri));
        if (improvements.length === 0) {
            return [new TreeItem("No improvements found", TreeItemCollapsibleState.None)];
        }

        const byRule = new Map<string, IRuleImprovements>();
        for (const improvement of improvements) {
            const ruleName = await this.ruleNameFor(improvement);
            const existing = byRule.get(ruleName);
            if (existing) {
                existing.count++;
                existing.descriptions.push(improvement.description);
            } else {
                byRule.set(ruleName, {
                    anchor: improvement.range,
                    count: 1,
                    descriptions: [improvement.description],
                });
            }
        }

        const items: TreeItem[] = [];
        for (const [name, info] of byRule) {
            const item = new TreeItem(name, TreeItemCollapsibleState.None);
            item.description = info.count === 1 ? "1 improvement" : `${info.count} improvements`;
            item.tooltip = info.descriptions.join("\n\n");
            item.iconPath = {
                light: Uri.file(path.join(import.meta.dirname, "..", "misc", "improvement-light.svg")),
                dark: Uri.file(path.join(import.meta.dirname, "..", "misc", "improvement-dark.svg")),
            };
            item.command = {
                title: "",
                command: "antlr.revealGrammarRange",
                arguments: [info.anchor, true],
            };
            items.push(item);
        }

        return items;
    }

    private async ruleNameFor(improvement: IImprovement): Promise<string> {
        if (!this.currentUri) {
            return "Grammar";
        }

        const rule = await this.service.getRuleAtPosition(this.currentUri, improvement.range.start);
        if (rule) {
            return rule.name;
        }

        const symbol = await this.service.getEnclosingSymbol(this.currentUri, improvement.range.start, true);

        return symbol?.name ?? "Grammar";
    }
}
