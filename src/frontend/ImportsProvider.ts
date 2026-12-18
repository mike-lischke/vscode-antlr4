/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";

import { TreeItemCollapsibleState, Uri } from "vscode";

import { AntlrTreeDataProvider } from "./AntlrTreeDataProvider.js";
import { ImportTreeItem } from "./ImportTreeItem.js";

export class ImportsProvider extends AntlrTreeDataProvider<ImportTreeItem> {

    public override async getChildren(element?: ImportTreeItem): Promise<ImportTreeItem[]> {
        if (!element && this.currentUri) {
            const dependencies = await this.service.getDependencies(this.currentUri);
            const imports: ImportTreeItem[] = [];
            for (const dependency of dependencies) {
                imports.push(new ImportTreeItem(path.basename(Uri.parse(dependency).fsPath),
                    TreeItemCollapsibleState.None, {
                        title: "<unused>",
                        command: "antlr.openGrammar",
                        arguments: [dependency],
                    }));
            }

            return imports;
        }

        return [];
    }
}
