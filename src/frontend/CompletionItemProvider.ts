/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { CancellationToken, CompletionItem, CompletionList, Position, ProviderResult, TextDocument } from "vscode";

import { AntlrFacade } from "../backend/facade.js";
import { SymbolKind } from "../types.js";
import { translateCompletionKind } from "./Symbol.js";

/** Determines the sort order in the completion list. */
const sortKeys = new Map<SymbolKind, string>([
    [SymbolKind.Operator, "00"],
    [SymbolKind.LexerCommand, "00"],
    [SymbolKind.Keyword, "01"],
    [SymbolKind.BuiltInChannel, "02"],
    [SymbolKind.TokenChannel, "02"],
    [SymbolKind.Terminal, "03"],
    [SymbolKind.BuiltInLexerToken, "03"],
    [SymbolKind.VirtualLexerToken, "03"],
    [SymbolKind.FragmentLexerToken, "03"],
    [SymbolKind.LexerRule, "03"],
    [SymbolKind.TokenReference, "03"],
    [SymbolKind.ParserRule, "04"],
    [SymbolKind.RuleReference, "04"],
    [SymbolKind.BuiltInMode, "05"],
    [SymbolKind.LexerMode, "05"],
    [SymbolKind.TokenVocab, "06"],
    [SymbolKind.Import, "07"],
    [SymbolKind.GlobalNamedAction, "08"],
    [SymbolKind.LocalNamedAction, "08"],
    [SymbolKind.ExceptionAction, "08"],
    [SymbolKind.FinallyAction, "08"],
    [SymbolKind.ParserAction, "08"],
    [SymbolKind.LexerAction, "08"],
    [SymbolKind.ParserPredicate, "09"],
    [SymbolKind.LexerPredicate, "09"],
    [SymbolKind.Option, "10"],
    [SymbolKind.Arguments, "11"],
]);

// Descriptions for each symbol kind.
const details = new Map<SymbolKind, string>([
    [SymbolKind.Keyword, "Keyword"],
    [SymbolKind.Terminal, "Terminal"],
    [SymbolKind.BuiltInLexerToken, "Built-in lexer token"],
    [SymbolKind.VirtualLexerToken, "Virtual lexer token"],
    [SymbolKind.FragmentLexerToken, "Fragment lexer token"],
    [SymbolKind.LexerRule, "Lexer token"],
    [SymbolKind.BuiltInMode, "Built-in lexer mode"],
    [SymbolKind.LexerMode, "Lexer mode"],
    [SymbolKind.BuiltInChannel, "Built-in token channel"],
    [SymbolKind.TokenChannel, "Token channel"],
    [SymbolKind.ParserRule, "Parser rule"],
    [SymbolKind.TokenReference, "Token reference"],
    [SymbolKind.RuleReference, "Rule reference"],
    [SymbolKind.LexerCommand, "Lexer command"],
    [SymbolKind.GlobalNamedAction, "Action"],
    [SymbolKind.LocalNamedAction, "Action"],
    [SymbolKind.ExceptionAction, "Action"],
    [SymbolKind.FinallyAction, "Action"],
    [SymbolKind.ParserAction, "Action"],
    [SymbolKind.LexerAction, "Action"],
    [SymbolKind.ParserPredicate, "Predicate"],
    [SymbolKind.LexerPredicate, "Predicate"],
    [SymbolKind.Operator, "Operator"],
    [SymbolKind.Option, "Grammar option"],
    [SymbolKind.Arguments, "Native arguments"],
]);

export class AntlrCompletionItemProvider {
    public constructor(private backend: AntlrFacade) { }

    public provideCompletionItems(document: TextDocument, position: Position,
        _token: CancellationToken): ProviderResult<CompletionList> {

        return new Promise((resolve, reject) => {
            this.backend.getCodeCompletionCandidates(document.fileName, position.character, position.line + 1)
                .then((candidates) => {
                    const completionList: CompletionItem[] = [];
                    candidates.forEach((info) => {
                        const item = new CompletionItem(info.name, translateCompletionKind(info.kind));
                        item.sortText = `${sortKeys.get(info.kind) ?? "99"}${info.name}`;
                        item.detail = info.description ?? details.get(info.kind);

                        completionList.push(item);
                    });

                    resolve(new CompletionList(completionList, false));
                }).catch((e: unknown) => {
                    const message = e instanceof Error ? e.message : String(e);
                    reject(new Error(message));
                });
        });
    }
}
