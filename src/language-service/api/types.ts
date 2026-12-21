/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IRRDDiagramNode } from "./rrd-types.js";
import type { GrammarType, SymbolKind } from "./enums.js";

export type * from "./rrd-types.js";
export { CodeActionKind, CodeActionType, GrammarType, RefactoringCommand, SymbolKind } from "./enums.js";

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

    /** Delay in milliseconds before the fast diagnostics analysis starts after an edit. */
    diagnosticsDebounce?: number;

    /** Delay in milliseconds before the deferred grammar model analysis starts after an edit. */
    modelDebounce?: number;
}

/** State of an analysis run for a document. */
export type AnalysisState = "valid" | "degraded";

/** The analysis phase that produced an analysis change event. */
export type AnalysisPhase = "diagnostics" | "model";

export interface IDiagnosticsChangedEvent {
    uri: string;
    diagnostics: IDiagnostic[];
    version?: number;
}

export interface IAnalysisChangedEvent {
    uri: string;
    state: AnalysisState;
    version?: number;
    phase?: AnalysisPhase;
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

/** A set of edits grouped by document URI, optionally creating and deleting whole files. */
export interface IWorkspaceEdit {
    changes: Record<string, ITextEdit[]>;

    /** New files to create, mapped from document URI to the initial file content. */
    creates?: Record<string, string>;

    /** URIs of files to delete after applying the edits. */
    deletes?: string[];
}

/** A command invocation attached to a code action. */
export interface ICommand {
    title: string;
    command: string;
    arguments?: unknown[];
}

/** Explanation why a code action is not available. */
export interface ICodeActionDisabled {
    reason: string;
}

/** A code action offered by an editor, following LSP code action semantics. */
export interface ICodeAction {
    title: string;
    kind: string;
    edit?: IWorkspaceEdit;
    command?: ICommand;
    isPreferred?: boolean;
    disabled?: ICodeActionDisabled;
}

/** Additional context for a code action request. */
export interface ICodeActionContext {
    /** Only return actions whose kind equals or extends one of these kinds. */
    only?: string[];
}

/** Request to extract the selected elements into a new rule. */
export interface IExtractRuleRequest {
    kind: "extractRule";
    range: IRange;
    name: string;
    replaceIdentical?: boolean;
}

/** Request to inline a rule at a reference or at its definition. */
export interface IInlineRuleRequest {
    kind: "inlineRule";
    position: IPosition;
    allOccurrences?: boolean;
    keepRule?: boolean;
}

/** Request to left factor the alternatives containing a position. */
export interface ILeftFactorRequest {
    kind: "leftFactor";
    position: IPosition;
}

/** Request to convert a rule between left-recursive and non-left-recursive forms. */
export interface ILeftRecursionConversionRequest {
    kind: "toLeftRecursion" | "toPrecedenceCascade" | "toEbnfLoops" | "rightRecursionToLoops";
    position: IPosition;
}

/** The arity of an operator in a precedence table. */
export type PrecedenceOperatorArity = "prefix" | "infix" | "postfix";

/** One operator entry of a precedence table. */
export interface IPrecedenceOperator {
    /** The operator sequence as written in the grammar, for example `PLUS` or `(PLUS | MINUS)`. */
    operator: string;
    arity: PrecedenceOperatorArity;
    associativity: "left" | "right";

    /** The precedence level; 1 is the highest precedence. */
    level: number;

    /** Optional alternative label without the leading `#`. */
    label?: string;
}

/** The precedence table of a directly left-recursive rule. */
export interface IPrecedenceTable {
    ruleName: string;

    /** The range of the rule definition. */
    range: IRange;

    /** Operator entries sorted by precedence level. */
    operators: IPrecedenceOperator[];

    /** The primary (non-operator) alternatives as source text, separated by `|`. */
    primary: string;

    /** Whether the rule is currently directly left-recursive. */
    directlyLeftRecursive: boolean;

    /** Explains why the rule cannot be edited as a precedence table. */
    reason?: string;
}

/** Request to create or update a left-recursive rule from a precedence table. */
export interface IPrecedenceTableRequest {
    kind: "precedenceTable";
    ruleName: string;
    primary: string;
    operators: IPrecedenceOperator[];
    position?: IPosition;
}

/** Request to split a combined grammar into separate lexer and parser grammars. */
export interface ISplitGrammarRequest {
    kind: "splitGrammar";

    /** Name of the generated lexer grammar. Defaults to `<grammar name>Lexer`. */
    lexerName?: string;

    /** Name of the generated parser grammar. Defaults to `<grammar name>Parser`. */
    parserName?: string;

    /**
     * Token names for implicit string literal tokens, keyed by the literal as written in the grammar (for example
     * `'+'` or `+`). Unspecified or invalid names are derived from the literal.
     */
    literalTokenNames?: Record<string, string>;
}

/** Request to combine a lexer and a parser grammar into a single combined grammar. */
export interface ICombineGrammarRequest {
    kind: "combineGrammar";

    /** URI of the lexer grammar. Defaults to the grammar referenced by the parser's `tokenVocab` option. */
    lexerUri?: string;

    /** URI of the parser grammar. Required when the source document is a lexer grammar. */
    parserUri?: string;

    /** Name of the combined grammar. Derived from the parser and lexer grammar names by default. */
    name?: string;
}

/** Request to inline all grammar imports recursively. */
export interface IInlineImportsRequest {
    kind: "inlineImports";
}

/** Request to move rules from the current grammar into a new imported grammar. */
export interface IExtractRulesToGrammarRequest {
    kind: "extractRulesToGrammar";

    /** Names of the rules to move. */
    rules: string[];

    /** Name of the new grammar and its file (without extension). */
    grammarName: string;

    /** Grammar type of the new grammar. Derived from the moved rules by default. */
    grammarType?: "parser" | "lexer" | "combined";
}

export type IRefactoringRequest = IExtractRuleRequest | IInlineRuleRequest | ILeftFactorRequest
    | ILeftRecursionConversionRequest | IPrecedenceTableRequest | ISplitGrammarRequest | ICombineGrammarRequest
    | IInlineImportsRequest | IExtractRulesToGrammarRequest;

/**
 * Result of a refactoring request: either the edits to apply or the reason for a refusal. A successful result can
 * carry warnings about semantics that could not be preserved.
 */
export interface IRefactoringResult {
    edit?: IWorkspaceEdit;
    reason?: string;
    warnings?: string[];
}

/** Severity of an entry in a grammar conversion report. */
export type GrammarConversionSeverity = "info" | "warning";

/** One entry in the report produced when converting a grammar from another notation. */
export interface IGrammarConversionReportEntry {
    severity: GrammarConversionSeverity;

    /** The 1-based line in the source grammar the entry refers to. */
    line: number;

    /** Short summary of the conversion or the manual cleanup required. */
    title: string;

    /** Details about the conversion or the required manual work. */
    detail: string;
}

/** Options for converting a grammar from a legacy syntax or another notation. */
export interface IGrammarConversionOptions {
    /** Name of the converted grammar. Defaults to the name declared in the source grammar. */
    grammarName?: string;

    /** Split a converted combined grammar into a lexer and a parser grammar. */
    split?: boolean;
}

/** One file produced by a grammar conversion. */
export interface IGrammarConversionFile {
    /** Suggested file name without directory. */
    fileName: string;

    /** Content of the generated file. */
    text: string;

    /** The kind of grammar in this file. */
    grammarType: GrammarType;
}

/** Result of converting a grammar into antlr-ng syntax. */
export interface IGrammarConversionResult {
    /** The converted grammar text, if the conversion succeeded. */
    text?: string;

    /** The type of the converted grammar. */
    grammarType?: GrammarType;

    /** Name of the converted grammar. */
    grammarName?: string;

    /** The converted files. When split was requested and succeeded, this contains the lexer and parser files. */
    files?: IGrammarConversionFile[];

    /** Explains why the grammar could not be split into lexer and parser grammars. */
    splitReason?: string;

    /** Constructs that were converted and constructs that still need manual cleanup. */
    report: IGrammarConversionReportEntry[];

    /** Explains why the grammar could not be converted. */
    reason?: string;
}

/** Arguments for the interactive extract-rule command. */
export interface IExtractRuleCommandArguments {
    uri: string;
    range: IRange;
    suggestedName: string;
    lexerRule: boolean;
    hasIdenticalOccurrences: boolean;
}

/**
 * A suggested grammar improvement anchored at a block or rule. Improvements are not diagnostics or quick fixes;
 * they point out structural changes that make the grammar clearer, faster or less ambiguous.
 */
export interface IImprovement {
    /** Stable identifier used to remember dismissed improvements. */
    id: string;

    /** The block or rule range the improvement applies to. */
    range: IRange;

    /** Short title of the improvement, also used as the code action title. */
    title: string;

    /** Explanation why the change is an improvement. */
    description: string;

    edit?: IWorkspaceEdit;
    command?: ICommand;
}

/** Arguments for the command that shows the improvements anchored at a range. */
export interface IImprovementCommandArguments {
    uri: string;
    range: IRange;
}

/** A precedence predicate generated by antlr-ng for an alternative of a left-recursive rule. */
export interface ILeftRecursionPredicate {
    /** The range of the alternative the predicate belongs to. */
    range: IRange;

    /** The generated predicate text, for example `precpred(_ctx, 3)`. */
    predicate: string;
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
