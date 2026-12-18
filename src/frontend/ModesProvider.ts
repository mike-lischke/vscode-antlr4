/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TreeItem, TreeItemCollapsibleState } from "vscode";
import { AntlrTreeDataProvider } from "./AntlrTreeDataProvider.js";
import { ModeEntry } from "./ModeEntry.js";

export class ModesProvider extends AntlrTreeDataProvider<ModeEntry> {

    public override getTreeItem(element: ModeEntry): TreeItem {
        return element;
    }

    public override async getChildren(element?: ModeEntry): Promise<ModeEntry[]> {
        if (!element && this.currentUri) {
            const grammarInfo = await this.service.getGrammarInfo(this.currentUri);
            const list: ModeEntry[] = [];
            for (const mode of grammarInfo.modes) {
                list.push(new ModeEntry(mode, TreeItemCollapsibleState.None, {
                    title: "<unused>",
                    command: "",
                    arguments: [],
                }));
            }

            return list;
        }

        return [];
    }

}
