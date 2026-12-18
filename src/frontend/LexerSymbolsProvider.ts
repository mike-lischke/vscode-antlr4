/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TreeItemCollapsibleState, Command } from "vscode";

import type { IVocabularyInfo } from "../language-service/api/index.js";
import { AntlrTreeDataProvider } from "./AntlrTreeDataProvider.js";
import { LexerSymbolItem } from "./LexerSymbolItem.js";

export class LexerSymbolsProvider extends AntlrTreeDataProvider<LexerSymbolItem> {

    public override async getChildren(element?: LexerSymbolItem): Promise<LexerSymbolItem[]> {
        if (element || !this.currentUri) {
            return [];
        }

        const grammarInfo = await this.service.getGrammarInfo(this.currentUri);
        const vocabulary = grammarInfo.vocabulary;
        if (!vocabulary) {
            return [];
        }

        const items: LexerSymbolItem[] = [];
        items.push(new LexerSymbolItem("-1: EOF", TreeItemCollapsibleState.None, {
            title: "<unused>",
            command: "",
            arguments: [],
        }));
        for (let i = 0; i <= vocabulary.maxTokenType; ++i) {
            items.push(await this.generateTreeItem(i, vocabulary, this.currentUri));
        }

        return items;
    }

    private async generateTreeItem(index: number, vocabulary: IVocabularyInfo,
        uri: string): Promise<LexerSymbolItem> {
        const literal = vocabulary.literalNames[index];
        const symbolic = vocabulary.symbolicNames[index];
        let caption = `${index}: `;
        if (!literal && !symbolic) {
            caption += "<unused>";
        } else {
            if (symbolic) {
                caption += symbolic;
            } else {
                caption += "<implicit token>";
            }

            if (literal) {
                caption += " (" + literal + ")";
            }
        }

        const alternative = literal ?? "";
        const info = await this.service.getSymbolInfo(uri, symbolic ?? alternative.slice(1, -1));

        const parameters: Command = { title: "", command: "" };
        if (info?.definition) {
            parameters.title = "";
            parameters.command = "antlr.selectGrammarRange";
            parameters.arguments = [info.definition.range];
        }

        return new LexerSymbolItem(caption, TreeItemCollapsibleState.None, parameters);
    }
}
