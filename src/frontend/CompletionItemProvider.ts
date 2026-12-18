/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { CancellationToken, CompletionItem, CompletionList, Position, TextDocument } from "vscode";

import { SymbolKind } from "../language-service/api/index.js";
import type { IAntlrLanguageService } from "../language-service/api/index.js";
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
    public constructor(private service: IAntlrLanguageService) { }

    public async provideCompletionItems(document: TextDocument, position: Position,
        _token: CancellationToken): Promise<CompletionList> {
        const candidates = await this.service.getCompletion(document.uri.toString(), position);
        const completionList: CompletionItem[] = [];
        candidates.forEach((candidate) => {
            const item = new CompletionItem(candidate.label, translateCompletionKind(candidate.kind));
            item.sortText = `${sortKeys.get(candidate.kind) ?? "99"}${candidate.label}`;
            item.detail = candidate.description ?? details.get(candidate.kind);

            completionList.push(item);
        });

        return new CompletionList(completionList, false);
    }
}
