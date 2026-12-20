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

/** Code action kinds, matching the LSP code action kind hierarchy. */
export enum CodeActionKind {
    Refactor = "refactor",
    RefactorExtract = "refactor.extract",
    RefactorInline = "refactor.inline",
    RefactorRewrite = "refactor.rewrite",
}

/** Command identifiers used by code actions that need client-side interaction. */
export enum RefactoringCommand {
    ExtractRule = "antlr.refactor.extractRule",
    ExtractRulesToGrammar = "antlr.refactor.extractRulesToGrammar",
    ShowImprovements = "antlr.refactor.showImprovements",
    ResetImprovements = "antlr.refactor.resetImprovements",
    ShowPrecedenceAssistant = "antlr.refactor.showPrecedenceAssistant",
    SplitGrammar = "antlr.refactor.splitGrammar",
    CombineGrammar = "antlr.refactor.combineGrammar",
    InlineImports = "antlr.refactor.inlineImports",
}
