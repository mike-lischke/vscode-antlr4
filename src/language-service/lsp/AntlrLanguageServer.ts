/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";

import type { IAntlrLanguageService } from "../api/IAntlrLanguageService.js";
import { CodeActionType, SymbolKind } from "../api/enums.js";
import { DiagnosticSeverity } from "../api/types.js";
import type {
    ICodeAction, ICodeActionContext, ICombineGrammarRequest, ICompletionItem, ICancellationToken, IDiagnostic,
    IDiagnosticsChangedEvent, IExtractRuleRequest, IExtractRulesToGrammarRequest, IFormattingOptions,
    IGenerationOptions, IGenerationResult, IGrammarConversionOptions, IGrammarConversionResult, IImprovement,
    IInitializationOptions, IInitializeParams,
    IInlineRuleRequest, ILeftRecursionConversionRequest, ILeftRecursionPredicate, ILexTestResult, IParseTestResult,
    IPosition, IPrecedenceOperator, IPrecedenceTable, IPrecedenceTableRequest,
    IProgressReporter, IRefactoringRequest, IRefactoringResult, IRailroadDiagramOptions, IRailroadDiagramResult,
    IRange, IRuleAtPosition, IRuleMappings, ISentenceGenerationOptions, ISplitGrammarRequest, ISymbolInfo,
    ITextDocumentContentChange, IWorkspaceEdit,
} from "../api/types.js";
import { LspConnection } from "./LspConnection.js";
import { LspError } from "./LspError.js";
import {
    LspCompletionItemKind, LspSymbolKind, LspTextDocumentSyncKind,
} from "./LspTypes.js";
import type {
    ILspMessageConnection, LspCodeAction, LspCompletionItem, LspDiagnostic, LspDocumentDiagnosticReport,
    LspDocumentSymbol, LspHover, LspInitializeResult, LspLocation, LspProgressParams, LspPublishDiagnosticsParams,
    LspTextEdit, LspWorkspaceEdit,
} from "./LspTypes.js";

/**
 * Mapping between LSP requests/notifications and the transport-neutral language service API.
 *
 * Standard LSP requests cover document synchronization, symbols, navigation, completion, rename, formatting, hover
 * and diagnostics. ANTLR-specific features are exposed through `antlr/*` requests; analysis changes are published as
 * an `antlr/analysisChanged` notification.
 */
export class AntlrLanguageServer {
    private readonly disposables: Array<{ dispose(): void; }> = [];
    private disposed = false;

    public constructor(private readonly service: IAntlrLanguageService,
        private readonly connection: ILspMessageConnection) {
        this.registerStandardHandlers();
        this.registerCustomHandlers();

        this.disposables.push(service.onDidChangeDiagnostics((event) => {
            this.publishDiagnostics(event);
        }));
        this.disposables.push(service.onDidChangeAnalysis((event) => {
            this.connection.sendNotification("antlr/analysisChanged", event);
        }));
    }

    /**
     * Convenience helper for starting a language server process or in-process test connection over Node streams.
     *
     * @param service The language service instance backing the server.
     * @param input The readable stream carrying LSP messages.
     * @param output The writable stream for LSP responses and notifications.
     *
     * @returns The initialized adapter; its connection starts listening immediately.
     */
    public static connect(service: IAntlrLanguageService, input: Readable, output: Writable): AntlrLanguageServer {
        const connection = new LspConnection(input, output);
        const server = new AntlrLanguageServer(service, connection);
        connection.listen();

        return server;
    }

    private static record(value: unknown, context: string): Record<string, unknown> {
        if (typeof value !== "object" || value === null || Array.isArray(value)) {
            throw new LspError(-32602, `Invalid params for ${context}.`);
        }

        return value as Record<string, unknown>;
    }

    private static requiredField(record: Record<string, unknown>, field: string, context: string): unknown {
        const value = record[field];
        if (value === undefined || value === null) {
            throw new LspError(-32602, `Missing parameter "${field}" for ${context}.`);
        }

        return value;
    }

    private static requiredString(value: unknown, context: string): string {
        if (typeof value !== "string") {
            throw new LspError(-32602, `Parameter for ${context} must be a string.`);
        }

        return value;
    }

    private static optionalString(value: unknown, context: string): string | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }

        return AntlrLanguageServer.requiredString(value, context);
    }

    private static requiredNumber(value: unknown, context: string): number {
        if (typeof value !== "number" || Number.isNaN(value)) {
            throw new LspError(-32602, `Parameter for ${context} must be a number.`);
        }

        return value;
    }

    private static optionalNumber(value: unknown, context: string): number | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }

        return AntlrLanguageServer.requiredNumber(value, context);
    }

    private static requiredBoolean(value: unknown, context: string): boolean {
        if (typeof value !== "boolean") {
            throw new LspError(-32602, `Parameter for ${context} must be a boolean.`);
        }

        return value;
    }

    private static optionalBoolean(value: unknown, context: string): boolean | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }

        return AntlrLanguageServer.requiredBoolean(value, context);
    }

    private static array(value: unknown, context: string): unknown[] {
        if (!Array.isArray(value)) {
            throw new LspError(-32602, `Parameter for ${context} must be an array.`);
        }

        return value;
    }

    private static optionalRecord(value: unknown, context: string): Record<string, unknown> | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }

        return AntlrLanguageServer.record(value, context);
    }

    private static uriField(record: Record<string, unknown>, context: string): string {
        return AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "uri", context),
            context,
        );
    }

    private static documentUri(record: Record<string, unknown>, context: string): string {
        const document = AntlrLanguageServer.record(
            AntlrLanguageServer.requiredField(record, "textDocument", context),
            context,
        );

        return AntlrLanguageServer.uriField(document, context);
    }

    private static textDocumentPosition(record: Record<string, unknown>, context: string): {
        uri: string;
        position: IPosition;
    } {
        const uri = AntlrLanguageServer.documentUri(record, context);
        const position = AntlrLanguageServer.position(
            AntlrLanguageServer.requiredField(record, "position", context),
            context,
        );

        return { uri, position };
    }

    private static uriPosition(record: Record<string, unknown>, context: string): {
        uri: string;
        position: IPosition;
    } {
        const uri = AntlrLanguageServer.uriField(record, context);
        const position = AntlrLanguageServer.position(
            AntlrLanguageServer.requiredField(record, "position", context),
            context,
        );

        return { uri, position };
    }

    private static position(value: unknown, context: string): IPosition {
        const record = AntlrLanguageServer.record(value, context);

        return {
            line: AntlrLanguageServer.requiredNumber(
                AntlrLanguageServer.requiredField(record, "line", context),
                context,
            ),
            character: AntlrLanguageServer.requiredNumber(
                AntlrLanguageServer.requiredField(record, "character", context),
                context,
            ),
        };
    }

    private static range(value: unknown, context: string): IRange {
        const record = AntlrLanguageServer.record(value, context);

        return {
            start: AntlrLanguageServer.position(
                AntlrLanguageServer.requiredField(record, "start", context),
                context,
            ),
            end: AntlrLanguageServer.position(
                AntlrLanguageServer.requiredField(record, "end", context),
                context,
            ),
        };
    }

    private static formattingOptions(value: unknown, context: string): IFormattingOptions {
        const record = AntlrLanguageServer.record(value, context);
        const result: IFormattingOptions = {};
        for (const [key, entry] of Object.entries(record)) {
            if (typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean") {
                result[key] = entry;
            }
        }

        const tabSize = record.tabSize;
        if (typeof tabSize === "number" && result.tabWidth === undefined) {
            result.tabWidth = tabSize;
        }

        const insertSpaces = record.insertSpaces;
        if (typeof insertSpaces === "boolean" && result.useTab === undefined) {
            result.useTab = !insertSpaces;
        }

        return result;
    }

    private static generationOptions(value: unknown, context: string): IGenerationOptions {
        const record = AntlrLanguageServer.optionalRecord(value, context);
        const result: IGenerationOptions = {};
        if (!record) {
            return result;
        }

        const baseDir = AntlrLanguageServer.optionalString(record.baseDir, context);
        if (baseDir !== undefined) {
            result.baseDir = baseDir;
        }
        const libDir = AntlrLanguageServer.optionalString(record.libDir, context);
        if (libDir !== undefined) {
            result.libDir = libDir;
        }
        const outputDir = AntlrLanguageServer.optionalString(record.outputDir, context);
        if (outputDir !== undefined) {
            result.outputDir = outputDir;
        }
        const packageName = AntlrLanguageServer.optionalString(record.package, context);
        if (packageName !== undefined) {
            result.package = packageName;
        }
        const language = AntlrLanguageServer.optionalString(record.language, context);
        if (language !== undefined) {
            result.language = language;
        }
        const listeners = AntlrLanguageServer.optionalBoolean(record.listeners, context);
        if (listeners !== undefined) {
            result.listeners = listeners;
        }
        const visitors = AntlrLanguageServer.optionalBoolean(record.visitors, context);
        if (visitors !== undefined) {
            result.visitors = visitors;
        }

        return result;
    }

    private static railroadOptions(value: unknown, context: string): IRailroadDiagramOptions {
        const record = AntlrLanguageServer.optionalRecord(value, context);
        const result: IRailroadDiagramOptions = {};
        if (!record) {
            return result;
        }

        const stripNamePart = AntlrLanguageServer.optionalString(record.stripNamePart, context);
        if (stripNamePart !== undefined) {
            result.stripNamePart = stripNamePart;
        }
        const wrapAfter = AntlrLanguageServer.optionalNumber(record.wrapAfter, context);
        if (wrapAfter !== undefined) {
            result.wrapAfter = wrapAfter;
        }

        return result;
    }

    private static ruleMappings(value: unknown, context: string): IRuleMappings | undefined {
        const record = AntlrLanguageServer.optionalRecord(value, context);
        if (!record) {
            return undefined;
        }

        const result: IRuleMappings = {};
        for (const [key, entry] of Object.entries(record)) {
            if (typeof entry === "string") {
                result[key] = entry;
            } else if (Array.isArray(entry)) {
                const values: string[] = [];
                for (const item of entry) {
                    if (typeof item !== "string") {
                        throw new LspError(-32602, `Invalid rule mapping for ${context}.`);
                    }
                    values.push(item);
                }
                result[key] = values;
            } else {
                throw new LspError(-32602, `Invalid rule mapping for ${context}.`);
            }
        }

        return result;
    }

    private static sentenceOptions(value: unknown, context: string): ISentenceGenerationOptions {
        const record = AntlrLanguageServer.optionalRecord(value, context);
        const result: ISentenceGenerationOptions = {};
        if (!record) {
            return result;
        }

        const count = AntlrLanguageServer.optionalNumber(record.count, context);
        if (count !== undefined) {
            result.count = count;
        }
        const convergenceFactor = AntlrLanguageServer.optionalNumber(record.convergenceFactor, context);
        if (convergenceFactor !== undefined) {
            result.convergenceFactor = convergenceFactor;
        }
        const minParserIterations = AntlrLanguageServer.optionalNumber(record.minParserIterations, context);
        if (minParserIterations !== undefined) {
            result.minParserIterations = minParserIterations;
        }
        const maxParserIterations = AntlrLanguageServer.optionalNumber(record.maxParserIterations, context);
        if (maxParserIterations !== undefined) {
            result.maxParserIterations = maxParserIterations;
        }
        const minLexerIterations = AntlrLanguageServer.optionalNumber(record.minLexerIterations, context);
        if (minLexerIterations !== undefined) {
            result.minLexerIterations = minLexerIterations;
        }
        const maxLexerIterations = AntlrLanguageServer.optionalNumber(record.maxLexerIterations, context);
        if (maxLexerIterations !== undefined) {
            result.maxLexerIterations = maxLexerIterations;
        }
        const maxRecursions = AntlrLanguageServer.optionalNumber(record.maxRecursions, context);
        if (maxRecursions !== undefined) {
            result.maxRecursions = maxRecursions;
        }
        const maxRecursionLabel = AntlrLanguageServer.optionalString(record.maxRecursionLabel, context);
        if (maxRecursionLabel !== undefined) {
            result.maxRecursionLabel = maxRecursionLabel;
        }
        const ruleMappings = AntlrLanguageServer.ruleMappings(record.ruleMappings, context);
        if (ruleMappings !== undefined) {
            result.ruleMappings = ruleMappings;
        }
        const actionFile = AntlrLanguageServer.optionalString(record.actionFile, context);
        if (actionFile !== undefined) {
            result.actionFile = actionFile;
        }

        return result;
    }

    private static codeActionType(value: unknown, context: string): CodeActionType | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }
        if (typeof value !== "number") {
            throw new LspError(-32602, `Parameter for ${context} must be a code action type.`);
        }

        const actionTypes: Array<{ numeric: number; type: CodeActionType; }> = [
            { numeric: CodeActionType.GlobalNamed, type: CodeActionType.GlobalNamed },
            { numeric: CodeActionType.LocalNamed, type: CodeActionType.LocalNamed },
            { numeric: CodeActionType.ParserAction, type: CodeActionType.ParserAction },
            { numeric: CodeActionType.LexerAction, type: CodeActionType.LexerAction },
            { numeric: CodeActionType.ParserPredicate, type: CodeActionType.ParserPredicate },
            { numeric: CodeActionType.LexerPredicate, type: CodeActionType.LexerPredicate },
        ];
        for (const actionType of actionTypes) {
            if (actionType.numeric === value) {
                return actionType.type;
            }
        }

        throw new LspError(-32602, `Invalid code action type for ${context}.`);
    }

    private static progressToken(value: unknown, context: string): number | string | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }
        if (typeof value !== "number" && typeof value !== "string") {
            throw new LspError(-32602, `Parameter for ${context} must be a progress token.`);
        }

        return value;
    }

    private static mapDiagnostic(diagnostic: IDiagnostic): LspDiagnostic {
        const result: LspDiagnostic = {
            range: diagnostic.range,
            severity: AntlrLanguageServer.mapSeverity(diagnostic.severity),
            message: diagnostic.message,
            source: diagnostic.source,
        };
        if (diagnostic.code !== undefined) {
            result.code = diagnostic.code;
        }

        return result;
    }

    private static mapSeverity(severity: DiagnosticSeverity): number {
        switch (severity) {
            case DiagnosticSeverity.Error: {
                return 1;
            }
            case DiagnosticSeverity.Warning: {
                return 2;
            }
            case DiagnosticSeverity.Information: {
                return 3;
            }
            case DiagnosticSeverity.Hint: {
                return 4;
            }
        }

        return 1;
    }

    private static mapSymbolKind(kind: SymbolKind): LspSymbolKind {
        switch (kind) {
            case SymbolKind.ParserRule:
            case SymbolKind.LexerRule:
            case SymbolKind.FragmentLexerToken:
            case SymbolKind.RuleReference: {
                return LspSymbolKind.Function;
            }
            case SymbolKind.Terminal:
            case SymbolKind.Keyword:
            case SymbolKind.TokenReference:
            case SymbolKind.BuiltInLexerToken:
            case SymbolKind.VirtualLexerToken: {
                return LspSymbolKind.Constant;
            }
            case SymbolKind.LexerMode:
            case SymbolKind.BuiltInMode: {
                return LspSymbolKind.Enum;
            }
            case SymbolKind.TokenChannel:
            case SymbolKind.BuiltInChannel:
            case SymbolKind.TokenVocab: {
                return LspSymbolKind.EnumMember;
            }
            case SymbolKind.Import: {
                return LspSymbolKind.Module;
            }
            case SymbolKind.Option: {
                return LspSymbolKind.Property;
            }
            case SymbolKind.Operator: {
                return LspSymbolKind.Operator;
            }
            case SymbolKind.GlobalNamedAction:
            case SymbolKind.LocalNamedAction:
            case SymbolKind.ParserAction:
            case SymbolKind.LexerAction:
            case SymbolKind.ExceptionAction:
            case SymbolKind.FinallyAction: {
                return LspSymbolKind.Method;
            }
            case SymbolKind.ParserPredicate:
            case SymbolKind.LexerPredicate: {
                return LspSymbolKind.Event;
            }
            case SymbolKind.Arguments:
            case SymbolKind.LexerCommand:
            case SymbolKind.Unknown: {
                return LspSymbolKind.Object;
            }
        }

        return LspSymbolKind.Object;
    }

    private static mapCompletionKind(kind: SymbolKind): LspCompletionItemKind {
        switch (kind) {
            case SymbolKind.ParserRule:
            case SymbolKind.LexerRule:
            case SymbolKind.FragmentLexerToken:
            case SymbolKind.RuleReference: {
                return LspCompletionItemKind.Function;
            }
            case SymbolKind.Terminal:
            case SymbolKind.Keyword: {
                return LspCompletionItemKind.Keyword;
            }
            case SymbolKind.TokenReference:
            case SymbolKind.BuiltInLexerToken:
            case SymbolKind.VirtualLexerToken:
            case SymbolKind.TokenVocab: {
                return LspCompletionItemKind.Constant;
            }
            case SymbolKind.LexerMode:
            case SymbolKind.BuiltInMode: {
                return LspCompletionItemKind.Enum;
            }
            case SymbolKind.TokenChannel:
            case SymbolKind.BuiltInChannel: {
                return LspCompletionItemKind.EnumMember;
            }
            case SymbolKind.Import: {
                return LspCompletionItemKind.Module;
            }
            case SymbolKind.Option: {
                return LspCompletionItemKind.Property;
            }
            case SymbolKind.Operator: {
                return LspCompletionItemKind.Operator;
            }
            case SymbolKind.GlobalNamedAction:
            case SymbolKind.LocalNamedAction:
            case SymbolKind.ParserAction:
            case SymbolKind.LexerAction:
            case SymbolKind.ExceptionAction:
            case SymbolKind.FinallyAction: {
                return LspCompletionItemKind.Method;
            }
            case SymbolKind.ParserPredicate:
            case SymbolKind.LexerPredicate:
            case SymbolKind.Arguments:
            case SymbolKind.LexerCommand:
            case SymbolKind.Unknown: {
                return LspCompletionItemKind.Text;
            }
        }

        return LspCompletionItemKind.Text;
    }

    private static mapDocumentSymbols(symbols: Array<{
        kind: SymbolKind;
        name: string;
        description?: string;
        definition?: { range: IRange; };
    }>): LspDocumentSymbol[] {
        return symbols.map((symbol) => {
            const range = symbol.definition?.range ?? {
                start: { line: 0, character: 0 },
                end: { line: 0, character: 0 },
            };
            const result: LspDocumentSymbol = {
                name: symbol.name,
                kind: AntlrLanguageServer.mapSymbolKind(symbol.kind),
                range,
                selectionRange: range,
            };
            if (symbol.description !== undefined) {
                result.detail = symbol.description;
            }

            return result;
        });
    }

    private static mapCompletionItems(items: ICompletionItem[]): LspCompletionItem[] {
        return items.map((item) => {
            const result: LspCompletionItem = {
                label: item.label,
                kind: AntlrLanguageServer.mapCompletionKind(item.kind),
            };
            if (item.description !== undefined) {
                result.detail = item.description;
            }

            return result;
        });
    }

    private static mapTextEdits(edits: Array<{ range: IRange; newText: string; }>): LspTextEdit[] {
        return edits.map((edit) => {
            return { range: edit.range, newText: edit.newText };
        });
    }

    private static mapWorkspaceEdit(edit: IWorkspaceEdit): LspWorkspaceEdit {
        const changes: Record<string, LspTextEdit[]> = {};
        for (const [uri, edits] of Object.entries(edit.changes)) {
            changes[uri] = AntlrLanguageServer.mapTextEdits(edits);
        }

        const result: LspWorkspaceEdit = { changes };
        if (edit.creates !== undefined) {
            result.creates = { ...edit.creates };
        }

        if (edit.deletes !== undefined) {
            result.deletes = [...edit.deletes];
        }

        return result;
    }

    private static mapCodeAction(action: ICodeAction): LspCodeAction {
        const result: LspCodeAction = {
            title: action.title,
            kind: action.kind,
        };

        if (action.edit) {
            result.edit = AntlrLanguageServer.mapWorkspaceEdit(action.edit);
        }

        if (action.command) {
            result.command = {
                title: action.command.title,
                command: action.command.command,
            };
            if (action.command.arguments !== undefined) {
                result.command.arguments = action.command.arguments;
            }
        }

        if (action.isPreferred !== undefined) {
            result.isPreferred = action.isPreferred;
        }

        if (action.disabled) {
            result.disabled = { reason: action.disabled.reason };
        }

        return result;
    }

    private static precedenceOperator(value: unknown, context: string): IPrecedenceOperator {
        const record = AntlrLanguageServer.record(value, context);
        const arity = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "arity", context),
            context,
        );
        if (arity !== "prefix" && arity !== "infix" && arity !== "postfix") {
            throw new LspError(-32602, `Unknown operator arity for ${context}.`);
        }

        const associativity = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "associativity", context),
            context,
        );
        if (associativity !== "left" && associativity !== "right") {
            throw new LspError(-32602, `Unknown associativity for ${context}.`);
        }

        const operator: IPrecedenceOperator = {
            operator: AntlrLanguageServer.requiredString(
                AntlrLanguageServer.requiredField(record, "operator", context),
                context,
            ),
            arity,
            associativity,
            level: AntlrLanguageServer.requiredNumber(
                AntlrLanguageServer.requiredField(record, "level", context),
                context,
            ),
        };
        const label = AntlrLanguageServer.optionalString(record.label, context);
        if (label !== undefined) {
            operator.label = label;
        }

        return operator;
    }

    private static refactoringRequest(value: unknown, context: string): IRefactoringRequest {
        const record = AntlrLanguageServer.record(value, context);
        const kind = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "kind", context),
            context,
        );
        switch (kind) {
            case "extractRule": {
                const extractRequest: IExtractRuleRequest = {
                    kind,
                    range: AntlrLanguageServer.range(
                        AntlrLanguageServer.requiredField(record, "range", context),
                        context,
                    ),
                    name: AntlrLanguageServer.requiredString(
                        AntlrLanguageServer.requiredField(record, "name", context),
                        context,
                    ),
                };
                const replaceIdentical = AntlrLanguageServer.optionalBoolean(record.replaceIdentical, context);
                if (replaceIdentical !== undefined) {
                    extractRequest.replaceIdentical = replaceIdentical;
                }

                return extractRequest;
            }

            case "inlineRule": {
                const inlineRequest: IInlineRuleRequest = {
                    kind,
                    position: AntlrLanguageServer.position(
                        AntlrLanguageServer.requiredField(record, "position", context),
                        context,
                    ),
                };
                const allOccurrences = AntlrLanguageServer.optionalBoolean(record.allOccurrences, context);
                if (allOccurrences !== undefined) {
                    inlineRequest.allOccurrences = allOccurrences;
                }
                const keepRule = AntlrLanguageServer.optionalBoolean(record.keepRule, context);
                if (keepRule !== undefined) {
                    inlineRequest.keepRule = keepRule;
                }

                return inlineRequest;
            }

            case "leftFactor": {
                return {
                    kind,
                    position: AntlrLanguageServer.position(
                        AntlrLanguageServer.requiredField(record, "position", context),
                        context,
                    ),
                };
            }

            case "toLeftRecursion":
            case "toPrecedenceCascade":
            case "toEbnfLoops":
            case "rightRecursionToLoops": {
                const conversion: ILeftRecursionConversionRequest = {
                    kind,
                    position: AntlrLanguageServer.position(
                        AntlrLanguageServer.requiredField(record, "position", context),
                        context,
                    ),
                };

                return conversion;
            }

            case "precedenceTable": {
                const operators = AntlrLanguageServer.array(
                    AntlrLanguageServer.requiredField(record, "operators", context),
                    context,
                ).map((entry) => {
                    return AntlrLanguageServer.precedenceOperator(entry, context);
                });
                const tableRequest: IPrecedenceTableRequest = {
                    kind,
                    ruleName: AntlrLanguageServer.requiredString(
                        AntlrLanguageServer.requiredField(record, "ruleName", context),
                        context,
                    ),
                    primary: AntlrLanguageServer.requiredString(
                        AntlrLanguageServer.requiredField(record, "primary", context),
                        context,
                    ),
                    operators,
                };
                if (record.position !== undefined && record.position !== null) {
                    tableRequest.position = AntlrLanguageServer.position(record.position, context);
                }

                return tableRequest;
            }

            case "splitGrammar": {
                const splitRequest: ISplitGrammarRequest = { kind };
                const lexerName = AntlrLanguageServer.optionalString(record.lexerName, context);
                if (lexerName !== undefined) {
                    splitRequest.lexerName = lexerName;
                }

                const parserName = AntlrLanguageServer.optionalString(record.parserName, context);
                if (parserName !== undefined) {
                    splitRequest.parserName = parserName;
                }

                const literals = AntlrLanguageServer.optionalRecord(record.literalTokenNames, context);
                if (literals !== undefined) {
                    const literalTokenNames: Record<string, string> = {};
                    for (const [literal, name] of Object.entries(literals)) {
                        literalTokenNames[literal] = AntlrLanguageServer.requiredString(name, context);
                    }

                    splitRequest.literalTokenNames = literalTokenNames;
                }

                return splitRequest;
            }

            case "combineGrammar": {
                const combineRequest: ICombineGrammarRequest = { kind };
                const lexerUri = AntlrLanguageServer.optionalString(record.lexerUri, context);
                if (lexerUri !== undefined) {
                    combineRequest.lexerUri = lexerUri;
                }

                const parserUri = AntlrLanguageServer.optionalString(record.parserUri, context);
                if (parserUri !== undefined) {
                    combineRequest.parserUri = parserUri;
                }

                const name = AntlrLanguageServer.optionalString(record.name, context);
                if (name !== undefined) {
                    combineRequest.name = name;
                }

                return combineRequest;
            }

            case "inlineImports": {
                return { kind };
            }

            case "extractRulesToGrammar": {
                const rules = AntlrLanguageServer.array(
                    AntlrLanguageServer.requiredField(record, "rules", context),
                    context,
                ).map((entry) => {
                    return AntlrLanguageServer.requiredString(entry, context);
                });
                const extractRequest: IExtractRulesToGrammarRequest = {
                    kind,
                    rules,
                    grammarName: AntlrLanguageServer.requiredString(
                        AntlrLanguageServer.requiredField(record, "grammarName", context),
                        context,
                    ),
                };
                const grammarType = AntlrLanguageServer.optionalString(record.grammarType, context);
                if (grammarType !== undefined) {
                    if (grammarType !== "parser" && grammarType !== "lexer" && grammarType !== "combined") {
                        throw new LspError(-32602, `Unknown grammar type for ${context}.`);
                    }

                    extractRequest.grammarType = grammarType;
                }

                return extractRequest;
            }

            default: {
                throw new LspError(-32602, `Unknown refactoring kind for ${context}.`);
            }
        }
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        for (const disposable of this.disposables) {
            disposable.dispose();
        }
        this.disposables.length = 0;
        this.service.dispose();
    }

    private registerStandardHandlers(): void {
        this.connection.onRequest("initialize", (params) => {
            return this.initialize(params);
        });
        this.connection.onRequest("shutdown", () => {
            return null;
        });
        this.connection.onNotification("exit", () => {
            this.dispose();
        });
        this.connection.onNotification("workspace/didChangeConfiguration", (params) => {
            this.didChangeConfiguration(params);
        });

        this.connection.onNotification("textDocument/didOpen", (params) => {
            this.didOpen(params);
        });
        this.connection.onNotification("textDocument/didChange", (params) => {
            this.didChange(params);
        });
        this.connection.onNotification("textDocument/didClose", (params) => {
            this.didClose(params);
        });

        this.connection.onRequest("textDocument/documentSymbol", (params) => {
            return this.documentSymbols(params);
        });
        this.connection.onRequest("textDocument/definition", (params) => {
            return this.definition(params);
        });
        this.connection.onRequest("textDocument/references", (params) => {
            return this.references(params);
        });
        this.connection.onRequest("textDocument/completion", (params) => {
            return this.completion(params);
        });
        this.connection.onRequest("textDocument/hover", (params) => {
            return this.hover(params);
        });
        this.connection.onRequest("textDocument/rename", (params) => {
            return this.rename(params);
        });
        this.connection.onRequest("textDocument/codeAction", (params) => {
            return this.codeActions(params);
        });
        this.connection.onRequest("textDocument/formatting", (params) => {
            return this.formatDocument(params, false);
        });
        this.connection.onRequest("textDocument/rangeFormatting", (params) => {
            return this.formatDocument(params, true);
        });
        this.connection.onRequest("textDocument/diagnostic", (params, token) => {
            return this.diagnostics(params, token);
        });
    }

    private registerCustomHandlers(): void {
        this.connection.onRequest("antlr/getGrammarInfo", (params, token) => {
            const record = AntlrLanguageServer.record(params, "antlr/getGrammarInfo");
            const uri = AntlrLanguageServer.uriField(record, "antlr/getGrammarInfo");

            return this.service.getGrammarInfo(uri, token);
        });
        this.connection.onRequest("antlr/getDependencies", (params) => {
            const record = AntlrLanguageServer.record(params, "antlr/getDependencies");
            const uri = AntlrLanguageServer.uriField(record, "antlr/getDependencies");

            return this.service.getDependencies(uri);
        });
        this.connection.onRequest("antlr/getAnalysisSnapshot", (params, token) => {
            const record = AntlrLanguageServer.record(params, "antlr/getAnalysisSnapshot");
            const uri = AntlrLanguageServer.uriField(record, "antlr/getAnalysisSnapshot");

            return this.service.getAnalysisSnapshot(uri, token);
        });
        this.connection.onRequest("antlr/getSymbolInfo", (params) => {
            return this.symbolInfo(params);
        });
        this.connection.onRequest("antlr/getSymbolAtPosition", (params) => {
            return this.symbolAtPosition(params);
        });
        this.connection.onRequest("antlr/getEnclosingSymbol", (params) => {
            return this.enclosingSymbol(params);
        });
        this.connection.onRequest("antlr/getSymbolOccurrences", (params) => {
            return this.symbolOccurrences(params);
        });
        this.connection.onRequest("antlr/getReferenceCount", (params) => {
            return this.referenceCount(params);
        });
        this.connection.onRequest("antlr/getRuleAtPosition", (params) => {
            return this.ruleAtPosition(params);
        });
        this.connection.onRequest("antlr/getRailroadDiagram", (params) => {
            return this.railroadDiagram(params);
        });
        this.connection.onRequest("antlr/getActions", (params) => {
            return this.actions(params);
        });
        this.connection.onRequest("antlr/lexTestInput", (params) => {
            return this.lexTestInput(params);
        });
        this.connection.onRequest("antlr/parseTestInput", (params) => {
            return this.parseTestInput(params);
        });
        this.connection.onRequest("antlr/generateSentences", (params) => {
            return this.generateSentences(params);
        });
        this.connection.onRequest("antlr/generate", (params, token) => {
            return this.generate(params, token);
        });
        this.connection.onRequest("antlr/getRefactoringEdits", (params) => {
            return this.refactoringEdits(params);
        });
        this.connection.onRequest("antlr/convertLegacyGrammar", (params) => {
            return this.convertLegacyGrammar(params);
        });
        this.connection.onRequest("antlr/getImprovements", (params) => {
            return this.improvements(params);
        });
        this.connection.onRequest("antlr/getLeftRecursionPredicates", (params) => {
            return this.leftRecursionPredicates(params);
        });
        this.connection.onRequest("antlr/getPrecedenceTable", (params) => {
            return this.precedenceTable(params);
        });
    }

    private publishDiagnostics(event: IDiagnosticsChangedEvent): void {
        const params: LspPublishDiagnosticsParams = {
            uri: event.uri,
            diagnostics: event.diagnostics.map((diagnostic) => {
                return AntlrLanguageServer.mapDiagnostic(diagnostic);
            }),
        };
        if (event.version !== undefined) {
            params.version = event.version;
        }

        this.connection.sendNotification("textDocument/publishDiagnostics", params);
    }

    private async initialize(params: unknown): Promise<LspInitializeResult> {
        const context = "initialize";
        const record = AntlrLanguageServer.record(params, context);
        const rootUri = AntlrLanguageServer.optionalString(record.rootUri, context);
        const rootPath = AntlrLanguageServer.optionalString(record.rootPath, context);
        const initOptions = AntlrLanguageServer.optionalRecord(record.initializationOptions, context);
        let baseDir = initOptions
            ? AntlrLanguageServer.optionalString(initOptions.baseDir, context)
            : undefined;
        const importDir = initOptions
            ? AntlrLanguageServer.optionalString(initOptions.importDir, context)
            : undefined;

        if (baseDir === undefined && rootUri?.startsWith("file:")) {
            try {
                baseDir = fileURLToPath(rootUri);
            } catch {
                baseDir = undefined;
            }
        }
        if (baseDir === undefined && rootPath !== undefined) {
            baseDir = rootPath;
        }

        const initializationOptions: IInitializationOptions = {};
        if (baseDir !== undefined) {
            initializationOptions.baseDir = baseDir;
        }
        if (importDir !== undefined) {
            initializationOptions.importDir = importDir;
        }

        const initParams: IInitializeParams = {};
        if (rootUri !== undefined) {
            initParams.rootUri = rootUri;
        }
        if (Object.keys(initializationOptions).length > 0) {
            initParams.initializationOptions = initializationOptions;
        }

        const result = await this.service.initialize(initParams);

        return {
            capabilities: {
                textDocumentSync: {
                    openClose: true,
                    change: LspTextDocumentSyncKind.Incremental,
                },
                documentSymbolProvider: true,
                definitionProvider: true,
                referencesProvider: true,
                completionProvider: {
                    resolveProvider: false,
                },
                renameProvider: true,
                codeActionProvider: true,
                documentFormattingProvider: true,
                documentRangeFormattingProvider: true,
                hoverProvider: true,
                diagnosticProvider: {
                    interFileDependencies: true,
                    workspaceDiagnostics: false,
                },
                experimental: {
                    antlr: result.capabilities,
                },
            },
            serverInfo: {
                name: "antlr-ng-language-server",
            },
        };
    }

    private didOpen(params: unknown): void {
        const context = "textDocument/didOpen";
        const record = AntlrLanguageServer.record(params, context);
        const document = AntlrLanguageServer.record(
            AntlrLanguageServer.requiredField(record, "textDocument", context),
            context,
        );
        const uri = AntlrLanguageServer.uriField(document, context);
        const languageId = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(document, "languageId", context),
            context,
        );
        const version = AntlrLanguageServer.requiredNumber(
            AntlrLanguageServer.requiredField(document, "version", context),
            context,
        );
        const text = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(document, "text", context),
            context,
        );

        this.service.didOpen({ uri, languageId, version, text });
    }

    private didChange(params: unknown): void {
        const context = "textDocument/didChange";
        const record = AntlrLanguageServer.record(params, context);
        const document = AntlrLanguageServer.record(
            AntlrLanguageServer.requiredField(record, "textDocument", context),
            context,
        );
        const uri = AntlrLanguageServer.uriField(document, context);
        const version = AntlrLanguageServer.requiredNumber(
            AntlrLanguageServer.requiredField(document, "version", context),
            context,
        );
        const changes: ITextDocumentContentChange[] = [];
        for (const item of AntlrLanguageServer.array(
            AntlrLanguageServer.requiredField(record, "contentChanges", context),
            context,
        )) {
            const changeRecord = AntlrLanguageServer.record(item, context);
            const change: ITextDocumentContentChange = {
                text: AntlrLanguageServer.requiredString(
                    AntlrLanguageServer.requiredField(changeRecord, "text", context),
                    context,
                ),
            };
            if (changeRecord.range !== undefined && changeRecord.range !== null) {
                change.range = AntlrLanguageServer.range(changeRecord.range, context);
            }
            changes.push(change);
        }

        this.service.didChange({ uri, version }, changes);
    }

    private didClose(params: unknown): void {
        const context = "textDocument/didClose";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.documentUri(record, context);

        this.service.didClose({ uri });
    }

    private didChangeConfiguration(params: unknown): void {
        const context = "workspace/didChangeConfiguration";
        const record = AntlrLanguageServer.record(params, context);
        const settings = AntlrLanguageServer.optionalRecord(record.settings, context);
        if (!settings) {
            return;
        }

        const nested = AntlrLanguageServer.optionalRecord(settings.antlr, context)
            ?? AntlrLanguageServer.optionalRecord(settings.antlr4, context);
        const antlrSettings = nested ?? settings;
        const importDir = AntlrLanguageServer.optionalString(antlrSettings.importDir, context);
        const diagnosticsDebounce = AntlrLanguageServer.optionalNumber(antlrSettings.diagnosticsDebounce, context);
        const modelDebounce = AntlrLanguageServer.optionalNumber(antlrSettings.modelDebounce, context);
        if (importDir === undefined && diagnosticsDebounce === undefined && modelDebounce === undefined) {
            return;
        }

        const serviceSettings: { importDir?: string; diagnosticsDebounce?: number; modelDebounce?: number; } = {};
        if (importDir !== undefined) {
            serviceSettings.importDir = importDir;
        }
        if (diagnosticsDebounce !== undefined) {
            serviceSettings.diagnosticsDebounce = diagnosticsDebounce;
        }
        if (modelDebounce !== undefined) {
            serviceSettings.modelDebounce = modelDebounce;
        }
        this.service.configure(serviceSettings);
    }

    private async documentSymbols(params: unknown): Promise<LspDocumentSymbol[]> {
        const context = "textDocument/documentSymbol";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.documentUri(record, context);
        const symbols = await this.service.getDocumentSymbols(uri);

        return AntlrLanguageServer.mapDocumentSymbols(symbols);
    }

    private async definition(params: unknown): Promise<LspLocation | null> {
        const context = "textDocument/definition";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.textDocumentPosition(record, context);
        const location = await this.service.getDefinition(uri, position);

        return location ?? null;
    }

    private async references(params: unknown): Promise<LspLocation[]> {
        const context = "textDocument/references";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.textDocumentPosition(record, context);
        const locations = await this.service.getReferences(uri, position);

        return locations.map((location) => {
            return { uri: location.uri, range: location.range };
        });
    }

    private async completion(params: unknown): Promise<LspCompletionItem[]> {
        const context = "textDocument/completion";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.textDocumentPosition(record, context);
        const items = await this.service.getCompletion(uri, position);

        return AntlrLanguageServer.mapCompletionItems(items);
    }

    private async hover(params: unknown): Promise<LspHover | null> {
        const context = "textDocument/hover";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.textDocumentPosition(record, context);
        const symbol = await this.service.getSymbolAtPosition(uri, position)
            ?? await this.service.getEnclosingSymbol(uri, position, true);
        if (!symbol) {
            return null;
        }

        const parts = [`**${symbol.name}**`];
        if (symbol.description !== undefined) {
            parts.push(symbol.description);
        }
        const result: LspHover = {
            contents: {
                kind: "markdown",
                value: parts.join("\n\n"),
            },
        };
        if (symbol.definition !== undefined) {
            result.range = symbol.definition.range;
        }

        return result;
    }

    private async rename(params: unknown): Promise<LspWorkspaceEdit | null> {
        const context = "textDocument/rename";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.textDocumentPosition(record, context);
        const newName = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "newName", context),
            context,
        );
        const edit = await this.service.getRenameEdits(uri, position, newName);

        return edit ? AntlrLanguageServer.mapWorkspaceEdit(edit) : null;
    }

    private async codeActions(params: unknown): Promise<LspCodeAction[]> {
        const context = "textDocument/codeAction";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.documentUri(record, context);
        const range = AntlrLanguageServer.range(
            AntlrLanguageServer.requiredField(record, "range", context),
            context,
        );
        const contextRecord = AntlrLanguageServer.optionalRecord(record.context, context);
        const actionContext: ICodeActionContext = {};
        if (contextRecord && Array.isArray(contextRecord.only)) {
            actionContext.only = contextRecord.only.filter((value): value is string => {
                return typeof value === "string";
            });
        }

        const actions = await this.service.getCodeActions(uri, range, actionContext);

        return actions.map((action) => {
            return AntlrLanguageServer.mapCodeAction(action);
        });
    }

    private async refactoringEdits(params: unknown): Promise<IRefactoringResult> {
        const context = "antlr/getRefactoringEdits";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const request = AntlrLanguageServer.refactoringRequest(
            AntlrLanguageServer.requiredField(record, "request", context),
            context,
        );
        const result = await this.service.getRefactoringEdits(uri, request);
        const mapped: IRefactoringResult = {};
        if (result.edit) {
            mapped.edit = AntlrLanguageServer.mapWorkspaceEdit(result.edit);
        }

        if (result.reason !== undefined) {
            mapped.reason = result.reason;
        }

        if (result.warnings !== undefined) {
            mapped.warnings = [...result.warnings];
        }

        return mapped;
    }

    private async convertLegacyGrammar(params: unknown): Promise<IGrammarConversionResult> {
        const context = "antlr/convertLegacyGrammar";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const options: IGrammarConversionOptions = {};
        if (record.options !== undefined) {
            const optionRecord = AntlrLanguageServer.record(record.options, context);
            if (optionRecord.grammarName !== undefined) {
                options.grammarName = AntlrLanguageServer.requiredString(optionRecord.grammarName, context);
            }

            if (optionRecord.split !== undefined) {
                options.split = AntlrLanguageServer.requiredBoolean(optionRecord.split, context);
            }
        }

        return this.service.convertLegacyGrammar(uri, options);
    }

    private async leftRecursionPredicates(params: unknown): Promise<ILeftRecursionPredicate[]> {
        const context = "antlr/getLeftRecursionPredicates";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);

        return this.service.getLeftRecursionPredicates(uri);
    }

    private async precedenceTable(params: unknown): Promise<IPrecedenceTable | undefined> {
        const context = "antlr/getPrecedenceTable";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const position = AntlrLanguageServer.position(
            AntlrLanguageServer.requiredField(record, "position", context),
            context,
        );

        return this.service.getPrecedenceTable(uri, position);
    }

    private async improvements(params: unknown): Promise<IImprovement[]> {
        const context = "antlr/getImprovements";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const improvements = await this.service.getImprovements(uri);

        return improvements.map((improvement) => {
            if (!improvement.edit) {
                return improvement;
            }

            return {
                ...improvement,
                edit: AntlrLanguageServer.mapWorkspaceEdit(improvement.edit),
            };
        });
    }

    private async formatDocument(params: unknown, withRange: boolean): Promise<LspTextEdit[]> {
        const context = withRange ? "textDocument/rangeFormatting" : "textDocument/formatting";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.documentUri(record, context);
        const options = AntlrLanguageServer.formattingOptions(
            AntlrLanguageServer.requiredField(record, "options", context),
            context,
        );
        const edits = withRange
            ? await this.service.formatDocument(uri, options, AntlrLanguageServer.range(
                AntlrLanguageServer.requiredField(record, "range", context),
                context,
            ))
            : await this.service.formatDocument(uri, options);

        return AntlrLanguageServer.mapTextEdits(edits);
    }

    private async diagnostics(params: unknown, token: ICancellationToken): Promise<LspDocumentDiagnosticReport> {
        const context = "textDocument/diagnostic";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.documentUri(record, context);
        const diagnostics = await this.service.getDiagnostics(uri, token);

        return {
            kind: "full",
            items: diagnostics.map((diagnostic) => {
                return AntlrLanguageServer.mapDiagnostic(diagnostic);
            }),
        };
    }

    private async symbolInfo(params: unknown): Promise<ISymbolInfo | undefined> {
        const context = "antlr/getSymbolInfo";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const symbolName = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "symbolName", context),
            context,
        );

        return this.service.getSymbolInfo(uri, symbolName);
    }

    private async symbolAtPosition(params: unknown): Promise<ISymbolInfo | undefined> {
        const context = "antlr/getSymbolAtPosition";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.uriPosition(record, context);

        return this.service.getSymbolAtPosition(uri, position);
    }

    private async enclosingSymbol(params: unknown): Promise<ISymbolInfo | undefined> {
        const context = "antlr/getEnclosingSymbol";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.uriPosition(record, context);
        const ruleScope = AntlrLanguageServer.requiredBoolean(
            AntlrLanguageServer.requiredField(record, "ruleScope", context),
            context,
        );

        return this.service.getEnclosingSymbol(uri, position, ruleScope);
    }

    private async symbolOccurrences(params: unknown): Promise<ISymbolInfo[]> {
        const context = "antlr/getSymbolOccurrences";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const symbolName = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "symbolName", context),
            context,
        );

        return this.service.getSymbolOccurrences(uri, symbolName);
    }

    private async referenceCount(params: unknown): Promise<number> {
        const context = "antlr/getReferenceCount";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const symbolName = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "symbolName", context),
            context,
        );

        return this.service.getReferenceCount(uri, symbolName);
    }

    private async ruleAtPosition(params: unknown): Promise<IRuleAtPosition | undefined> {
        const context = "antlr/getRuleAtPosition";
        const record = AntlrLanguageServer.record(params, context);
        const { uri, position } = AntlrLanguageServer.uriPosition(record, context);

        return this.service.getRuleAtPosition(uri, position);
    }

    private async railroadDiagram(params: unknown): Promise<IRailroadDiagramResult> {
        const context = "antlr/getRailroadDiagram";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const rule = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "rule", context),
            context,
        );
        const options = AntlrLanguageServer.railroadOptions(record.options, context);

        return this.service.getRailroadDiagram(uri, rule, options);
    }

    private async actions(params: unknown): Promise<ISymbolInfo[]> {
        const context = "antlr/getActions";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const type = AntlrLanguageServer.codeActionType(record.type, context);

        return this.service.getActions(uri, type);
    }

    private async lexTestInput(params: unknown): Promise<ILexTestResult> {
        const context = "antlr/lexTestInput";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const input = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "input", context),
            context,
        );
        const actionFile = AntlrLanguageServer.optionalString(record.actionFile, context);

        return this.service.lexTestInput(uri, input, actionFile);
    }

    private async parseTestInput(params: unknown): Promise<IParseTestResult> {
        const context = "antlr/parseTestInput";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const input = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "input", context),
            context,
        );
        const startRule = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "startRule", context),
            context,
        );
        const actionFile = AntlrLanguageServer.optionalString(record.actionFile, context);

        return this.service.parseTestInput(uri, input, startRule, actionFile);
    }

    private async generateSentences(params: unknown): Promise<string[]> {
        const context = "antlr/generateSentences";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const rule = AntlrLanguageServer.requiredString(
            AntlrLanguageServer.requiredField(record, "rule", context),
            context,
        );
        const options = AntlrLanguageServer.sentenceOptions(record.options, context);
        const sentences: string[] = [];
        for await (const sentence of this.service.generateSentences(uri, rule, options)) {
            sentences.push(sentence);
        }

        return sentences;
    }

    private async generate(params: unknown, token: ICancellationToken): Promise<IGenerationResult> {
        const context = "antlr/generate";
        const record = AntlrLanguageServer.record(params, context);
        const uri = AntlrLanguageServer.uriField(record, context);
        const options = AntlrLanguageServer.generationOptions(record.options, context);
        const workDoneToken = AntlrLanguageServer.progressToken(record.workDoneToken, context);
        if (!this.service.generate) {
            throw new LspError(-32601, "Target code generation is not available.");
        }
        const generate = this.service.generate.bind(this.service);

        if (workDoneToken !== undefined) {
            this.reportProgress(workDoneToken, {
                kind: "begin",
                title: "Generating parser files",
            });
        }

        const progress: IProgressReporter | undefined = workDoneToken === undefined ? undefined : {
            report: (message: string): void => {
                this.reportProgress(workDoneToken, {
                    kind: "report",
                    message,
                });
            },
        };

        try {
            return await generate(uri, options, progress, token);
        } finally {
            if (workDoneToken !== undefined) {
                this.reportProgress(workDoneToken, { kind: "end" });
            }
        }
    }

    private reportProgress(token: number | string, value: unknown): void {
        const params: LspProgressParams = { token, value };
        this.connection.sendNotification("$/progress", params);
    }
}
