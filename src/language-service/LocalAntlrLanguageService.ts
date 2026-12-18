/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ATNSerializer } from "antlr4ng";

import {
    CodeActionType, DiagnosticType, GrammarType, IDefinition as IBackendDefinition, IDiagnosticEntry,
    IFormattingOptions, ILexicalRange, ISentenceGenerationOptions, ISymbolInfo as IBackendSymbolInfo, SymbolKind,
} from "../types.js";
import { AntlrFacade } from "../backend/facade.js";
import type { IInterpreterData } from "../backend/InterpreterDataReader.js";
import type { IAntlrLanguageService } from "./api/IAntlrLanguageService.js";
import {
    AnalysisState, DiagnosticSeverity, IAnalysisChangedEvent, IAnalysisSnapshot, IAntlrSettings, IATNGraphData,
    ICancellationToken, ICompletionItem, IDefinition, IDiagnostic, IDiagnosticsChangedEvent, IEvent,
    IGenerationOptions, IGenerationResult, IGrammarInfo, IInitializeParams, IInitializeResult, IInterpreterDataSnapshot,
    ILexTestResult, ILocation, IParseTestResult, IPosition, IProgressReporter, IRailroadDiagramOptions,
    IRailroadDiagramResult, IRange, IRuleAtPosition, IRuleInfo, ISymbolInfo, ITextDocumentContentChange,
    ITextDocumentIdentifier, ITextDocumentItem, ITextEdit, ITokenInfo, IVersionedTextDocumentIdentifier,
    IVocabularyInfo, IWorkspaceEdit,
} from "./api/types.js";
import type { IRRDDiagramNode } from "../webview-scripts/types.js";
import { EventEmitter } from "./workspace/EventEmitter.js";
import { DocumentStore } from "./workspace/DocumentStore.js";
import { positionAt, rangeOffset } from "./workspace/ls-utilities.js";

/**
 * In-process implementation of the language service, wrapping the existing AntlrFacade backend.
 *
 * Positions are converted between the backend's 1-based rows / 0-based columns and the 0-based LSP positions
 * used by the API.
 */
export class LocalAntlrLanguageService implements IAntlrLanguageService {
    private static readonly analysisDebounce = 300;
    private static readonly allActionTypes: CodeActionType[] = [
        CodeActionType.GlobalNamed,
        CodeActionType.LocalNamed,
        CodeActionType.ParserAction,
        CodeActionType.LexerAction,
        CodeActionType.ParserPredicate,
        CodeActionType.LexerPredicate,
    ];

    private readonly documentStore = new DocumentStore();
    private readonly diagnosticsEmitter = new EventEmitter<IDiagnosticsChangedEvent>();
    private readonly analysisEmitter = new EventEmitter<IAnalysisChangedEvent>();
    private readonly changeTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly autoLoadedPaths = new Set<string>();

    private facade: AntlrFacade;
    private baseDir: string;
    private importDir = "";
    private disposed = false;

    public constructor() {
        this.baseDir = process.cwd();
        this.facade = new AntlrFacade(this.importDir, this.baseDir);
    }

    public static initialize(): void {
        AntlrFacade.initialize();
    }

    public get onDidChangeDiagnostics(): IEvent<IDiagnosticsChangedEvent> {
        return this.diagnosticsEmitter.event;
    }

    public get onDidChangeAnalysis(): IEvent<IAnalysisChangedEvent> {
        return this.analysisEmitter.event;
    }

    public initialize(params: IInitializeParams): Promise<IInitializeResult> {
        const options = params.initializationOptions;
        if (options?.baseDir) {
            this.baseDir = path.resolve(options.baseDir);
        }

        if (options?.importDir !== undefined) {
            this.importDir = options.importDir;
        }

        if (this.facade.getSelfDiagnostics().contextCount === 0) {
            this.facade = new AntlrFacade(this.importDir, this.baseDir);
        } else {
            this.facade.setImportDir(this.importDir);
        }

        AntlrFacade.initialize();

        return Promise.resolve({ capabilities: { generation: true } });
    }

    public configure(settings: IAntlrSettings): void {
        if (settings.importDir !== undefined) {
            this.importDir = settings.importDir;
            this.facade.setImportDir(this.importDir);
        }
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;

        for (const timer of this.changeTimers.values()) {
            clearTimeout(timer);
        }
        this.changeTimers.clear();

        for (const document of this.documentStore.all()) {
            this.facade.releaseGrammar(this.pathFor(document.uri));
        }
        for (const filePath of this.autoLoadedPaths) {
            this.facade.releaseGrammar(filePath);
        }
        this.autoLoadedPaths.clear();
        this.documentStore.clear();

        this.diagnosticsEmitter.dispose();
        this.analysisEmitter.dispose();
    }

    public didOpen(document: ITextDocumentItem): void {
        this.documentStore.open(document);
        const filePath = this.pathFor(document.uri);
        this.facade.loadGrammar(filePath, document.text);
        this.fireAnalysis(document.uri, document.version);
        this.fireDiagnostics(document.uri, document.version);
    }

    public didChange(document: IVersionedTextDocumentIdentifier,
        changes: ITextDocumentContentChange[]): void {
        const updated = this.documentStore.change(document, changes);
        const filePath = this.pathFor(document.uri);
        this.facade.setText(filePath, updated.text);
        this.scheduleReparse(document.uri, filePath, document.version);
    }

    public didClose(document: ITextDocumentIdentifier): void {
        const timer = this.changeTimers.get(document.uri);
        if (timer) {
            clearTimeout(timer);
            this.changeTimers.delete(document.uri);
        }

        const filePath = this.pathFor(document.uri);
        this.facade.releaseGrammar(filePath);

        if (this.autoLoadedPaths.delete(filePath)) {
            this.facade.releaseGrammar(filePath);
        }

        this.documentStore.close(document.uri);
        this.diagnosticsEmitter.fire({ uri: document.uri, diagnostics: [] });
        this.analysisEmitter.fire({ uri: document.uri, state: "degraded" });
    }

    public getDiagnostics(uri: string, token?: ICancellationToken): Promise<IDiagnostic[]> {
        this.throwIfCancelled(token);

        return Promise.resolve(this.collectDiagnostics(uri));
    }

    public getGrammarInfo(uri: string, token?: ICancellationToken): Promise<IGrammarInfo> {
        this.throwIfCancelled(token);

        return Promise.resolve(this.buildGrammarInfo(uri));
    }

    public getDependencies(uri: string): Promise<string[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        return Promise.resolve(this.facade.getDependencies(filePath).map((dependency) => {
            return this.uriFor(dependency);
        }));
    }

    public getAnalysisSnapshot(uri: string, token?: ICancellationToken): Promise<IAnalysisSnapshot> {
        this.throwIfCancelled(token);

        const version = this.documentStore.get(uri)?.version;
        const grammarInfo = this.buildGrammarInfo(uri);
        const diagnostics = this.collectDiagnostics(uri);
        const state: AnalysisState = diagnostics.some((entry) => {
            return entry.severity === DiagnosticSeverity.Error;
        }) ? "degraded" : "valid";

        const snapshot: IAnalysisSnapshot = { uri, state, grammarInfo, diagnostics };
        if (version !== undefined) {
            snapshot.version = version;
        }

        const filePath = this.ensureLoaded(uri);
        if (filePath) {
            const context = this.facade.getContext(filePath);
            const [lexerData, parserData] = context.interpreterData;
            if (lexerData) {
                snapshot.lexer = this.mapInterpreterData(lexerData);
            }
            if (parserData) {
                snapshot.parser = this.mapInterpreterData(parserData);
            }
        }

        return Promise.resolve(snapshot);
    }

    public getDocumentSymbols(uri: string): Promise<ISymbolInfo[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        return Promise.resolve(this.facade.listTopLevelSymbols(filePath, false).map((symbol) => {
            return this.mapSymbol(symbol);
        }));
    }

    public getSymbolInfo(uri: string, symbolName: string): Promise<ISymbolInfo | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        const info = this.facade.infoForSymbol(filePath, symbolName);

        return Promise.resolve(info ? this.mapSymbol(info) : undefined);
    }

    public getSymbolAtPosition(uri: string, position: IPosition): Promise<ISymbolInfo | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        const info = this.facade.symbolInfoAtPosition(filePath, position.character, position.line + 1, true);

        return Promise.resolve(info ? this.mapSymbol(info) : undefined);
    }

    public getEnclosingSymbol(uri: string, position: IPosition,
        ruleScope: boolean): Promise<ISymbolInfo | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        const info = this.facade.enclosingSymbolAtPosition(filePath, position.character, position.line + 1,
            ruleScope);

        return Promise.resolve(info ? this.mapSymbol(info) : undefined);
    }

    public getDefinition(uri: string, position: IPosition): Promise<ILocation | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        const info = this.facade.symbolInfoAtPosition(filePath, position.character, position.line + 1, true);
        if (!info?.definition) {
            return Promise.resolve(undefined);
        }

        return Promise.resolve({
            uri: this.uriFor(info.source),
            range: this.mapRange(info.definition.range),
        });
    }

    public getReferences(uri: string, position: IPosition): Promise<ILocation[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        const info = this.facade.symbolInfoAtPosition(filePath, position.character, position.line + 1, false);
        if (!info) {
            return Promise.resolve([]);
        }

        const occurrences = this.facade.getSymbolOccurrences(filePath, info.name);
        const result: ILocation[] = [];
        for (const occurrence of occurrences) {
            if (!occurrence.definition) {
                continue;
            }

            const range = this.mapRange(occurrence.definition.range);
            result.push({
                uri: this.uriFor(occurrence.source),
                range: {
                    start: range.start,
                    end: { line: range.start.line, character: range.start.character + info.name.length },
                },
            });
        }

        return Promise.resolve(result);
    }

    public getSymbolOccurrences(uri: string, symbolName: string): Promise<ISymbolInfo[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        return Promise.resolve(this.facade.getSymbolOccurrences(filePath, symbolName).map((symbol) => {
            return this.mapSymbol(symbol);
        }));
    }

    public getReferenceCount(uri: string, symbolName: string): Promise<number> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(0);
        }

        return Promise.resolve(this.facade.countReferences(filePath, symbolName));
    }

    public getCompletion(uri: string, position: IPosition): Promise<ICompletionItem[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        return this.facade.getCodeCompletionCandidates(filePath, position.character, position.line + 1)
            .then((candidates) => {
                return candidates.map((candidate) => {
                    const item: ICompletionItem = {
                        label: candidate.name,
                        kind: candidate.kind,
                    };
                    if (candidate.description !== undefined) {
                        item.description = candidate.description;
                    }

                    return item;
                });
            });
    }

    public getRenameEdits(uri: string, position: IPosition, newName: string): Promise<IWorkspaceEdit | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        const info = this.facade.symbolInfoAtPosition(filePath, position.character, position.line + 1, false);
        if (!info) {
            return Promise.resolve(undefined);
        }

        const changes: Record<string, ITextEdit[]> = {};
        const occurrences = this.facade.getSymbolOccurrences(filePath, info.name);
        for (const occurrence of occurrences) {
            if (!occurrence.definition) {
                continue;
            }

            const range = this.mapRange(occurrence.definition.range);
            const occurrenceUri = this.uriFor(occurrence.source);
            changes[occurrenceUri] ??= [];
            changes[occurrenceUri].push({
                range: {
                    start: range.start,
                    end: { line: range.start.line, character: range.start.character + info.name.length },
                },
                newText: newName,
            });
        }

        return Promise.resolve({ changes });
    }

    public formatDocument(uri: string, options: IFormattingOptions, range?: IRange): Promise<ITextEdit[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        const text = this.documentStore.get(uri)?.text ?? this.readFile(filePath) ?? "";
        const [startOffset, stopOffset] = range ? rangeOffset(text, range) : [0, text.length];
        const [newText, newStart, newStop] = this.facade.formatGrammar(filePath, options, startOffset, stopOffset);
        if (newStart < 0 || newStop < 0) {
            return Promise.resolve([]);
        }

        return Promise.resolve([{
            range: {
                start: positionAt(text, newStart),
                end: positionAt(text, Math.min(newStop + 1, text.length)),
            },
            newText,
        }]);
    }

    public getRuleAtPosition(uri: string, position: IPosition): Promise<IRuleAtPosition | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        const [name, index] = this.facade.ruleFromPosition(filePath, position.character, position.line + 1);
        if (name === undefined) {
            return Promise.resolve(undefined);
        }

        const result: IRuleAtPosition = { name };
        if (index !== undefined) {
            result.index = index;
        }

        return Promise.resolve(result);
    }

    public getRailroadDiagram(uri: string, rule: string,
        options: IRailroadDiagramOptions): Promise<IRailroadDiagramResult> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve({ diagram: this.emptyDiagram(), wrapped: false });
        }

        const strip = new RegExp(options.stripNamePart ?? "");
        const wrapAfter = options.wrapAfter ?? 0;
        const [diagram, wrapped] = this.facade.getRRDScript(filePath, rule, strip, wrapAfter);

        return Promise.resolve({ diagram, wrapped });
    }

    public getATNGraph(uri: string, rule: string): Promise<IATNGraphData | undefined> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve(undefined);
        }

        return Promise.resolve(this.facade.getATNGraph(filePath, rule));
    }

    public getActions(uri: string, type?: CodeActionType): Promise<ISymbolInfo[]> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve([]);
        }

        const result: ISymbolInfo[] = [];
        const types = type === undefined ? LocalAntlrLanguageService.allActionTypes : [type];
        for (const actionType of types) {
            const actions = this.facade.listActions(filePath, actionType);
            result.push(...actions.map((action) => {
                return this.mapSymbol(action);
            }));
        }

        return Promise.resolve(result);
    }

    public lexTestInput(uri: string, input: string, actionFile?: string): Promise<ILexTestResult> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve({ tokenNames: [], error: `Grammar not available: ${uri}` });
        }

        const [tokenNames, error] = this.facade.lexTestInput(filePath, input, actionFile);

        return Promise.resolve({ tokenNames, error });
    }

    public parseTestInput(uri: string, input: string, startRule: string,
        actionFile?: string): Promise<IParseTestResult> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return Promise.resolve({ errors: [`Grammar not available: ${uri}`] });
        }

        return Promise.resolve({ errors: this.facade.parseTestInput(filePath, input, startRule, actionFile) });
    }

    public generateSentences(uri: string, rule: string, options: ISentenceGenerationOptions): AsyncIterable<string> {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            throw new Error(`Grammar not available: ${uri}`);
        }

        const sentences: string[] = [];
        let errorMessage: string | undefined;
        this.facade.generateSentence(filePath, rule, options, (sentence, _index, isError) => {
            if (isError) {
                errorMessage ??= sentence;

                return;
            }

            sentences.push(sentence);
        });

        if (errorMessage !== undefined) {
            throw new Error(errorMessage);
        }

        return this.createSentenceIterable(sentences);
    }

    public async generate(uri: string, options: IGenerationOptions, progress?: IProgressReporter,
        token?: ICancellationToken): Promise<IGenerationResult> {
        this.throwIfCancelled(token);
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            throw new Error(`Grammar not available: ${uri}`);
        }

        progress?.report("Generating parser files...");
        const affectedFiles = await this.facade.generate(filePath, options);
        this.throwIfCancelled(token);
        progress?.report("Generation finished.");

        for (const document of this.documentStore.all()) {
            this.fireDiagnostics(document.uri, document.version);
            this.fireAnalysis(document.uri, document.version);
        }

        return {
            affectedFiles: affectedFiles.map((file) => {
                return this.uriFor(file);
            }),
        };
    }

    private scheduleReparse(uri: string, filePath: string, version: number): void {
        const existing = this.changeTimers.get(uri);
        if (existing) {
            clearTimeout(existing);
        }

        const timer = setTimeout(() => {
            this.changeTimers.delete(uri);
            if (!this.documentStore.has(uri)) {
                return;
            }

            this.facade.reparse(filePath);
            this.fireAnalysis(uri, version);
            this.fireDiagnostics(uri, version);
        }, LocalAntlrLanguageService.analysisDebounce);

        this.changeTimers.set(uri, timer);
    }

    private fireAnalysis(uri: string, version?: number): void {
        const filePath = this.ensureLoaded(uri);
        const state: AnalysisState = filePath && !this.facade.hasErrors(filePath) ? "valid" : "degraded";
        const event: IAnalysisChangedEvent = { uri, state };
        if (version !== undefined) {
            event.version = version;
        }

        this.analysisEmitter.fire(event);
    }

    private fireDiagnostics(uri: string, version?: number): void {
        const event: IDiagnosticsChangedEvent = { uri, diagnostics: this.collectDiagnostics(uri) };
        if (version !== undefined) {
            event.version = version;
        }

        this.diagnosticsEmitter.fire(event);
    }

    private collectDiagnostics(uri: string): IDiagnostic[] {
        const filePath = this.ensureLoaded(uri);
        if (!filePath) {
            return [];
        }

        const context = this.facade.getContext(filePath);

        return context.getDiagnostics().map((entry) => {
            return this.mapDiagnostic(entry);
        });
    }

    private mapDiagnostic(entry: IDiagnosticEntry): IDiagnostic {
        return {
            range: this.mapRange(entry.range),
            severity: this.mapSeverity(entry.type),
            message: entry.message,
            source: "antlr-ng",
        };
    }

    private mapSeverity(type: DiagnosticType): DiagnosticSeverity {
        switch (type) {
            case DiagnosticType.Error: {
                return DiagnosticSeverity.Error;
            }

            case DiagnosticType.Warning: {
                return DiagnosticSeverity.Warning;
            }

            case DiagnosticType.Info: {
                return DiagnosticSeverity.Information;
            }

            default: {
                return DiagnosticSeverity.Hint;
            }
        }
    }

    private buildGrammarInfo(uri: string): IGrammarInfo {
        const filePath = this.pathFor(uri);
        const name = path.basename(filePath, path.extname(filePath));
        const info: IGrammarInfo = {
            type: GrammarType.Unknown,
            name,
            uri,
            imports: [],
            dependencies: [],
            rules: [],
            tokens: [],
            channels: [],
            modes: [],
            actions: [],
            unreferencedRules: [],
        };

        const loadedPath = this.ensureLoaded(uri);
        if (!loadedPath) {
            return info;
        }

        const context = this.facade.getContext(loadedPath);
        const details = this.facade.getContextDetails(loadedPath);
        info.type = details.type;
        info.name = context.sourceId;
        info.imports = [...details.imports];
        info.dependencies = this.facade.getDependencies(loadedPath).map((dependency) => {
            return this.uriFor(dependency);
        });
        info.unreferencedRules = [...details.unreferencedRules];

        const topLevelSymbols = this.facade.listTopLevelSymbols(loadedPath, false);
        const parserRuleNames = this.facade.getRuleList(loadedPath) ?? [];
        if (parserRuleNames.length > 0) {
            parserRuleNames.forEach((ruleName, index) => {
                info.rules.push({ name: ruleName, kind: SymbolKind.ParserRule, index });
            });
        } else {
            for (const symbol of topLevelSymbols) {
                if (symbol.kind === SymbolKind.ParserRule) {
                    info.rules.push({ name: symbol.name, kind: symbol.kind });
                }
            }
        }

        for (const symbol of topLevelSymbols) {
            if (symbol.kind === SymbolKind.LexerRule || symbol.kind === SymbolKind.FragmentLexerToken) {
                const rule: IRuleInfo = {
                    name: symbol.name,
                    kind: symbol.kind,
                    fragment: symbol.kind === SymbolKind.FragmentLexerToken,
                };
                info.rules.push(rule);
            }
        }

        const vocabulary = context.getVocabulary();
        if (vocabulary) {
            const vocabularyInfo: IVocabularyInfo = {
                literalNames: vocabulary.getLiteralNames(),
                symbolicNames: vocabulary.getSymbolicNames(),
                maxTokenType: vocabulary.maxTokenType,
            };
            info.vocabulary = vocabularyInfo;

            for (let i = 0; i <= vocabularyInfo.maxTokenType; ++i) {
                const symbolic = vocabularyInfo.symbolicNames[i] ?? null;
                const literal = vocabularyInfo.literalNames[i] ?? null;
                if (!symbolic && !literal) {
                    continue;
                }

                const tokenName = symbolic ?? literal ?? String(i);
                const token: ITokenInfo = { name: tokenName, type: i };
                if (literal) {
                    token.literal = literal;
                }

                const lookupName = symbolic ?? (literal ? literal.slice(1, -1) : tokenName);
                const symbolInfo = this.facade.infoForSymbol(loadedPath, lookupName);
                if (symbolInfo?.definition) {
                    token.definition = this.mapDefinition(symbolInfo.definition);
                }

                info.tokens.push(token);
            }
        }

        info.channels = [...(this.facade.getChannels(loadedPath) ?? [])];
        info.modes = [...(this.facade.getModes(loadedPath) ?? [])];
        for (const actionType of LocalAntlrLanguageService.allActionTypes) {
            const actions = this.facade.listActions(loadedPath, actionType);
            info.actions.push(...actions.map((action) => {
                return this.mapSymbol(action);
            }));
        }

        return info;
    }

    private mapSymbol(info: IBackendSymbolInfo): ISymbolInfo {
        const result: ISymbolInfo = {
            kind: info.kind,
            name: info.name,
            uri: this.uriFor(info.source),
        };

        if (info.definition) {
            result.definition = this.mapDefinition(info.definition);
        }

        if (info.description !== undefined) {
            result.description = info.description;
        }

        return result;
    }

    private mapDefinition(definition: IBackendDefinition): IDefinition {
        const range = this.mapRange(definition.range);

        // The backend reports the position of the last character, while the service API uses exclusive end
        // positions.
        range.end = { line: range.end.line, character: range.end.character + 1 };

        return {
            text: definition.text,
            range,
        };
    }

    private mapRange(range: ILexicalRange): IRange {
        return {
            start: this.mapPosition(range.start),
            end: this.mapPosition(range.end),
        };
    }

    private mapPosition(position: { row: number; column: number; }): IPosition {
        return {
            line: Math.max(position.row - 1, 0),
            character: position.column,
        };
    }

    private mapInterpreterData(data: IInterpreterData): IInterpreterDataSnapshot {
        return {
            literalNames: data.vocabulary.getLiteralNames(),
            symbolicNames: data.vocabulary.getSymbolicNames(),
            ruleNames: [...data.ruleNames],
            channels: [...data.channels],
            modes: [...data.modes],
            serializedATN: ATNSerializer.getSerialized(data.atn),
        };
    }

    private ensureLoaded(uri: string): string | undefined {
        const filePath = this.pathFor(uri);
        if (this.facade.hasGrammar(filePath)) {
            return filePath;
        }

        const text = this.documentStore.get(uri)?.text ?? this.readFile(filePath);
        if (text === undefined) {
            return undefined;
        }

        this.facade.loadGrammar(filePath, text);
        this.autoLoadedPaths.add(filePath);

        return filePath;
    }

    private readFile(filePath: string): string | undefined {
        try {
            return fs.readFileSync(filePath, "utf8");
        } catch {
            return undefined;
        }
    }

    private pathFor(uri: string): string {
        if (uri.startsWith("file:")) {
            return fileURLToPath(uri);
        }

        return path.resolve(this.baseDir, uri);
    }

    private uriFor(fileName: string): string {
        return pathToFileURL(path.resolve(this.baseDir, fileName)).toString();
    }

    private throwIfCancelled(token?: ICancellationToken): void {
        if (token?.isCancellationRequested) {
            throw new Error("Request cancelled");
        }
    }

    private emptyDiagram(): IRRDDiagramNode {
        return {
            kind: "diagram",
            complex: true,
            item: { kind: "comment", text: "<empty alt>", cls: "rrd-warning" },
        };
    }

    private createSentenceIterable(sentences: string[]): AsyncIterable<string> {
        return {
            [Symbol.asyncIterator]: (): AsyncIterator<string> => {
                let index = 0;

                return {
                    next: (): Promise<IteratorResult<string>> => {
                        if (index < sentences.length) {
                            const value = sentences[index++];

                            return Promise.resolve({ value, done: false });
                        }

                        return Promise.resolve({ value: undefined, done: true });
                    },
                };
            },
        };
    }
}
