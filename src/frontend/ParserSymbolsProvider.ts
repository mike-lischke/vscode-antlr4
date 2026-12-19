/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { Command, TreeItemCollapsibleState } from "vscode";

import { SymbolKind } from "../language-service/api/index.js";
import { AntlrTreeDataProvider } from "./AntlrTreeDataProvider.js";
import { ParserSymbolItem } from "./ParserSymbolItem.js";

export class ParserSymbolsProvider extends AntlrTreeDataProvider<ParserSymbolItem> {

    public override async getChildren(element?: ParserSymbolItem): Promise<ParserSymbolItem[]> {
        if (element || !this.currentUri) {
            return [];
        }

        const grammarInfo = await this.service.getGrammarInfo(this.currentUri);
        const rules = grammarInfo.rules.filter((rule) => {
            return rule.kind === SymbolKind.ParserRule;
        });
        rules.sort((lhs, rhs) => {
            return (lhs.index ?? Number.MAX_SAFE_INTEGER) - (rhs.index ?? Number.MAX_SAFE_INTEGER);
        });

        const list: ParserSymbolItem[] = [];
        for (const [index, rule] of rules.entries()) {
            const info = await this.service.getSymbolInfo(this.currentUri, rule.name);
            let parameters: Command | undefined;
            const caption = `${index}: ${rule.name}`;
            if (info?.definition) {
                parameters = {
                    title: "",
                    command: "antlr.selectGrammarRange",
                    arguments: [info.definition.range],
                };
            }

            list.push(new ParserSymbolItem(caption, TreeItemCollapsibleState.None, parameters));
        }

        return list;
    }
}
