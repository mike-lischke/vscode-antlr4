/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    CodeActionType, IAnalysisChangedEvent, IAnalysisSnapshot, IAntlrSettings, ICancellationToken, ICodeAction,
    ICodeActionContext, ICompletionItem, IDiagnostic, IDiagnosticsChangedEvent, IEvent, IFormattingOptions,
    IGenerationOptions, IGenerationResult, IGrammarConversionOptions, IGrammarConversionResult, IGrammarInfo,
    IImprovement, IInitializeParams, IInitializeResult,
    ILeftRecursionPredicate, ILexTestResult, ILocation, IParseTestResult, IPosition, IPrecedenceTable,
    IProgressReporter, IRailroadDiagramOptions,
    IRailroadDiagramResult, IRefactoringRequest, IRefactoringResult, IRuleAtPosition, IRange,
    ISentenceGenerationOptions, ISymbolInfo, ITextDocumentContentChange, ITextDocumentIdentifier,
    ITextDocumentItem, ITextEdit, IVersionedTextDocumentIdentifier, IWorkspaceEdit,
} from "./types.js";

/**
 * Transport-neutral interface to the ANTLR grammar language service.
 *
 * All documents are identified by URI strings, all positions are 0-based and ranges are end-exclusive, following
 * LSP conventions. The interface is implemented in-process by LocalAntlrLanguageService and can later be exposed
 * through an LSP adapter or a remote process.
 */
export interface IAntlrLanguageService {
    initialize(params: IInitializeParams): Promise<IInitializeResult>;
    configure(settings: IAntlrSettings): void;
    dispose(): void;

    didOpen(document: ITextDocumentItem): void;
    didChange(document: IVersionedTextDocumentIdentifier, changes: ITextDocumentContentChange[]): void;
    didClose(document: ITextDocumentIdentifier): void;

    onDidChangeDiagnostics: IEvent<IDiagnosticsChangedEvent>;
    onDidChangeAnalysis: IEvent<IAnalysisChangedEvent>;

    getDiagnostics(uri: string, token?: ICancellationToken): Promise<IDiagnostic[]>;
    getGrammarInfo(uri: string, token?: ICancellationToken): Promise<IGrammarInfo>;
    getDependencies(uri: string): Promise<string[]>;
    getAnalysisSnapshot(uri: string, token?: ICancellationToken): Promise<IAnalysisSnapshot>;

    /**
     * Returns an analysis snapshot based on a newly computed model for the current document version.
     *
     * @param uri The grammar document URI.
     * @param token Optional cancellation token.
     *
     * @returns The fresh analysis snapshot.
     */
    getFreshAnalysisSnapshot(uri: string, token?: ICancellationToken): Promise<IAnalysisSnapshot>;

    getDocumentSymbols(uri: string): Promise<ISymbolInfo[]>;
    getSymbolInfo(uri: string, symbolName: string): Promise<ISymbolInfo | undefined>;
    getSymbolAtPosition(uri: string, position: IPosition): Promise<ISymbolInfo | undefined>;
    getEnclosingSymbol(uri: string, position: IPosition, ruleScope: boolean): Promise<ISymbolInfo | undefined>;
    getDefinition(uri: string, position: IPosition): Promise<ILocation | undefined>;
    getReferences(uri: string, position: IPosition): Promise<ILocation[]>;
    getSymbolOccurrences(uri: string, symbolName: string): Promise<ISymbolInfo[]>;
    getReferenceCount(uri: string, symbolName: string): Promise<number>;
    getCompletion(uri: string, position: IPosition): Promise<ICompletionItem[]>;
    getRenameEdits(uri: string, position: IPosition, newName: string): Promise<IWorkspaceEdit | undefined>;
    getCodeActions(uri: string, range: IRange, context?: ICodeActionContext): Promise<ICodeAction[]>;
    getRefactoringEdits(uri: string, request: IRefactoringRequest): Promise<IRefactoringResult>;
    convertLegacyGrammar(uri: string, options?: IGrammarConversionOptions): Promise<IGrammarConversionResult>;
    getImprovements(uri: string): Promise<IImprovement[]>;
    getLeftRecursionPredicates(uri: string): Promise<ILeftRecursionPredicate[]>;
    getPrecedenceTable(uri: string, position: IPosition): Promise<IPrecedenceTable | undefined>;
    formatDocument(uri: string, options: IFormattingOptions, range?: IRange): Promise<ITextEdit[]>;
    getRuleAtPosition(uri: string, position: IPosition): Promise<IRuleAtPosition | undefined>;

    getRailroadDiagram(uri: string, rule: string,
        options: IRailroadDiagramOptions): Promise<IRailroadDiagramResult>;
    getActions(uri: string, type?: CodeActionType): Promise<ISymbolInfo[]>;

    lexTestInput(uri: string, input: string, actionFile?: string): Promise<ILexTestResult>;
    parseTestInput(uri: string, input: string, startRule: string, actionFile?: string): Promise<IParseTestResult>;
    generateSentences(uri: string, rule: string, options: ISentenceGenerationOptions): AsyncIterable<string>;

    generate?(uri: string, options: IGenerationOptions, progress?: IProgressReporter,
        token?: ICancellationToken): Promise<IGenerationResult>;
}
