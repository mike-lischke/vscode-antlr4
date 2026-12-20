/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    CodeActionType, IAnalysisChangedEvent, IAnalysisSnapshot, IGenerationOptions, IGenerationResult, IGrammarInfo,
    ICancellationToken, IImprovement, IPosition, IRefactoringRequest, IRefactoringResult, IRailroadDiagramOptions,
    IRailroadDiagramResult, IRange, IRuleAtPosition, ISentenceGenerationOptions, IServiceCapabilities, ISymbolInfo,
    ITextEdit, IWorkspaceEdit,
} from "../api/types.js";

export type LspId = number | string;

export enum LspTextDocumentSyncKind {
    None = 0,
    Full = 1,
    Incremental = 2,
}

/** Subset of the LSP SymbolKind values used for grammar symbols. */
export enum LspSymbolKind {
    File = 1,
    Module = 2,
    Namespace = 3,
    Package = 4,
    Class = 5,
    Method = 6,
    Property = 7,
    Field = 8,
    Constructor = 9,
    Enum = 10,
    Interface = 11,
    Function = 12,
    Variable = 13,
    Constant = 14,
    String = 15,
    Number = 16,
    Boolean = 17,
    Array = 18,
    Object = 19,
    Key = 20,
    Null = 21,
    EnumMember = 22,
    Struct = 23,
    Event = 24,
    Operator = 25,
    TypeParameter = 26,
}

/** Subset of the LSP CompletionItemKind values used for grammar symbols. */
export enum LspCompletionItemKind {
    Text = 1,
    Method = 2,
    Function = 3,
    Constructor = 4,
    Field = 5,
    Variable = 6,
    Class = 7,
    Interface = 8,
    Module = 9,
    Property = 10,
    Unit = 11,
    Value = 12,
    Enum = 13,
    Keyword = 14,
    Snippet = 15,
    Color = 16,
    File = 17,
    Reference = 18,
    Folder = 19,
    EnumMember = 20,
    Constant = 21,
    Struct = 22,
    Event = 23,
    Operator = 24,
    TypeParameter = 25,
}

export interface LspDiagnostic {
    range: IRange;
    severity?: number;
    code?: string | number;
    source?: string;
    message: string;
}

export interface LspLocation {
    uri: string;
    range: IRange;
}

export interface LspTextEdit {
    range: IRange;
    newText: string;
}

export interface LspWorkspaceEdit {
    changes: Record<string, LspTextEdit[]>;
    creates?: Record<string, string>;
    deletes?: string[];
}

export interface LspDocumentSymbol {
    name: string;
    detail?: string;
    kind: LspSymbolKind;
    range: IRange;
    selectionRange: IRange;
}

export interface LspCompletionItem {
    label: string;
    kind?: LspCompletionItemKind;
    detail?: string;
}

export interface LspMarkupContent {
    kind: "markdown" | "plaintext";
    value: string;
}

export interface LspHover {
    contents: LspMarkupContent;
    range?: IRange;
}

export interface LspCommand {
    title: string;
    command: string;
    arguments?: unknown[];
}

export interface LspCodeActionDisabled {
    reason: string;
}

export interface LspCodeAction {
    title: string;
    kind?: string;
    diagnostics?: LspDiagnostic[];
    edit?: LspWorkspaceEdit;
    command?: LspCommand;
    isPreferred?: boolean;
    disabled?: LspCodeActionDisabled;
}

export interface LspCodeActionContext {
    diagnostics?: LspDiagnostic[];
    only?: string[];
    triggerKind?: number;
}

export interface LspCodeActionParams {
    textDocument: LspTextDocumentIdentifier;
    range: IRange;
    context: LspCodeActionContext;
}

export interface LspPublishDiagnosticsParams {
    uri: string;
    version?: number;
    diagnostics: LspDiagnostic[];
}

export interface LspDocumentDiagnosticParams {
    textDocument: LspTextDocumentIdentifier;
    previousResultId?: string;
}

export interface LspDocumentDiagnosticReport {
    kind: "full";
    resultId?: string;
    items: LspDiagnostic[];
}

export interface LspTextDocumentIdentifier {
    uri: string;
}

export interface LspVersionedTextDocumentIdentifier extends LspTextDocumentIdentifier {
    version: number;
}

export interface LspTextDocumentItem extends LspTextDocumentIdentifier {
    languageId: string;
    version: number;
    text: string;
}

export interface LspTextDocumentPositionParams {
    textDocument: LspTextDocumentIdentifier;
    position: IPosition;
}

export interface LspDidOpenTextDocumentParams {
    textDocument: LspTextDocumentItem;
}

export interface LspTextDocumentContentChangeEvent {
    range?: IRange;
    rangeLength?: number;
    text: string;
}

export interface LspDidChangeTextDocumentParams {
    textDocument: LspVersionedTextDocumentIdentifier;
    contentChanges: LspTextDocumentContentChangeEvent[];
}

export interface LspDidCloseTextDocumentParams {
    textDocument: LspTextDocumentIdentifier;
}

export interface LspDidChangeConfigurationParams {
    settings?: unknown;
}

export interface LspDocumentSymbolParams {
    textDocument: LspTextDocumentIdentifier;
}

export interface LspReferenceParams extends LspTextDocumentPositionParams {
    context?: {
        includeDeclaration?: boolean;
    };
}

export interface LspRenameParams extends LspTextDocumentPositionParams {
    newName: string;
}

export interface LspFormattingOptions {
    [key: string]: boolean | number | string;
    tabSize: number;
    insertSpaces: boolean;
}

export interface LspDocumentFormattingParams {
    textDocument: LspTextDocumentIdentifier;
    options: LspFormattingOptions;
}

export interface LspDocumentRangeFormattingParams extends LspDocumentFormattingParams {
    range: IRange;
}

export interface LspInitializeParams {
    rootUri?: string | null;
    rootPath?: string | null;
    initializationOptions?: unknown;
    capabilities?: unknown;
}

export interface LspServerCapabilities {
    textDocumentSync: {
        openClose: boolean;
        change: LspTextDocumentSyncKind;
    };
    documentSymbolProvider: boolean;
    definitionProvider: boolean;
    referencesProvider: boolean;
    completionProvider: {
        resolveProvider: boolean;
    };
    renameProvider: boolean;
    codeActionProvider: boolean;
    documentFormattingProvider: boolean;
    documentRangeFormattingProvider: boolean;
    hoverProvider: boolean;
    diagnosticProvider: {
        interFileDependencies: boolean;
        workspaceDiagnostics: boolean;
    };
    experimental: {
        antlr: IServiceCapabilities;
    };
}

export interface LspInitializeResult {
    capabilities: LspServerCapabilities;
    serverInfo: {
        name: string;
    };
}

export interface LspProgressParams {
    token: LspId;
    value: unknown;
}

export interface IAntlrUriParams {
    uri: string;
}

export interface IAntlrUriPositionParams {
    uri: string;
    position: IPosition;
}

export interface IAntlrSymbolParams {
    uri: string;
    symbolName: string;
}

export interface IAntlrEnclosingSymbolParams extends IAntlrUriPositionParams {
    ruleScope: boolean;
}

export interface IAntlrRailroadDiagramParams {
    uri: string;
    rule: string;
    options?: IRailroadDiagramOptions;
}

export interface IAntlrActionsParams {
    uri: string;
    type?: CodeActionType;
}

export interface IAntlrLexTestParams {
    uri: string;
    input: string;
    actionFile?: string;
}

export interface IAntlrParseTestParams extends IAntlrLexTestParams {
    startRule: string;
}

export interface IAntlrGenerateSentencesParams {
    uri: string;
    rule: string;
    options?: ISentenceGenerationOptions;
}

export interface IAntlrGenerateParams {
    uri: string;
    options: IGenerationOptions;
    workDoneToken?: LspId;
}

export interface IAntlrRefactoringParams {
    uri: string;
    request: IRefactoringRequest;
}

export type LspGenerationResult = IGenerationResult;
export type LspCodeActionResult = LspCodeAction[];
export type LspRefactoringResult = IRefactoringResult;
export type LspImprovement = IImprovement;
export type LspGrammarInfo = IGrammarInfo;
export type LspAnalysisSnapshot = IAnalysisSnapshot;
export type LspSymbolInfo = ISymbolInfo;
export type LspRuleAtPosition = IRuleAtPosition;
export type LspRailroadDiagramResult = IRailroadDiagramResult;
export type LspTextEditArray = ITextEdit[];
export type LspWorkspaceEditResult = IWorkspaceEdit;
export type LspAnalysisChangedEvent = IAnalysisChangedEvent;

export interface LspResponseError {
    code: number;
    message: string;
    data?: unknown;
}

export interface LspRequestMessage {
    jsonrpc: "2.0";
    id: LspId;
    method: string;
    params?: unknown;
}

export interface LspNotificationMessage {
    jsonrpc: "2.0";
    method: string;
    params?: unknown;
}

export interface LspResponseMessage {
    jsonrpc: "2.0";
    id: LspId | null;
    result?: unknown;
    error?: LspResponseError;
}

export type LspRequestHandler = (params: unknown, token: ICancellationToken) => unknown;
export type LspNotificationHandler = (params: unknown) => void | Promise<void>;

/** Connection abstraction used by the LSP adapter, independent of the concrete transport. */
export interface ILspMessageConnection {
    onRequest(method: string, handler: LspRequestHandler): void;
    onNotification(method: string, handler: LspNotificationHandler): void;
    sendNotification(method: string, params?: unknown): void;
}
