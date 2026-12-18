/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IRRDDiagramNode } from "./rrd-types.js";
import type { GrammarType, SymbolKind } from "./enums.js";

export type * from "./rrd-types.js";
export { CodeActionType, GrammarType, SymbolKind } from "./enums.js";

export interface IGenerationOptions {
    baseDir?: string;
    libDir?: string;
    outputDir?: string;
    package?: string;
    language?: string;
    listeners?: boolean;
    visitors?: boolean;
}

export interface ISentenceGenerationOptions {
    count?: number;
    convergenceFactor?: number;
    minParserIterations?: number;
    maxParserIterations?: number;
    minLexerIterations?: number;
    maxLexerIterations?: number;
    maxRecursions?: number;
    maxRecursionLabel?: string;
    ruleMappings?: IRuleMappings;
    actionFile?: string;
}

export type IRuleMappings = Record<string, string | string[]>;

export type PredicateFunction = (predicate: string) => boolean;

export interface IFormattingOptions {
    [key: string]: boolean | number | string | undefined;
    disabled?: boolean;
    alignTrailingComments?: boolean;
    allowShortBlocksOnASingleLine?: boolean;
    breakBeforeBraces?: boolean;
    columnLimit?: number;
    continuationIndentWidth?: number;
    indentWidth?: number;
    keepEmptyLinesAtTheStartOfBlocks?: boolean;
    maxEmptyLinesToKeep?: number;
    reflowComments?: boolean;
    spaceBeforeAssignmentOperators?: boolean;
    tabWidth?: number;
    useTab?: boolean;
    alignColons?: "none" | "trailing" | "hanging";
    singleLineOverrulesHangingColon?: boolean;
    allowShortRulesOnASingleLine?: boolean;
    alignSemicolons?: "none" | "ownLine" | "hanging";
    breakBeforeParens?: boolean;
    ruleInternalsOnSingleLine?: boolean;
    minEmptyLines?: number;
    groupedAlignments?: boolean;
    alignFirstTokens?: boolean;
    alignLexerCommands?: boolean;
    alignActions?: boolean;
    alignLabels?: boolean;
    alignTrailers?: boolean;
}

/** A position in a document, using LSP conventions: 0-based lines and columns. */
export interface IPosition {
    line: number;
    character: number;
}

/**
 * A range in a document, using LSP conventions: 0-based positions, the end position is exclusive.
 */
export interface IRange {
    start: IPosition;
    end: IPosition;
}

/** A range within a specific document. */
export interface ILocation {
    uri: string;
    range: IRange;
}

/** Diagnostic severity levels, matching the LSP values. */
export enum DiagnosticSeverity {
    Error = 1,
    Warning = 2,
    Information = 3,
    Hint = 4,
}

export interface IDiagnostic {
    range: IRange;
    severity: DiagnosticSeverity;
    message: string;
    code?: string;
    source: string;
}

export interface ITextDocumentItem {
    uri: string;
    languageId: string;
    version: number;
    text: string;
}

export interface ITextDocumentIdentifier {
    uri: string;
}

export interface IVersionedTextDocumentIdentifier {
    uri: string;
    version: number;
}

/**
 * A content change for a document. A missing range means the change replaces the entire document text.
 */
export interface ITextDocumentContentChange {
    range?: IRange;
    text: string;
}

export interface IDisposable {
    dispose(): void;
}

export type EventListener<T> = (event: T) => void;

export type IEvent<T> = (listener: EventListener<T>) => IDisposable;

export interface ICancellationToken {
    readonly isCancellationRequested: boolean;
    onCancellationRequested(listener: () => void): IDisposable;
}

export interface IProgressReporter {
    report(message: string): void;
}

export interface IInitializationOptions {
    /** Base folder for resolving relative grammar paths and file URIs. */
    baseDir?: string;

    /** Location to import grammars from (relative to a grammar or absolute path). */
    importDir?: string;
}

export interface IInitializeParams {
    rootUri?: string;
    initializationOptions?: IInitializationOptions;
}

export interface IServiceCapabilities {
    /** The service can run target code generation on explicit request. */
    generation: boolean;
}

export interface IInitializeResult {
    capabilities: IServiceCapabilities;
}

export interface IAntlrSettings {
    /** Location to import grammars from (relative to a grammar or absolute path). */
    importDir?: string;
}

/** State of an analysis run for a document. */
export type AnalysisState = "valid" | "degraded";

export interface IDiagnosticsChangedEvent {
    uri: string;
    diagnostics: IDiagnostic[];
    version?: number;
}

export interface IAnalysisChangedEvent {
    uri: string;
    state: AnalysisState;
    version?: number;
}

export interface IDefinition {
    text: string;
    range: IRange;
}

export interface ISymbolInfo {
    kind: SymbolKind;
    name: string;
    uri: string;
    definition?: IDefinition;
    description?: string;
}

export interface ICompletionItem {
    label: string;
    kind: SymbolKind;
    description?: string;
}

export interface ITextEdit {
    range: IRange;
    newText: string;
}

/** A set of edits grouped by document URI. */
export interface IWorkspaceEdit {
    changes: Record<string, ITextEdit[]>;
}

/** Result of a rule lookup at a source position. */
export interface IRuleAtPosition {
    name: string;
    index?: number;
}

export interface IVocabularyInfo {
    literalNames: Array<string | null>;
    symbolicNames: Array<string | null>;
    maxTokenType: number;
}

export interface IRuleInfo {
    name: string;
    kind: SymbolKind;
    index?: number;
    mode?: string;
    fragment?: boolean;
    startRule?: boolean;
    definition?: IDefinition;
}

export interface ITokenInfo {
    name: string;
    type?: number;
    literal?: string;
    definition?: IDefinition;
}

export interface IGrammarInfo {
    type: GrammarType;
    name: string;
    uri: string;
    imports: string[];
    dependencies: string[];
    rules: IRuleInfo[];
    tokens: ITokenInfo[];
    channels: string[];
    modes: string[];
    actions: ISymbolInfo[];
    vocabulary?: IVocabularyInfo;
    unreferencedRules: string[];
}

/** Interpreter data in a JSON-serializable form, used for ATN graphs, sentence generation and debugging. */
export interface IInterpreterDataSnapshot {
    literalNames: Array<string | null>;
    symbolicNames: Array<string | null>;
    ruleNames: string[];
    channels: string[];
    modes: string[];
    serializedATN: number[];
    predicates: string[];
}

export interface IAnalysisSnapshot {
    uri: string;
    version?: number;
    state: AnalysisState;
    grammarInfo: IGrammarInfo;
    diagnostics: IDiagnostic[];
    lexer?: IInterpreterDataSnapshot;
    parser?: IInterpreterDataSnapshot;
}

export interface IRailroadDiagramOptions {
    /** A regular expression to strip parts of rule names in the diagram. */
    stripNamePart?: string;

    /** The number of characters after sequences are wrapped (if > 0). */
    wrapAfter?: number;
}

export interface IRailroadDiagramResult {
    diagram: IRRDDiagramNode;
    wrapped: boolean;
}

export interface ILexTestResult {
    tokenNames: string[];
    error: string;
}

export interface IParseTestResult {
    errors: string[];
}

export interface IGenerationResult {
    affectedFiles: string[];
}
