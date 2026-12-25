/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { TreeItem } from "vscode";

import type { IPrecedenceAssistantState } from "./webview-scripts/types.js";
import type { IGrammarConversionReportEntry } from "./language-service/api/types.js";
import { GrammarType, SymbolKind } from "./language-service/api/enums.js";

export { CodeActionType, GrammarType, SymbolKind } from "./language-service/api/enums.js";
export type {
    IFormattingOptions, IGenerationOptions, IRuleMappings, ISentenceGenerationOptions, PredicateFunction,
} from "./language-service/api/types.js";

/** The result of the last legacy grammar conversion shown in the conversion report view. */
export interface IGrammarConversionSnapshot {
    sourceUri: string;
    sourceLabel: string;
    grammarName: string;
    fileName: string;
    outputDirectoryPath: string;
    outputPath: string;
    text: string;
    report: IGrammarConversionReportEntry[];
}

/** Extension API exposed only while running integration tests. */
export interface IExtensionTestApi {
    /**
     * Returns the current children of a sidebar tree view.
     *
     * @param viewId The contributed view id.
     * @param parentLabel The optional label of a root item whose children are requested.
     *
     * @returns The tree items provided for the view.
     */
    getTreeViewItems(viewId: string, parentLabel?: string): Promise<TreeItem[]>;

    /**
     * Returns the state currently displayed by the precedence assistant.
     *
     * @returns The assistant state.
     */
    getPrecedenceAssistantState(): IPrecedenceAssistantState;

    /**
     * Returns the conversion result currently displayed in the conversion report view.
     *
     * @returns The conversion state, if a conversion was performed.
     */
    getGrammarConversionState(): IGrammarConversionSnapshot | undefined;

    /**
     * Sets the persisted debug input without interacting with the debug input view.
     *
     * @param value The test input to remember.
     */
    setDebugInput(value: string): void;

    /**
     * Returns the last generated parse tree webview HTML.
     *
     * @returns The parse tree webview HTML.
     */
    getParseTreeWebviewHtml(): string;

    /**
     * Returns the parse tree data last sent to the parse tree webview.
     *
     * @returns The parse tree root node.
     */
    getParseTreeData(): IParseTreeNode | undefined;

    /**
     * Returns the parse tree node currently selected for stack trace synchronization.
     *
     * @returns The selected parse tree node id.
     */
    getParseTreeSelection(): number | undefined;

    /**
     * Simulates selecting a parse tree node.
     *
     * @param nodeId The parse tree node id to select.
     */
    selectParseTreeNode(nodeId: number): void;

    /**
     * Opens the What's New page when it has not been shown for the current extension version yet.
     *
     * @returns True when the page was opened.
     */
    showWhatsNewIfNeeded(): Promise<boolean>;

    /**
     * Forgets the version for which the What's New page was shown.
     */
    resetWhatsNewState(): Promise<void>;
}

/** Multiple symbol kinds can be involved in a symbol lookup. */
export enum SymbolGroupKind {
    TokenRef,
    RuleRef,
    LexerMode,
    TokenChannel,
}

/**
 * A range within a text. Just like the range object in vscode the end position is not included in the range.
 * Hence when start and end position are equal the range is empty.
 */
export interface ILexicalRange {
    start: { column: number; row: number; };
    end: { column: number; row: number; };
}

/** The definition of a single symbol (range and content it is made of). */
export interface IDefinition {
    text: string;
    range: ILexicalRange;
}

export interface ISymbolInfo {
    kind: SymbolKind;
    name: string;
    source: string;
    definition?: IDefinition;

    /** Used for code completion. Provides a small description for certain symbols. */
    description?: string;
}

export enum DiagnosticType {
    Hint,
    Info,
    Warning,
    Error,
}

export interface IDiagnosticEntry {
    type: DiagnosticType;
    message: string;
    range: ILexicalRange;
}

/**
 * Contains a number of values for a lexer token. Used when constructing a token list and parse trees in the debugger.
 */
export interface ILexerToken {
    [key: string]: string | number | boolean | object;

    text: string;
    type: number;
    name: string;

    /** Literal name from the token vocabulary (empty when the token has no literal name). */
    literalName: string;

    /** True for tokens without a symbolic name, such as implicit literal tokens in parser rules. */
    implicit: boolean;
    line: number;

    /** Offset in the line. */
    offset: number;
    channel: number;
    tokenIndex: number;
    startIndex: number;
    stopIndex: number;
}

/**
 * Describes the a range in an input stream (character indexes in a char stream or token indexes in a token stream).
 * Indexes can be < 0 if there's no input representation for a tree node (e.g. when it did not match anything).
 */
export interface IIndexRange {
    startIndex: number;
    stopIndex: number;
    length: number;
}

/** The layout mode of the parse tree view. */
export enum ParseTreeLayoutMode {
    Clustered,
    Unclustered,
}

/**
 * This interface is what exported parse trees are made of, which are created by the debugger interface.
 * Each node stands either for an invoked rule, a terminal node or an error node.
 * NOTE: there's a copy of the it in webview-scripts/types.ts, so keep them in sync!
 */
export interface IParseTreeNode {
    type: "rule" | "terminal" | "error";

    /** A unique id for D3.js. */
    id: number;

    /** Only valid for the rule node type. */
    ruleIndex?: number;
    name: string;
    start?: ILexerToken;
    stop?: ILexerToken;
    range?: IIndexRange;

    /** Only valid for non-rule nodes. */
    symbol?: ILexerToken;

    /** Only valid for terminal nodes: the node displays an implicit literal token with its literal text. */
    implicit?: boolean;

    /** Only valid for error nodes: the message reported by the interpreter. */
    error?: string;

    /** Available for all node types, but empty for non-rule types. */
    children: IParseTreeNode[];
}

export interface IContextDetails {
    type: GrammarType;
    unreferencedRules: string[];
    imports: string[];
}

export interface ISelfDiagnostics {
    contextCount: number;
}
