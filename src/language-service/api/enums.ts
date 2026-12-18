/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

export enum GrammarType {
    Unknown,
    Parser,
    Lexer,
    Combined,
}

export enum SymbolKind {
    Unknown,

    Terminal,
    Keyword,
    TokenVocab,
    Import,
    BuiltInLexerToken,
    VirtualLexerToken,
    FragmentLexerToken,
    LexerRule,
    BuiltInMode,
    LexerMode,
    BuiltInChannel,
    TokenChannel,
    ParserRule,
    Operator,
    Option,
    TokenReference,
    RuleReference,
    LexerCommand,

    // Native code.
    GlobalNamedAction,
    LocalNamedAction,
    ExceptionAction,
    FinallyAction,
    ParserAction,
    LexerAction,
    ParserPredicate,
    LexerPredicate,
    Arguments,
}

export enum CodeActionType {
    GlobalNamed,
    LocalNamed,
    ParserAction,
    LexerAction,
    ParserPredicate,
    LexerPredicate,
}
