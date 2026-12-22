/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";

import { describe, expect, it, vi } from "vitest";

import { GrammarBackend } from "../../src/backend/GrammarBackend.js";
import type { IAntlrLanguageService } from "../../src/language-service/api/index.js";
import {
    CodeActionKind, CodeActionType, DiagnosticSeverity, GrammarType, IAnalysisChangedEvent, ICancellationToken,
    ICompletionItem, IDiagnostic, IDiagnosticsChangedEvent, IGenerationOptions, IGrammarInfo, IProgressReporter,
    IRailroadDiagramResult, IRange, ISentenceGenerationOptions, ISymbolInfo, ITextEdit, IWorkspaceEdit, SymbolKind,
} from "../../src/language-service/api/index.js";
import { LocalAntlrLanguageService } from "../../src/language-service/LocalAntlrLanguageService.js";
import { AntlrLanguageServer } from "../../src/language-service/lsp/AntlrLanguageServer.js";
import { LspError } from "../../src/language-service/lsp/LspError.js";
import type {
    ILspMessageConnection, LspCompletionItem, LspDocumentSymbol, LspInitializeResult, LspLocation,
    LspNotificationHandler, LspRequestHandler, LspResponseMessage,
} from "../../src/language-service/lsp/LspTypes.js";
import {
    LspCompletionItemKind, LspSymbolKind, LspTextDocumentSyncKind,
} from "../../src/language-service/lsp/LspTypes.js";
import { CancellationToken } from "../../src/language-service/workspace/CancellationToken.js";
import { EventEmitter } from "../../src/language-service/workspace/EventEmitter.js";

interface ITestConnection extends ILspMessageConnection {
    notifications: Array<{ method: string; params?: unknown; }>;
    request(method: string, params?: unknown, token?: ICancellationToken): Promise<unknown>;
    notify(method: string, params?: unknown): unknown;
}

const resolved = <T>(value: T): Promise<T> => {
    return Promise.resolve(value);
};

const uri = "file:///workspace/Test.g4";
const range: IRange = {
    start: { line: 2, character: 4 },
    end: { line: 2, character: 8 },
};
const definitionRange: IRange = {
    start: { line: 1, character: 0 },
    end: { line: 1, character: 12 },
};
const symbolInfo: ISymbolInfo = {
    kind: SymbolKind.ParserRule,
    name: "rule",
    uri,
    description: "A parser rule",
    definition: {
        text: "rule: A;",
        range: definitionRange,
    },
};
const actionInfo: ISymbolInfo = {
    kind: SymbolKind.GlobalNamedAction,
    name: "@members",
    uri,
    description: "Named action",
};
const diagnostic: IDiagnostic = {
    range,
    severity: DiagnosticSeverity.Warning,
    message: "Implicit token",
    code: "W1",
    source: "antlr-ng",
};
const grammarInfo: IGrammarInfo = {
    type: GrammarType.Parser,
    name: "Test",
    uri,
    imports: ["Lib"],
    dependencies: ["file:///workspace/Lib.g4"],
    rules: [{
        name: "rule",
        kind: SymbolKind.ParserRule,
        index: 0,
        definition: { text: "rule: A;", range: definitionRange },
    }],
    tokens: [{ name: "A", type: 1, literal: "'a'", definition: { text: "A: 'a';", range: definitionRange } }],
    channels: ["DEFAULT_TOKEN_CHANNEL"],
    modes: ["DEFAULT_MODE"],
    actions: [actionInfo],
    vocabulary: {
        literalNames: [null, "'a'"],
        symbolicNames: ["", "A"],
        maxTokenType: 1,
    },
    unreferencedRules: [],
};
const snapshot = {
    uri,
    version: 1,
    state: "valid" as const,
    grammarInfo,
    diagnostics: [diagnostic],
    lexer: {
        literalNames: [null],
        symbolicNames: [""],
        ruleNames: ["A"],
        channels: ["DEFAULT_TOKEN_CHANNEL"],
        modes: ["DEFAULT_MODE"],
        serializedATN: [1, 2, 3],
        predicates: [],
    },
    parser: {
        literalNames: [null],
        symbolicNames: [""],
        ruleNames: ["rule"],
        channels: [],
        modes: [],
        serializedATN: [4, 5, 6],
        predicates: [],
    },
};

const createConnection = (): ITestConnection => {
    const requestHandlers = new Map<string, LspRequestHandler>();
    const notificationHandlers = new Map<string, LspNotificationHandler>();
    const notifications: Array<{ method: string; params?: unknown; }> = [];

    return {
        notifications,
        onRequest: (method, handler) => {
            requestHandlers.set(method, handler);
        },
        onNotification: (method, handler) => {
            notificationHandlers.set(method, handler);
        },
        sendNotification: (method, params) => {
            notifications.push(params === undefined ? { method } : { method, params });
        },
        request: (method, params, token) => {
            const handler = requestHandlers.get(method);
            if (!handler) {
                return Promise.reject(new Error(`No handler for ${method}`));
            }

            try {
                return Promise.resolve(handler(params, token ?? new CancellationToken()));
            } catch (error: unknown) {
                return Promise.reject(error instanceof Error ? error : new Error(String(error)));
            }
        },
        notify: (method, params) => {
            const handler = notificationHandlers.get(method);

            return handler?.(params);
        },
    };
};

const createService = (includeGenerate = true) => {
    const diagnosticsEmitter = new EventEmitter<IDiagnosticsChangedEvent>();
    const analysisEmitter = new EventEmitter<IAnalysisChangedEvent>();
    const service = {
        onDidChangeDiagnostics: diagnosticsEmitter.event,
        onDidChangeAnalysis: analysisEmitter.event,
        initialize: vi.fn(() => {
            return resolved({ capabilities: { generation: true } });
        }),
        configure: vi.fn(),
        dispose: vi.fn(),
        didOpen: vi.fn(),
        didChange: vi.fn(),
        didClose: vi.fn(),
        getDiagnostics: vi.fn(() => {
            return resolved([diagnostic]);
        }),
        getGrammarInfo: vi.fn(() => {
            return resolved(grammarInfo);
        }),
        getDependencies: vi.fn(() => {
            return resolved(["file:///workspace/Lib.g4"]);
        }),
        getAnalysisSnapshot: vi.fn(() => {
            return resolved(snapshot);
        }),
        getFreshAnalysisSnapshot: vi.fn(() => {
            return resolved(snapshot);
        }),
        getDocumentSymbols: vi.fn(() => {
            return resolved([symbolInfo]);
        }),
        getSymbolInfo: vi.fn(() => {
            return resolved(symbolInfo);
        }),
        getSymbolAtPosition: vi.fn<IAntlrLanguageService["getSymbolAtPosition"]>(() => {
            return resolved(symbolInfo);
        }),
        getEnclosingSymbol: vi.fn<IAntlrLanguageService["getEnclosingSymbol"]>(() => {
            return resolved(symbolInfo);
        }),
        getDefinition: vi.fn<IAntlrLanguageService["getDefinition"]>(() => {
            return resolved({ uri, range: definitionRange });
        }),
        getReferences: vi.fn(() => {
            return resolved([{ uri, range: definitionRange }]);
        }),
        getSymbolOccurrences: vi.fn(() => {
            return resolved([symbolInfo]);
        }),
        getReferenceCount: vi.fn(() => {
            return resolved(3);
        }),
        getCompletion: vi.fn<IAntlrLanguageService["getCompletion"]>(() => {
            return resolved([{ label: "rule", kind: SymbolKind.ParserRule, description: "A parser rule" }]);
        }),
        getRenameEdits: vi.fn<IAntlrLanguageService["getRenameEdits"]>(() => {
            return resolved({ changes: { [uri]: [{ range, newText: "renamed" }] } });
        }),
        getCodeActions: vi.fn<IAntlrLanguageService["getCodeActions"]>(() => {
            return resolved([
                {
                    title: "Extract rule",
                    kind: CodeActionKind.RefactorExtract,
                    command: {
                        title: "Extract rule",
                        command: "antlr.refactor.extractRule",
                        arguments: [{ uri }],
                    },
                },
                {
                    title: "Inline rule 'rule'",
                    kind: CodeActionKind.RefactorInline,
                    edit: { changes: { [uri]: [{ range, newText: "(A)" }] } },
                },
                {
                    title: "Left factor alternatives",
                    kind: CodeActionKind.RefactorRewrite,
                    disabled: { reason: "The block has local options or actions." },
                },
            ]);
        }),
        getRefactoringEdits: vi.fn<IAntlrLanguageService["getRefactoringEdits"]>(() => {
            return resolved({ edit: { changes: { [uri]: [{ range, newText: "extracted" }] } } });
        }),
        convertLegacyGrammar: vi.fn<IAntlrLanguageService["convertLegacyGrammar"]>(() => {
            return resolved({
                text: "grammar Test;\n",
                grammarType: GrammarType.Combined,
                report: [{ severity: "info", line: 1, title: "Converted", detail: "Converted grammar." }],
            });
        }),
        getImprovements: vi.fn<IAntlrLanguageService["getImprovements"]>(() => {
            return resolved([{
                id: "leftFactor:rule@1.0",
                range,
                title: "Left factor alternatives",
                description: "The alternatives share the prefix \"a b\".",
                edit: { changes: { [uri]: [{ range, newText: "(A)" }] } },
            }]);
        }),
        getLeftRecursionPredicates: vi.fn<IAntlrLanguageService["getLeftRecursionPredicates"]>(() => {
            return resolved([{ range, predicate: "precpred(_ctx, 3)" }]);
        }),
        getPrecedenceTable: vi.fn<IAntlrLanguageService["getPrecedenceTable"]>(() => {
            return resolved({
                ruleName: "expr",
                range,
                operators: [{ operator: "PLUS", arity: "infix", associativity: "left", level: 1 }],
                primary: "INT",
                directlyLeftRecursive: true,
            });
        }),
        formatDocument: vi.fn(() => {
            return resolved([{ range, newText: "formatted" }]);
        }),
        getRuleAtPosition: vi.fn(() => {
            return resolved({ name: "rule", index: 0 });
        }),
        getRailroadDiagram: vi.fn(() => {
            return resolved<IRailroadDiagramResult>({
                diagram: {
                    kind: "diagram",
                    complex: false,
                    item: { kind: "terminal", text: "x" },
                },
                wrapped: false,
            });
        }),
        getActions: vi.fn(() => {
            return resolved([actionInfo]);
        }),
        lexTestInput: vi.fn(() => {
            return resolved({ tokenNames: ["A", "EOF"], error: "" });
        }),
        parseTestInput: vi.fn(() => {
            return resolved({ errors: ["parse error"] });
        }),
        generateSentences: vi.fn((): AsyncIterable<string> => {
            const sentences = ["one", "two"];

            return {
                [Symbol.asyncIterator]: (): AsyncIterator<string> => {
                    let index = 0;

                    return {
                        next: (): Promise<IteratorResult<string>> => {
                            if (index < sentences.length) {
                                return resolved<IteratorResult<string>>({
                                    value: sentences[index++],
                                    done: false,
                                });
                            }

                            return resolved<IteratorResult<string>>({ value: undefined, done: true });
                        },
                    };
                },
            };
        }),
        ...(includeGenerate ? {
            generate: vi.fn((targetUri: string, _options: IGenerationOptions, progress?: IProgressReporter,
                _token?: ICancellationToken) => {
                progress?.report("Generating parser files...");

                return resolved({ affectedFiles: [targetUri] });
            }),
        } : {}),
    } satisfies IAntlrLanguageService;

    return { service, diagnosticsEmitter, analysisEmitter };
};

const connectFrames = (output: PassThrough): unknown[] => {
    const messages: unknown[] = [];
    let buffer: Buffer = Buffer.alloc(0);
    output.on("data", (chunk: Buffer | string) => {
        const data = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
        buffer = buffer.length === 0 ? data : Buffer.concat([buffer, data]);

        while (buffer.length > 0) {
            const headerEnd = buffer.indexOf("\r\n\r\n");
            if (headerEnd < 0) {
                return;
            }

            const header = buffer.subarray(0, headerEnd).toString("ascii");
            const match = /Content-Length:\s*(\d+)/i.exec(header);
            if (!match) {
                return;
            }

            const bodyStart = headerEnd + 4;
            const messageEnd = bodyStart + Number.parseInt(match[1], 10);
            if (buffer.length < messageEnd) {
                return;
            }

            messages.push(JSON.parse(buffer.subarray(bodyStart, messageEnd).toString("utf8")));
            buffer = buffer.subarray(messageEnd);
        }
    });

    return messages;
};

const encodeFrame = (message: unknown): Buffer => {
    const body = Buffer.from(JSON.stringify(message), "utf8");

    return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "ascii"), body]);
};

describe("AntlrLanguageServer", () => {
    it("Initializes capabilities and maps document synchronization", async () => {
        const connection = createConnection();
        const { service } = createService();
        const server = new AntlrLanguageServer(service, connection);
        const rootUri = pathToFileURL(process.cwd()).toString();

        const initResult = await connection.request("initialize", {
            rootUri,
            rootPath: "/fallback",
            initializationOptions: { importDir: "imports" },
        }) as LspInitializeResult;
        expect(service.initialize).toHaveBeenCalledWith({
            rootUri,
            initializationOptions: {
                baseDir: process.cwd(),
                importDir: "imports",
            },
        });
        expect(initResult.serverInfo).toEqual({ name: "antlr-ng-language-server" });
        expect(initResult.capabilities).toMatchObject({
            textDocumentSync: {
                openClose: true,
                change: LspTextDocumentSyncKind.Incremental,
            },
            documentSymbolProvider: true,
            definitionProvider: true,
            referencesProvider: true,
            completionProvider: { resolveProvider: false },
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
                antlr: { generation: true },
            },
        });

        await connection.request("initialize", { rootPath: "/workspace" });
        expect(service.initialize).toHaveBeenLastCalledWith({
            initializationOptions: { baseDir: "/workspace" },
        });

        await connection.request("initialize", {
            rootUri: "https://example.com/Test.g4",
            rootPath: "/fallback",
            initializationOptions: { baseDir: "/custom" },
        });
        expect(service.initialize).toHaveBeenLastCalledWith({
            rootUri: "https://example.com/Test.g4",
            initializationOptions: { baseDir: "/custom" },
        });

        await connection.request("initialize", {});
        expect(service.initialize).toHaveBeenLastCalledWith({});

        await connection.request("initialize", { rootUri: "file://[invalid" });
        expect(service.initialize).toHaveBeenLastCalledWith({ rootUri: "file://[invalid" });

        await connection.notify("textDocument/didOpen", {
            textDocument: {
                uri,
                languageId: "antlr",
                version: 1,
                text: "grammar Test;",
            },
        });
        expect(service.didOpen).toHaveBeenCalledWith({
            uri,
            languageId: "antlr",
            version: 1,
            text: "grammar Test;",
        });

        await connection.notify("textDocument/didChange", {
            textDocument: { uri, version: 2 },
            contentChanges: [{ text: "grammar Test;" }, { range, text: "rule: A;" }],
        });
        expect(service.didChange).toHaveBeenCalledWith({ uri, version: 2 },
            [{ text: "grammar Test;" }, { range, text: "rule: A;" }]);

        await connection.notify("textDocument/didClose", { textDocument: { uri } });
        expect(service.didClose).toHaveBeenCalledWith({ uri });

        await connection.notify("workspace/didChangeConfiguration", {
            settings: { antlr: { importDir: "from-antlr" } },
        });
        await connection.notify("workspace/didChangeConfiguration", {
            settings: { importDir: "direct" },
        });
        await connection.notify("workspace/didChangeConfiguration", {
            settings: { antlr4: { importDir: "from-antlr4" } },
        });
        await connection.notify("workspace/didChangeConfiguration", {});
        await connection.notify("workspace/didChangeConfiguration", {
            settings: { antlr4: { diagnosticsDebounce: 50, modelDebounce: 200 } },
        });
        expect(service.configure).toHaveBeenCalledTimes(4);
        expect(service.configure).toHaveBeenNthCalledWith(1, { importDir: "from-antlr" });
        expect(service.configure).toHaveBeenNthCalledWith(2, { importDir: "direct" });
        expect(service.configure).toHaveBeenNthCalledWith(3, { importDir: "from-antlr4" });
        expect(service.configure).toHaveBeenNthCalledWith(4, {
            diagnosticsDebounce: 50,
            modelDebounce: 200,
        });

        expect(await connection.request("shutdown")).toBeNull();
        await connection.notify("exit");
        expect(service.dispose).toHaveBeenCalledTimes(1);
        server.dispose();
        expect(service.dispose).toHaveBeenCalledTimes(1);
    });

    it("Maps standard navigation, completion, rename and formatting requests", async () => {
        const connection = createConnection();
        const { service } = createService();
        const server = new AntlrLanguageServer(service, connection);
        const position = { line: 2, character: 5 };

        const documentSymbols = await connection.request("textDocument/documentSymbol", {
            textDocument: { uri },
        }) as LspDocumentSymbol[];
        expect(service.getDocumentSymbols).toHaveBeenCalledWith(uri);
        expect(documentSymbols).toEqual([{
            name: "rule",
            detail: "A parser rule",
            kind: LspSymbolKind.Function,
            range: definitionRange,
            selectionRange: definitionRange,
        }]);

        await expect(connection.request("textDocument/definition", {
            textDocument: { uri },
            position,
        })).resolves.toEqual({ uri, range: definitionRange });
        expect(service.getDefinition).toHaveBeenCalledWith(uri, position);

        vi.mocked(service.getDefinition).mockResolvedValueOnce(undefined);
        expect(await connection.request("textDocument/definition", {
            textDocument: { uri },
            position,
        })).toBeNull();

        const references = await connection.request("textDocument/references", {
            textDocument: { uri },
            position,
            context: { includeDeclaration: true },
        }) as LspLocation[];
        expect(references).toEqual([{ uri, range: definitionRange }]);
        expect(service.getReferences).toHaveBeenCalledWith(uri, position);

        const completion = await connection.request("textDocument/completion", {
            textDocument: { uri },
            position,
        }) as LspCompletionItem[];
        expect(service.getCompletion).toHaveBeenCalledWith(uri, position);
        expect(completion).toEqual([{
            label: "rule",
            kind: LspCompletionItemKind.Function,
            detail: "A parser rule",
        }]);

        const hover = await connection.request("textDocument/hover", {
            textDocument: { uri },
            position,
        });
        expect(service.getSymbolAtPosition).toHaveBeenCalledWith(uri, position);
        expect(hover).toEqual({
            contents: {
                kind: "markdown",
                value: "**rule**\n\nA parser rule",
            },
            range: definitionRange,
        });

        vi.mocked(service.getSymbolAtPosition).mockResolvedValueOnce(undefined);
        expect(await connection.request("textDocument/hover", {
            textDocument: { uri },
            position,
        })).toMatchObject({
            contents: { kind: "markdown", value: "**rule**\n\nA parser rule" },
        });
        expect(service.getEnclosingSymbol).toHaveBeenCalledWith(uri, position, true);

        vi.mocked(service.getSymbolAtPosition).mockResolvedValueOnce({
            kind: SymbolKind.Unknown,
            name: "bare",
            uri,
        });
        expect(await connection.request("textDocument/hover", {
            textDocument: { uri },
            position,
        })).toEqual({
            contents: {
                kind: "markdown",
                value: "**bare**",
            },
        });

        vi.mocked(service.getSymbolAtPosition).mockResolvedValueOnce(undefined);
        vi.mocked(service.getEnclosingSymbol).mockResolvedValueOnce(undefined);
        expect(await connection.request("textDocument/hover", {
            textDocument: { uri },
            position,
        })).toBeNull();

        const rename = await connection.request("textDocument/rename", {
            textDocument: { uri },
            position,
            newName: "renamed",
        }) as IWorkspaceEdit;
        expect(service.getRenameEdits).toHaveBeenCalledWith(uri, position, "renamed");
        expect(rename).toEqual({ changes: { [uri]: [{ range, newText: "renamed" }] } });

        vi.mocked(service.getRenameEdits).mockResolvedValueOnce(undefined);
        expect(await connection.request("textDocument/rename", {
            textDocument: { uri },
            position,
            newName: "renamed",
        })).toBeNull();

        const formatting = await connection.request("textDocument/formatting", {
            textDocument: { uri },
            options: {
                tabSize: 2,
                insertSpaces: false,
                indentWidth: 4,
                columnLimit: 80,
            },
        }) as ITextEdit[];
        expect(formatting).toEqual([{ range, newText: "formatted" }]);
        expect(service.formatDocument).toHaveBeenCalledWith(uri, {
            tabSize: 2,
            insertSpaces: false,
            indentWidth: 4,
            columnLimit: 80,
            tabWidth: 2,
            useTab: true,
        });

        const rangeFormatting = await connection.request("textDocument/rangeFormatting", {
            textDocument: { uri },
            range,
            options: { tabSize: 4, insertSpaces: true },
        }) as ITextEdit[];
        expect(rangeFormatting).toEqual([{ range, newText: "formatted" }]);
        expect(service.formatDocument).toHaveBeenLastCalledWith(uri, {
            tabSize: 4,
            insertSpaces: true,
            tabWidth: 4,
            useTab: false,
        }, range);

        await connection.request("textDocument/formatting", {
            textDocument: { uri },
            options: {
                tabSize: 2,
                insertSpaces: true,
                tabWidth: 8,
                useTab: true,
            },
        });
        expect(service.formatDocument).toHaveBeenLastCalledWith(uri, {
            tabSize: 2,
            insertSpaces: true,
            tabWidth: 8,
            useTab: true,
        });

        server.dispose();
    });

    it("Maps diagnostic severities into LSP diagnostic reports", async () => {
        const connection = createConnection();
        const { service } = createService();
        const server = new AntlrLanguageServer(service, connection);
        const token = new CancellationToken();
        const diagnostics: IDiagnostic[] = [
            { range, severity: DiagnosticSeverity.Error, message: "error", source: "antlr-ng" },
            { range, severity: DiagnosticSeverity.Warning, message: "warning", source: "antlr-ng", code: "W" },
            { range, severity: DiagnosticSeverity.Information, message: "info", source: "antlr-ng" },
            { range, severity: DiagnosticSeverity.Hint, message: "hint", source: "antlr-ng" },
        ];
        vi.mocked(service.getDiagnostics).mockResolvedValueOnce(diagnostics);

        const report = await connection.request("textDocument/diagnostic", {
            textDocument: { uri },
        }, token) as { kind: string; items: unknown[]; };

        expect(service.getDiagnostics).toHaveBeenCalledWith(uri, token);
        expect(report).toEqual({
            kind: "full",
            items: [
                { range, severity: 1, message: "error", source: "antlr-ng" },
                { range, severity: 2, message: "warning", source: "antlr-ng", code: "W" },
                { range, severity: 3, message: "info", source: "antlr-ng" },
                { range, severity: 4, message: "hint", source: "antlr-ng" },
            ],
        });

        server.dispose();
    });

    it("Maps all grammar symbol kinds for document symbols and completion items", async () => {
        const connection = createConnection();
        const { service } = createService();
        const server = new AntlrLanguageServer(service, connection);
        const kinds = [
            SymbolKind.Unknown,
            SymbolKind.Terminal,
            SymbolKind.Keyword,
            SymbolKind.TokenVocab,
            SymbolKind.Import,
            SymbolKind.BuiltInLexerToken,
            SymbolKind.VirtualLexerToken,
            SymbolKind.FragmentLexerToken,
            SymbolKind.LexerRule,
            SymbolKind.BuiltInMode,
            SymbolKind.LexerMode,
            SymbolKind.BuiltInChannel,
            SymbolKind.TokenChannel,
            SymbolKind.ParserRule,
            SymbolKind.Operator,
            SymbolKind.Option,
            SymbolKind.TokenReference,
            SymbolKind.RuleReference,
            SymbolKind.LexerCommand,
            SymbolKind.GlobalNamedAction,
            SymbolKind.LocalNamedAction,
            SymbolKind.ExceptionAction,
            SymbolKind.FinallyAction,
            SymbolKind.ParserAction,
            SymbolKind.LexerAction,
            SymbolKind.ParserPredicate,
            SymbolKind.LexerPredicate,
            SymbolKind.Arguments,
        ];
        const symbols = kinds.map((kind, index): ISymbolInfo => {
            const symbol: ISymbolInfo = {
                kind,
                name: `symbol${index}`,
                uri,
            };
            if (index > 0) {
                symbol.description = "description";
                symbol.definition = { text: "definition", range };
            }

            return symbol;
        });
        const completionItems = kinds.map((kind, index): ICompletionItem => {
            const item: ICompletionItem = { label: `symbol${index}`, kind };
            if (index > 0) {
                item.description = "description";
            }

            return item;
        });
        vi.mocked(service.getDocumentSymbols).mockResolvedValueOnce(symbols);
        vi.mocked(service.getCompletion).mockResolvedValueOnce(completionItems);

        const documentSymbols = await connection.request("textDocument/documentSymbol", {
            textDocument: { uri },
        }) as LspDocumentSymbol[];
        expect(documentSymbols.map((symbol) => {
            return symbol.kind;
        })).toEqual([
            LspSymbolKind.Object,
            LspSymbolKind.Constant,
            LspSymbolKind.Constant,
            LspSymbolKind.EnumMember,
            LspSymbolKind.Module,
            LspSymbolKind.Constant,
            LspSymbolKind.Constant,
            LspSymbolKind.Function,
            LspSymbolKind.Function,
            LspSymbolKind.Enum,
            LspSymbolKind.Enum,
            LspSymbolKind.EnumMember,
            LspSymbolKind.EnumMember,
            LspSymbolKind.Function,
            LspSymbolKind.Operator,
            LspSymbolKind.Property,
            LspSymbolKind.Constant,
            LspSymbolKind.Function,
            LspSymbolKind.Object,
            LspSymbolKind.Method,
            LspSymbolKind.Method,
            LspSymbolKind.Method,
            LspSymbolKind.Method,
            LspSymbolKind.Method,
            LspSymbolKind.Method,
            LspSymbolKind.Event,
            LspSymbolKind.Event,
            LspSymbolKind.Object,
        ]);
        expect(documentSymbols[0].detail).toBeUndefined();
        expect(documentSymbols[0].range).toEqual({
            start: { line: 0, character: 0 },
            end: { line: 0, character: 0 },
        });
        expect(documentSymbols[0].selectionRange).toEqual(documentSymbols[0].range);

        const completion = await connection.request("textDocument/completion", {
            textDocument: { uri },
            position: { line: 0, character: 0 },
        }) as LspCompletionItem[];
        expect(completion.map((item) => {
            return item.kind;
        })).toEqual([
            LspCompletionItemKind.Text,
            LspCompletionItemKind.Keyword,
            LspCompletionItemKind.Keyword,
            LspCompletionItemKind.Constant,
            LspCompletionItemKind.Module,
            LspCompletionItemKind.Constant,
            LspCompletionItemKind.Constant,
            LspCompletionItemKind.Function,
            LspCompletionItemKind.Function,
            LspCompletionItemKind.Enum,
            LspCompletionItemKind.Enum,
            LspCompletionItemKind.EnumMember,
            LspCompletionItemKind.EnumMember,
            LspCompletionItemKind.Function,
            LspCompletionItemKind.Operator,
            LspCompletionItemKind.Property,
            LspCompletionItemKind.Constant,
            LspCompletionItemKind.Function,
            LspCompletionItemKind.Text,
            LspCompletionItemKind.Method,
            LspCompletionItemKind.Method,
            LspCompletionItemKind.Method,
            LspCompletionItemKind.Method,
            LspCompletionItemKind.Method,
            LspCompletionItemKind.Method,
            LspCompletionItemKind.Text,
            LspCompletionItemKind.Text,
            LspCompletionItemKind.Text,
        ]);
        expect(completion[0].detail).toBeUndefined();
        expect(completion[1].detail).toBe("description");

        server.dispose();
    });

    it("Publishes diagnostics and analysis changes", () => {
        const connection = createConnection();
        const { service, diagnosticsEmitter, analysisEmitter } = createService();
        const server = new AntlrLanguageServer(service, connection);

        diagnosticsEmitter.fire({ uri, version: 2, diagnostics: [diagnostic] });
        expect(connection.notifications).toEqual([{
            method: "textDocument/publishDiagnostics",
            params: {
                uri,
                version: 2,
                diagnostics: [{
                    range,
                    severity: 2,
                    message: "Implicit token",
                    code: "W1",
                    source: "antlr-ng",
                }],
            },
        }]);

        diagnosticsEmitter.fire({ uri, diagnostics: [] });
        expect(connection.notifications).toHaveLength(2);
        expect(connection.notifications[1]).toEqual({
            method: "textDocument/publishDiagnostics",
            params: { uri, diagnostics: [] },
        });

        analysisEmitter.fire({ uri, state: "valid", version: 2 });
        expect(connection.notifications[2]).toEqual({
            method: "antlr/analysisChanged",
            params: { uri, state: "valid", version: 2 },
        });

        server.dispose();
        diagnosticsEmitter.fire({ uri, diagnostics: [diagnostic] });
        analysisEmitter.fire({ uri, state: "degraded" });
        expect(connection.notifications).toHaveLength(3);
    });

    it("Maps custom grammar and symbol requests", async () => {
        const connection = createConnection();
        const { service } = createService();
        const server = new AntlrLanguageServer(service, connection);
        const position = { line: 2, character: 5 };
        const token = new CancellationToken();

        expect(await connection.request("antlr/getGrammarInfo", { uri }, token)).toEqual(grammarInfo);
        expect(service.getGrammarInfo).toHaveBeenCalledWith(uri, token);

        expect(await connection.request("antlr/getDependencies", { uri })).toEqual(["file:///workspace/Lib.g4"]);
        expect(service.getDependencies).toHaveBeenCalledWith(uri);

        expect(await connection.request("antlr/getAnalysisSnapshot", { uri }, token)).toEqual(snapshot);
        expect(service.getAnalysisSnapshot).toHaveBeenCalledWith(uri, token);

        expect(await connection.request("antlr/getSymbolInfo", { uri, symbolName: "rule" })).toEqual(symbolInfo);
        expect(service.getSymbolInfo).toHaveBeenCalledWith(uri, "rule");

        expect(await connection.request("antlr/getSymbolAtPosition", { uri, position })).toEqual(symbolInfo);
        expect(service.getSymbolAtPosition).toHaveBeenCalledWith(uri, position);

        expect(await connection.request("antlr/getEnclosingSymbol", {
            uri,
            position,
            ruleScope: true,
        })).toEqual(symbolInfo);
        expect(service.getEnclosingSymbol).toHaveBeenCalledWith(uri, position, true);

        expect(await connection.request("antlr/getSymbolOccurrences", {
            uri,
            symbolName: "rule",
        })).toEqual([symbolInfo]);
        expect(service.getSymbolOccurrences).toHaveBeenCalledWith(uri, "rule");

        expect(await connection.request("antlr/getReferenceCount", {
            uri,
            symbolName: "rule",
        })).toBe(3);
        expect(service.getReferenceCount).toHaveBeenCalledWith(uri, "rule");

        expect(await connection.request("antlr/getRuleAtPosition", { uri, position }))
            .toEqual({ name: "rule", index: 0 });
        expect(service.getRuleAtPosition).toHaveBeenCalledWith(uri, position);

        expect(await connection.request("antlr/getRailroadDiagram", {
            uri,
            rule: "rule",
            options: { stripNamePart: "^r", wrapAfter: 40 },
        })).toMatchObject({ wrapped: false });
        expect(service.getRailroadDiagram).toHaveBeenCalledWith(uri, "rule", {
            stripNamePart: "^r",
            wrapAfter: 40,
        });

        expect(await connection.request("antlr/getRailroadDiagram", { uri, rule: "rule" }))
            .toMatchObject({ wrapped: false });
        expect(service.getRailroadDiagram).toHaveBeenLastCalledWith(uri, "rule", {});

        expect(await connection.request("antlr/getRailroadDiagram", {
            uri,
            rule: "rule",
            options: { wrapAfter: 15 },
        })).toMatchObject({ wrapped: false });
        expect(service.getRailroadDiagram).toHaveBeenLastCalledWith(uri, "rule", { wrapAfter: 15 });

        expect(await connection.request("antlr/getActions", {
            uri,
            type: CodeActionType.LexerPredicate,
        })).toEqual([actionInfo]);
        expect(service.getActions).toHaveBeenCalledWith(uri, CodeActionType.LexerPredicate);

        expect(await connection.request("antlr/getActions", { uri })).toEqual([actionInfo]);
        expect(service.getActions).toHaveBeenLastCalledWith(uri, undefined);

        server.dispose();
    });

    it("Maps custom test, sentence and generation requests", async () => {
        const connection = createConnection();
        const { service } = createService();
        const server = new AntlrLanguageServer(service, connection);
        const token = new CancellationToken();

        expect(await connection.request("antlr/lexTestInput", {
            uri,
            input: "A",
            actionFile: "actions.js",
        })).toEqual({ tokenNames: ["A", "EOF"], error: "" });
        expect(service.lexTestInput).toHaveBeenCalledWith(uri, "A", "actions.js");

        expect(await connection.request("antlr/lexTestInput", { uri, input: "A" }))
            .toEqual({ tokenNames: ["A", "EOF"], error: "" });
        expect(service.lexTestInput).toHaveBeenLastCalledWith(uri, "A", undefined);

        expect(await connection.request("antlr/parseTestInput", {
            uri,
            input: "A",
            startRule: "rule",
            actionFile: "actions.js",
        })).toEqual({ errors: ["parse error"] });
        expect(service.parseTestInput).toHaveBeenCalledWith(uri, "A", "rule", "actions.js");

        const sentenceOptions: ISentenceGenerationOptions = {
            count: 2,
            convergenceFactor: 0.5,
            minParserIterations: 1,
            maxParserIterations: 2,
            minLexerIterations: 3,
            maxLexerIterations: 4,
            maxRecursions: 5,
            maxRecursionLabel: "recursion",
            ruleMappings: {
                A: "a",
                B: ["b", "c"],
            },
            actionFile: "actions.js",
        };
        expect(await connection.request("antlr/generateSentences", {
            uri,
            rule: "rule",
            options: sentenceOptions,
        })).toEqual(["one", "two"]);
        expect(service.generateSentences).toHaveBeenCalledWith(uri, "rule", sentenceOptions);

        expect(await connection.request("antlr/generateSentences", {
            uri,
            rule: "rule",
        })).toEqual(["one", "two"]);
        expect(service.generateSentences).toHaveBeenLastCalledWith(uri, "rule", {});

        expect(await connection.request("antlr/generateSentences", {
            uri,
            rule: "rule",
            options: { count: 1 },
        })).toEqual(["one", "two"]);
        expect(service.generateSentences).toHaveBeenLastCalledWith(uri, "rule", { count: 1 });

        const generationOptions: IGenerationOptions = {
            baseDir: "/base",
            libDir: "/lib",
            outputDir: "/out",
            package: "pkg",
            language: "CSharp",
            listeners: false,
            visitors: true,
        };
        vi.mocked(service.generate!).mockImplementationOnce((targetUri: string, options: IGenerationOptions,
            progress?: IProgressReporter, requestToken?: ICancellationToken) => {
            expect(options).toEqual(generationOptions);
            expect(requestToken).toBe(token);
            progress?.report("Generating parser files...");

            return resolved({ affectedFiles: [targetUri] });
        });

        expect(await connection.request("antlr/generate", {
            uri,
            options: generationOptions,
            workDoneToken: "generation",
        }, token)).toEqual({ affectedFiles: [uri] });
        expect(connection.notifications).toEqual([
            {
                method: "$/progress",
                params: {
                    token: "generation",
                    value: { kind: "begin", title: "Generating parser files" },
                },
            },
            {
                method: "$/progress",
                params: {
                    token: "generation",
                    value: { kind: "report", message: "Generating parser files..." },
                },
            },
            {
                method: "$/progress",
                params: {
                    token: "generation",
                    value: { kind: "end" },
                },
            },
        ]);

        connection.notifications.length = 0;
        expect(await connection.request("antlr/generate", {
            uri,
            options: {},
        })).toEqual({ affectedFiles: [uri] });
        expect(await connection.request("antlr/generate", { uri })).toEqual({ affectedFiles: [uri] });
        expect(connection.notifications).toHaveLength(0);

        server.dispose();
    });

    it("Rejects unavailable generation and invalid parameters with LSP errors", async () => {
        const connection = createConnection();
        const { service } = createService(false);
        const server = new AntlrLanguageServer(service, connection);

        await expect(connection.request("initialize", null)).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("textDocument/rename", {
            textDocument: { uri },
            position: { line: 0, character: 0 },
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("textDocument/definition", {
            textDocument: { uri },
            position: { line: "0", character: 0 },
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/getActions", {
            uri,
            type: 99,
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/getSymbolAtPosition", {
            uri,
            position: { line: "0", character: 0 },
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/getSymbolOccurrences", {
            uri,
            symbolName: 42,
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/getEnclosingSymbol", {
            uri,
            position: { line: 0, character: 0 },
            ruleScope: "yes",
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/getActions", {
            uri,
            type: "GlobalNamed",
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/generate", {
            uri,
            options: {},
            workDoneToken: { invalid: true },
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/generateSentences", {
            uri,
            rule: "rule",
            options: { ruleMappings: { A: 42 } },
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/generateSentences", {
            uri,
            rule: "rule",
            options: { ruleMappings: { A: [42] } },
        })).rejects.toMatchObject({ code: -32602 });
        await expect(connection.request("antlr/generate", {
            uri,
            options: {},
        })).rejects.toMatchObject({
            code: -32601,
            message: "Target code generation is not available.",
        });
        expect(() => {
            connection.notify("textDocument/didOpen", {});
        }).toThrow(LspError);
        expect(() => {
            connection.notify("textDocument/didChange", {
                textDocument: { uri, version: 1 },
                contentChanges: {},
            });
        }).toThrow(LspError);

        server.dispose();
    });

    it("Connects to streams and serves a real local language service", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = connectFrames(output);
        const service = new LocalAntlrLanguageService(new GrammarBackend());
        const server = AntlrLanguageServer.connect(service, input, output);
        const grammarFile = path.resolve("tests/backend/test-data/t.g4");
        const grammarUri = pathToFileURL(grammarFile).toString();

        input.write(encodeFrame({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: {
                initializationOptions: { baseDir: process.cwd() },
            },
        }));
        await vi.waitFor(() => {
            expect(messages).toHaveLength(1);
        });
        expect((messages[0] as LspResponseMessage).result).toMatchObject({
            capabilities: {
                documentSymbolProvider: true,
                completionProvider: { resolveProvider: false },
            },
        });

        input.write(encodeFrame({
            jsonrpc: "2.0",
            method: "textDocument/didOpen",
            params: {
                textDocument: {
                    uri: grammarUri,
                    languageId: "antlr",
                    version: 1,
                    text: fs.readFileSync(grammarFile, "utf8"),
                },
            },
        }));
        input.write(encodeFrame({
            jsonrpc: "2.0",
            id: 2,
            method: "textDocument/documentSymbol",
            params: { textDocument: { uri: grammarUri } },
        }));

        await vi.waitFor(() => {
            expect(messages.some((message) => {
                return (message as LspResponseMessage).id === 2;
            })).toBe(true);
        });
        const response = messages.find((message) => {
            return (message as LspResponseMessage).id === 2;
        }) as LspResponseMessage;
        expect(response.result as LspDocumentSymbol[]).toEqual(expect.arrayContaining([
            expect.objectContaining({
                name: "x",
                kind: LspSymbolKind.Function,
            }),
        ]));

        server.dispose();
        input.end();
    });

    it("Maps code actions and refactoring requests", async () => {
        const connection = createConnection();
        const { service } = createService();
        new AntlrLanguageServer(service, connection);

        const actions = await connection.request("textDocument/codeAction", {
            textDocument: { uri },
            range,
            context: { diagnostics: [], only: ["refactor"] },
        });
        expect(service.getCodeActions).toHaveBeenCalledWith(uri, range, { only: ["refactor"] });
        expect(actions).toEqual([
            {
                title: "Extract rule",
                kind: CodeActionKind.RefactorExtract,
                command: {
                    title: "Extract rule",
                    command: "antlr.refactor.extractRule",
                    arguments: [{ uri }],
                },
            },
            {
                title: "Inline rule 'rule'",
                kind: CodeActionKind.RefactorInline,
                edit: { changes: { [uri]: [{ range, newText: "(A)" }] } },
            },
            {
                title: "Left factor alternatives",
                kind: CodeActionKind.RefactorRewrite,
                disabled: { reason: "The block has local options or actions." },
            },
        ]);

        await connection.request("textDocument/codeAction", {
            textDocument: { uri },
            range,
            context: { diagnostics: [] },
        });
        expect(service.getCodeActions).toHaveBeenLastCalledWith(uri, range, {});

        const extractResult = await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "extractRule", range, name: "extracted", replaceIdentical: true },
        });
        expect(service.getRefactoringEdits).toHaveBeenCalledWith(uri, {
            kind: "extractRule",
            range,
            name: "extracted",
            replaceIdentical: true,
        });
        expect(extractResult).toEqual({ edit: { changes: { [uri]: [{ range, newText: "extracted" }] } } });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "inlineRule", position: range.start, allOccurrences: false, keepRule: true },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "inlineRule",
            position: range.start,
            allOccurrences: false,
            keepRule: true,
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "leftFactor", position: range.end },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "leftFactor",
            position: range.end,
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "toLeftRecursion", position: range.start },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "toLeftRecursion",
            position: range.start,
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "toPrecedenceCascade", position: range.end },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "toPrecedenceCascade",
            position: range.end,
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "rightRecursionToLoops", position: range.start },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "rightRecursionToLoops",
            position: range.start,
        });

        const operators = [{ operator: "PLUS", arity: "infix", associativity: "left", level: 1 }];
        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: {
                kind: "precedenceTable",
                ruleName: "expr",
                primary: "INT",
                operators,
                position: range.start,
            },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "precedenceTable",
            ruleName: "expr",
            primary: "INT",
            operators,
            position: range.start,
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: {
                kind: "splitGrammar",
                lexerName: "ExprLexer",
                parserName: "ExprParser",
                literalTokenNames: { "+": "PLUS" },
            },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "splitGrammar",
            lexerName: "ExprLexer",
            parserName: "ExprParser",
            literalTokenNames: { "+": "PLUS" },
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "splitGrammar" },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, { kind: "splitGrammar" });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: {
                kind: "combineGrammar",
                parserUri: "file:///parser.g4",
                lexerUri: "file:///lexer.g4",
                name: "Expr",
            },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "combineGrammar",
            parserUri: "file:///parser.g4",
            lexerUri: "file:///lexer.g4",
            name: "Expr",
        });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "inlineImports" },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, { kind: "inlineImports" });

        await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: {
                kind: "extractRulesToGrammar",
                rules: ["a", "b"],
                grammarName: "Common",
                grammarType: "parser",
            },
        });
        expect(service.getRefactoringEdits).toHaveBeenLastCalledWith(uri, {
            kind: "extractRulesToGrammar",
            rules: ["a", "b"],
            grammarName: "Common",
            grammarType: "parser",
        });

        await expect(connection.request("antlr/getRefactoringEdits", {
            uri,
            request: {
                kind: "extractRulesToGrammar",
                rules: ["a"],
                grammarName: "Common",
                grammarType: "unknown",
            },
        })).rejects.toThrow(LspError);

        const createdUri = "file:///combined.g4";
        service.getRefactoringEdits.mockResolvedValueOnce({
            edit: {
                changes: {},
                creates: { [createdUri]: "grammar Combined;\n" },
                deletes: [uri],
            },
            warnings: ["The lexer option 'superClass' cannot be preserved in a combined grammar and was omitted."],
        });
        const multiFileResult = await connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "combineGrammar" },
        });
        expect(multiFileResult).toEqual({
            edit: {
                changes: {},
                creates: { [createdUri]: "grammar Combined;\n" },
                deletes: [uri],
            },
            warnings: ["The lexer option 'superClass' cannot be preserved in a combined grammar and was omitted."],
        });

        await expect(connection.request("antlr/getRefactoringEdits", {
            uri,
            request: {
                kind: "precedenceTable",
                ruleName: "expr",
                primary: "INT",
                operators: [{ operator: "PLUS", arity: "binary", associativity: "left", level: 1 }],
            },
        })).rejects.toThrow(LspError);

        await expect(connection.request("antlr/getRefactoringEdits", {
            uri,
            request: { kind: "unknown" },
        })).rejects.toThrow(LspError);

        const conversion = await connection.request("antlr/convertLegacyGrammar", {
            uri,
            options: { grammarName: "Renamed" },
        });
        expect(service.convertLegacyGrammar).toHaveBeenCalledWith(uri, { grammarName: "Renamed" });
        expect(conversion).toEqual({
            text: "grammar Test;\n",
            grammarType: GrammarType.Combined,
            report: [{ severity: "info", line: 1, title: "Converted", detail: "Converted grammar." }],
        });

        await connection.request("antlr/convertLegacyGrammar", { uri });
        expect(service.convertLegacyGrammar).toHaveBeenLastCalledWith(uri, {});

        const improvements = await connection.request("antlr/getImprovements", { uri });
        expect(service.getImprovements).toHaveBeenCalledWith(uri);
        expect(improvements).toEqual([{
            id: "leftFactor:rule@1.0",
            range,
            title: "Left factor alternatives",
            description: "The alternatives share the prefix \"a b\".",
            edit: { changes: { [uri]: [{ range, newText: "(A)" }] } },
        }]);

        const leftRecursionPredicates = await connection.request("antlr/getLeftRecursionPredicates", { uri });
        expect(service.getLeftRecursionPredicates).toHaveBeenCalledWith(uri);
        expect(leftRecursionPredicates).toEqual([{ range, predicate: "precpred(_ctx, 3)" }]);

        const table = await connection.request("antlr/getPrecedenceTable", { uri, position: range.start });
        expect(service.getPrecedenceTable).toHaveBeenCalledWith(uri, range.start);
        expect(table).toMatchObject({
            ruleName: "expr",
            primary: "INT",
            directlyLeftRecursive: true,
        });
    });
});
