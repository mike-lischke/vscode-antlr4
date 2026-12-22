/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";
import { pathToFileURL } from "node:url";

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GrammarBackend } from "../../src/backend/GrammarBackend.js";
import { buildATNGraph } from "../../src/frontend/ATNGraphBuilder.js";
import { AnalysisScheduler } from "../../src/language-service/analysis/AnalysisScheduler.js";
import {
    CodeActionType, DiagnosticSeverity, GrammarType, IAnalysisChangedEvent, IDiagnosticsChangedEvent, SymbolKind,
} from "../../src/language-service/api/index.js";
import { LocalAntlrLanguageService } from "../../src/language-service/LocalAntlrLanguageService.js";

describe("LocalAntlrLanguageService", () => {
    const tGrammar = "tests/backend/test-data/t.g4";
    const parserGrammar = "tests/backend/test-data/TParser.g4";

    let service: LocalAntlrLanguageService;

    const toUri = (fileName: string): string => {
        return pathToFileURL(path.resolve(fileName)).toString();
    };

    const openGrammar = (fileName: string, source?: string): string => {
        const uri = toUri(fileName);
        const text = source ?? fs.readFileSync(fileName, "utf8");
        service.didOpen({ uri, languageId: "antlr", version: 1, text });

        return uri;
    };

    beforeAll(() => {
        LocalAntlrLanguageService.initialize();
    });

    beforeEach(async () => {
        service = new LocalAntlrLanguageService(new GrammarBackend());
        await service.initialize({ initializationOptions: { baseDir: process.cwd() } });
    });

    afterEach(() => {
        service.dispose();
    });

    it("Returns document symbols and positions with 0-based lines", async () => {
        const uri = openGrammar(tGrammar);
        const symbols = await service.getDocumentSymbols(uri);
        const rule = symbols.find((symbol) => {
            return symbol.name === "x";
        });

        expect(rule).toBeDefined();
        expect(rule?.kind).toBe(SymbolKind.ParserRule);
        expect(rule?.uri).toBe(uri);
        expect(rule?.definition?.text).toBe("x: A | B | C;");
        expect(rule?.definition?.range.start).toEqual({ line: 1, character: 0 });

        const token = await service.getSymbolAtPosition(uri, { line: 1, character: 7 });
        expect(token?.name).toBe("B");
        expect(token?.kind).toBe(SymbolKind.LexerRule);
        expect(token?.definition?.range.start).toEqual({ line: 6, character: 0 });
        expect(token?.definition?.range.end).toEqual({ line: 6, character: 7 });

        const definition = await service.getDefinition(uri, { line: 1, character: 7 });
        expect(definition?.uri).toBe(uri);
        expect(definition?.range.start).toEqual({ line: 6, character: 0 });
    });

    it("Computes references and rename edits across positions", async () => {
        const uri = openGrammar(tGrammar);
        const references = await service.getReferences(uri, { line: 1, character: 7 });
        expect(references.length).toBeGreaterThanOrEqual(2);
        for (const reference of references) {
            expect(reference.uri).toBe(uri);
            expect(reference.range.start.line).toBeGreaterThanOrEqual(0);
            expect(reference.range.end.character - reference.range.start.character).toBe(1);
        }

        const rename = await service.getRenameEdits(uri, { line: 1, character: 7 }, "BB");
        expect(rename).toBeDefined();
        expect(rename?.changes[uri].length).toBe(references.length);
        expect(rename?.changes[uri].every((edit) => {
            return edit.newText === "BB";
        })).toBe(true);
        expect(await service.getReferenceCount(uri, "B")).toBeGreaterThan(0);
    });

    it("Applies incremental changes and emits analysis events after the debounce", async () => {
        vi.useFakeTimers();
        try {
            const uri = openGrammar("tests/backend/test-data/inMemoryChange.g4",
                "grammar inMemoryChange;\na: 'x';\n");
            const events: IAnalysisChangedEvent[] = [];
            const disposable = service.onDidChangeAnalysis((event) => {
                events.push(event);
            });

            service.didChange({ uri, version: 2 }, [{ text: "grammar inMemoryChange;\na: 'x';\n" }]);
            service.didChange({ uri, version: 3 }, [{
                range: { start: { line: 2, character: 0 }, end: { line: 2, character: 0 } },
                text: "b: 'y';\n",
            }]);

            vi.advanceTimersByTime(300);

            const symbols = await service.getDocumentSymbols(uri);
            expect(symbols.map((symbol) => {
                return symbol.name;
            })).toEqual(expect.arrayContaining(["a", "b"]));
            expect(events.some((event) => {
                return event.uri === uri && event.version === 3 && event.state === "valid";
            })).toBe(true);

            disposable.dispose();
        } finally {
            vi.useRealTimers();
        }
    });

    it("Publishes diagnostics before the deferred model and keeps stale data for navigation", async () => {
        vi.useFakeTimers();
        try {
            const original = "grammar stagedAnalysis;\nstart: ID;\n"
                + "ID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n";
            const uri = openGrammar("tests/backend/test-data/stagedAnalysis.g4", original);
            const events: IAnalysisChangedEvent[] = [];
            const diagnosticsEvents: IDiagnosticsChangedEvent[] = [];
            const analysisDisposable = service.onDidChangeAnalysis((event) => {
                events.push(event);
            });
            const diagnosticsDisposable = service.onDidChangeDiagnostics((event) => {
                diagnosticsEvents.push(event);
            });

            service.didChange({ uri, version: 2 }, [{
                text: "grammar stagedAnalysis;\nstart: Missing;\nID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n",
            }]);
            const changed = "grammar stagedAnalysis;\nchanged: ID;\n"
                + "ID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n";
            service.didChange({ uri, version: 3 }, [{ text: changed }]);

            // No analysis runs per keystroke, and quick reads keep the previous model and diagnostics.
            expect(events).toEqual([]);
            expect(diagnosticsEvents).toEqual([]);
            expect(await service.getDiagnostics(uri)).toEqual([]);
            expect(await service.getRuleAtPosition(uri, { line: 1, character: 0 }))
                .toEqual({ name: "start", index: 0 });
            const staleInfo = await service.getGrammarInfo(uri);
            expect(staleInfo.rules.some((rule) => {
                return rule.name === "start";
            })).toBe(true);
            const staleSnapshot = await service.getAnalysisSnapshot(uri);
            expect(staleSnapshot.grammarInfo.rules.some((rule) => {
                return rule.name === "start";
            })).toBe(true);
            expect(events).toEqual([]);

            vi.advanceTimersByTime(AnalysisScheduler.diagnosticsDebounce);

            expect(events.filter((event) => {
                return event.phase === "diagnostics";
            })).toHaveLength(1);
            expect(events[0]).toMatchObject({ uri, version: 3, state: "valid", phase: "diagnostics" });
            expect(diagnosticsEvents).toHaveLength(1);
            expect(diagnosticsEvents[0].version).toBe(3);
            expect(events.some((event) => {
                return event.phase === "model";
            })).toBe(false);

            const beforeModel = await service.getAnalysisSnapshot(uri);
            expect(beforeModel.grammarInfo.rules.some((rule) => {
                return rule.name === "start";
            })).toBe(true);

            vi.advanceTimersByTime(AnalysisScheduler.defaultDebounce - AnalysisScheduler.diagnosticsDebounce);

            expect(events.some((event) => {
                return event.phase === "model" && event.version === 3 && event.state === "valid";
            })).toBe(true);
            const afterModel = await service.getRuleAtPosition(uri, { line: 1, character: 0 });
            expect(afterModel).toEqual({ name: "changed", index: 0 });

            analysisDisposable.dispose();
            diagnosticsDisposable.dispose();
        } finally {
            vi.useRealTimers();
        }
    });

    it("Computes a fresh analysis snapshot for the current document version", async () => {
        vi.useFakeTimers();
        try {
            const uri = openGrammar("tests/backend/test-data/freshSnapshot.g4",
                "grammar freshSnapshot;\nstart: ID;\nID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n");
            service.didChange({ uri, version: 2 }, [{
                text: "grammar freshSnapshot;\nchanged: ID;\nID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n",
            }]);

            const snapshot = await service.getFreshAnalysisSnapshot(uri);
            expect(snapshot.version).toBe(2);
            expect(snapshot.grammarInfo.rules.map((rule) => {
                return rule.name;
            })).toContain("changed");
            expect(snapshot.parser?.ruleNames).toContain("changed");
            expect(snapshot.parser?.ruleNames).not.toContain("start");
        } finally {
            vi.useRealTimers();
        }
    });

    it("Applies configured analysis debounce delays", () => {
        vi.useFakeTimers();
        try {
            service.configure({ diagnosticsDebounce: 40, modelDebounce: 120 });
            const uri = openGrammar("tests/backend/test-data/configuredDebounce.g4",
                "grammar configuredDebounce;\nstart: ID;\nID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n");
            const events: IAnalysisChangedEvent[] = [];
            const disposable = service.onDidChangeAnalysis((event) => {
                events.push(event);
            });

            service.didChange({ uri, version: 2 }, [{
                text: "grammar configuredDebounce;\nchanged: ID;\n"
                    + "ID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n",
            }]);

            vi.advanceTimersByTime(39);
            expect(events).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(events.map((event) => {
                return event.phase;
            })).toEqual(["diagnostics"]);
            vi.advanceTimersByTime(79);
            expect(events.map((event) => {
                return event.phase;
            })).toEqual(["diagnostics"]);
            vi.advanceTimersByTime(1);
            expect(events.map((event) => {
                return event.phase;
            })).toEqual(["diagnostics", "model"]);

            disposable.dispose();
        } finally {
            vi.useRealTimers();
        }
    });

    it("Invalidates and reanalyzes dependent grammars when a dependency changes", async () => {
        vi.useFakeTimers();
        try {
            const lexerGrammar = "tests/backend/test-data/TLexer.g4";
            const parserUri = openGrammar(parserGrammar);
            const lexerUri = openGrammar(lexerGrammar);
            const analyses: IAnalysisChangedEvent[] = [];
            const disposable = service.onDidChangeAnalysis((event) => {
                analyses.push(event);
            });

            expect((await service.getAnalysisSnapshot(parserUri)).state).toBe("valid");
            analyses.length = 0;

            const lexerSource = fs.readFileSync(lexerGrammar, "utf8");
            const brokenSource = lexerSource.replace("Return: 'return';", "Return: MissingRule;");
            service.didChange({ uri: lexerUri, version: 2 }, [{ text: brokenSource }]);
            vi.advanceTimersByTime(300);

            expect(analyses.some((event) => {
                return event.uri === parserUri && event.state === "degraded";
            })).toBe(true);
            const brokenSnapshot = await service.getAnalysisSnapshot(parserUri);
            expect(brokenSnapshot.state).toBe("degraded");
            expect(brokenSnapshot.parser).toBeUndefined();
            expect((await service.getDiagnostics(lexerUri)).some((diagnostic) => {
                return diagnostic.severity === DiagnosticSeverity.Error;
            })).toBe(true);

            analyses.length = 0;
            service.didChange({ uri: lexerUri, version: 3 }, [{ text: lexerSource }]);
            vi.advanceTimersByTime(300);

            expect(analyses.some((event) => {
                return event.uri === parserUri && event.state === "valid";
            })).toBe(true);
            const fixedSnapshot = await service.getAnalysisSnapshot(parserUri);
            expect(fixedSnapshot.state).toBe("valid");
            expect(fixedSnapshot.parser?.ruleNames).toEqual(expect.arrayContaining(["main"]));
            expect(await service.getDiagnostics(lexerUri)).toEqual([]);

            disposable.dispose();
        } finally {
            vi.useRealTimers();
        }
    });

    it("Maps antlr-ng diagnostics to 0-based LSP diagnostics and fires events", async () => {
        const outputDir = "generated-language-service-diagnostics";
        const uri = openGrammar(tGrammar);
        const events: IDiagnosticsChangedEvent[] = [];
        const disposable = service.onDidChangeDiagnostics((event) => {
            events.push(event);
        });

        try {
            await service.generate(uri, { outputDir, language: "Java" });
            const diagnostics = await service.getDiagnostics(uri);
            expect(diagnostics).toHaveLength(2);
            expect(diagnostics[0]).toMatchObject({
                severity: DiagnosticSeverity.Error,
                message: "BLAH is not a recognized channel name",
                source: "antlr-ng",
                range: {
                    start: { line: 7, character: 18 },
                    end: { line: 7, character: 22 },
                },
            });
            expect(diagnostics[1]).toMatchObject({
                severity: DiagnosticSeverity.Warning,
                message: "implicit definition of token ZZ in parser",
                range: {
                    start: { line: 2, character: 3 },
                    end: { line: 2, character: 5 },
                },
            });
            expect(events.some((event) => {
                return event.uri === uri && event.diagnostics.length === 2;
            })).toBe(true);
        } finally {
            disposable.dispose();
            fs.rmSync(outputDir, { recursive: true, force: true });
        }
    });

    it("Provides grammar info and an analysis snapshot after generation", async () => {
        const outputDir = "generated-language-service-info";
        const source = [
            "grammar languageOption;",
            "",
            "options {",
            "\tlanguage = TypeScript;",
            "}",
            "",
            "start: ID;",
            "",
            "ID: [a-z]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
        ].join("\n");
        const uri = openGrammar("tests/backend/test-data/languageOption.g4", source);

        try {
            await service.generate(uri, { outputDir, language: "TypeScript" });

            const info = await service.getGrammarInfo(uri);
            expect(info.type).toBe(GrammarType.Combined);
            expect(info.name).toBe("languageOption");
            expect(info.uri).toBe(uri);
            expect(info.rules.some((rule) => {
                return rule.name === "start" && rule.kind === SymbolKind.ParserRule && rule.index === 0;
            })).toBe(true);
            expect(info.rules.some((rule) => {
                return rule.name === "ID" && rule.kind === SymbolKind.LexerRule;
            })).toBe(true);
            expect(info.vocabulary?.maxTokenType).toBeGreaterThanOrEqual(2);
            expect(info.tokens.some((token) => {
                return token.name === "ID";
            })).toBe(true);
            expect(info.modes).toContain("DEFAULT_MODE");
            expect(info.channels.length).toBeGreaterThan(0);

            const snapshot = await service.getAnalysisSnapshot(uri);
            expect(snapshot.state).toBe("valid");
            expect(snapshot.diagnostics).toEqual([]);
            expect(snapshot.lexer?.ruleNames).toEqual(expect.arrayContaining(["ID", "WS"]));
            expect(snapshot.lexer?.serializedATN.length).toBeGreaterThan(0);
            expect(snapshot.parser?.ruleNames).toEqual(["start"]);
            expect(snapshot.parser?.serializedATN.length).toBeGreaterThan(0);

            const ruleAtPosition = await service.getRuleAtPosition(uri, { line: 6, character: 0 });
            expect(ruleAtPosition).toEqual({ name: "start", index: 0 });

            const graph = buildATNGraph(snapshot.lexer, snapshot.parser, "start");
            expect(graph).toBeDefined();
            expect(graph?.nodes.length).toBeGreaterThan(0);

            const diagram = await service.getRailroadDiagram(uri, "start", {});
            expect(diagram.diagram.kind).toBe("diagram");
            expect(diagram.wrapped).toBe(false);
        } finally {
            fs.rmSync(outputDir, { recursive: true, force: true });
        }
    });

    it("Returns completion items and formatting edits", async () => {
        const source = "grammar F;\nmain: A|B ;\nA:'a';\nB:'b';\n";
        const formatUri = openGrammar("tests/backend/test-data/formatTest.g4", source);
        const edits = await service.formatDocument(formatUri, { indentWidth: 4, columnLimit: 80 }, {
            start: { line: 0, character: 0 },
            end: { line: 4, character: 0 },
        });
        expect(edits).toHaveLength(1);
        expect(edits[0].newText).toBe("grammar F;\nmain: A | B;\nA: 'a';\nB: 'b';");
        expect(edits[0].range).toEqual({
            start: { line: 0, character: 0 },
            end: { line: 4, character: 0 },
        });

        const completionSource = [
            "grammar completionTest;",
            "options { }",
            "main:  ;",
            "expr: id (Plus id)*;",
            "id: ID;",
            "ID: [a-z]+;",
            "INT: [0-9]+;",
            "Plus: '+';",
            "WS: [ \\t\\r\\n]+ -> skip;",
        ].join("\n");
        const completionUri = openGrammar("tests/backend/test-data/completionTest.g4", completionSource);
        const candidates = await service.getCompletion(completionUri, { line: 1, character: 10 });
        expect(candidates).toHaveLength(7);
        expect(candidates.map((candidate) => {
            return candidate.label;
        })).toEqual(expect.arrayContaining(["superClass", "language", "tokenVocab"]));
    });

    it("Lists actions with type filtering", async () => {
        const uri = openGrammar(parserGrammar);
        const actions = await service.getActions(uri);
        expect(actions.length).toBeGreaterThan(0);

        const namedActions = await service.getActions(uri, CodeActionType.GlobalNamed);
        expect(namedActions.length).toBeGreaterThan(0);
        expect(namedActions.every((action) => {
            return action.kind === SymbolKind.GlobalNamedAction;
        })).toBe(true);
    });

    it("Lists only source actions and predicates for left-recursive rules", async () => {
        const source = [
            "grammar leftRecursiveActions;",
            "start: expr EOF;",
            "expr: {flag()}? expr Plus expr",
            "    | expr Star expr",
            "    | INT { report(); }",
            "    ;",
            "INT: [0-9]+;",
            "Plus: '+';",
            "Star: '*';",
            "WS: [ \\t\\r\\n]+ -> skip;",
        ].join("\n");
        const uri = openGrammar("tests/backend/test-data/leftRecursiveActions.g4", source);

        const parserActions = await service.getActions(uri, CodeActionType.ParserAction);
        expect(parserActions.map((action) => {
            return action.description;
        })).toEqual(["{ report(); }"]);
        expect(parserActions[0].definition?.range.start.line).toBe(4);

        const parserPredicates = await service.getActions(uri, CodeActionType.ParserPredicate);
        expect(parserPredicates.map((predicate) => {
            return predicate.description;
        })).toEqual(["{flag()}"]);
        expect(parserPredicates[0].definition?.range.start.line).toBe(2);

        const leftRecursionPredicates = await service.getLeftRecursionPredicates(uri);
        expect(leftRecursionPredicates).toHaveLength(1);
        expect(leftRecursionPredicates[0].predicate).toBe("precpred(_ctx, 2)");
        expect(leftRecursionPredicates[0].range.start.line).toBe(3);
    });

    it("Runs lex and parse tests on the analysis snapshot", async () => {
        const actionFile = "tests/backend/test-data/actions.js";
        const predicateUri = openGrammar("tests/backend/test-data/lexerPredicate.g4");
        expect(await service.lexTestInput(predicateUri, "a")).toEqual({
            tokenNames: ["A", "EOF"],
            error: "",
        });
        expect(await service.lexTestInput(predicateUri, "a", actionFile)).toEqual({
            tokenNames: ["B", "EOF"],
            error: "",
        });
        const lexError = await service.lexTestInput(predicateUri, "x");
        expect(lexError.tokenNames).toEqual(["EOF"]);
        expect(lexError.error).toContain("Lexer error (1, 1)");

        const sentencesUri = openGrammar("tests/backend/test-data/sentences.g4");
        expect(await service.parseTestInput(sentencesUri, "0,0", "plusLoop")).toEqual({ errors: [] });
        const parseError = await service.parseTestInput(sentencesUri, "0,", "plusLoop");
        expect(parseError.errors).toHaveLength(1);
        expect(parseError.errors[0]).toContain("Parser error");

        const debuggerUri = openGrammar("tests/backend/test-data/debugger.g4");
        expect(await service.parseTestInput(debuggerUri, "(1)", "start")).toEqual({ errors: [] });
        const predicateErrors = await service.parseTestInput(debuggerUri, "(1)", "start", actionFile);
        expect(predicateErrors.errors.length).toBeGreaterThan(0);

        const parserUri = openGrammar(parserGrammar);
        expect(await service.lexTestInput(parserUri, "")).toEqual({ tokenNames: ["EOF"], error: "" });
        const parserErrors = await service.parseTestInput(parserUri, "", "stat");
        expect(parserErrors.errors.length).toBeGreaterThan(0);
    });

    it("Generates sentences from the analysis snapshot and reports invalid requests", async () => {
        const sentencesUri = openGrammar("tests/backend/test-data/sentences.g4");
        const sentences: string[] = [];
        for await (const sentence of service.generateSentences(sentencesUri, "plusLoop", {
            count: 2,
            ruleMappings: {
                DIGITS: "1",
                COMMA: ",",
            },
        })) {
            sentences.push(sentence);
        }
        expect(sentences).toHaveLength(2);
        for (const sentence of sentences) {
            expect(sentence).toContain(",");
        }

        expect(() => {
            service.generateSentences(sentencesUri, "", {});
        }).toThrow("[No rule specified]");
        expect(() => {
            service.generateSentences(sentencesUri, "missingRule", {});
        }).toThrow("[Undefined rule]");

        const lexerUri = openGrammar("tests/backend/test-data/lexerPredicate.g4");
        expect(() => {
            service.generateSentences(lexerUri, "MISSING", {});
        }).toThrow("[Virtual or undefined token]");

        const parserUri = openGrammar(parserGrammar);
        const parserSentences: string[] = [];
        for await (const sentence of service.generateSentences(parserUri, "stat", { count: 1 })) {
            parserSentences.push(sentence);
        }
        expect(parserSentences).toHaveLength(1);
        expect(parserSentences[0].length).toBeGreaterThan(0);

        const missingUri = toUri("tests/backend/test-data/missing-language-service.g4");
        expect(await service.lexTestInput(missingUri, "a")).toEqual({
            tokenNames: [],
            error: `Grammar not available: ${missingUri}`,
        });
        expect(await service.parseTestInput(missingUri, "a", "rule")).toEqual({
            errors: [`Grammar not available: ${missingUri}`],
        });
        expect(() => {
            service.generateSentences(missingUri, "rule", {});
        }).toThrow(`Grammar not available: ${missingUri}`);
    });

    it("Honors negated sets when generating sentences", async () => {
        const source = [
            "grammar negation;",
            "",
            "start: NOT_A;",
            "",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "A: 'a';",
            "NOT_A: ~'a';",
        ].join("\n");
        const uri = openGrammar("tests/backend/test-data/negation.g4", source);

        const lexerSentences: string[] = [];
        for await (const sentence of service.generateSentences(uri, "NOT_A", { count: 20 })) {
            lexerSentences.push(sentence.trim());
        }
        expect(lexerSentences.some((sentence) => {
            return sentence.length === 1 && sentence !== "a";
        })).toBe(true);
        expect(lexerSentences.every((sentence) => {
            return sentence !== "a";
        })).toBe(true);

        const parserSentences: string[] = [];
        for await (const sentence of service.generateSentences(uri, "start", { count: 10 })) {
            parserSentences.push(sentence.trim());
        }
        for (const sentence of parserSentences) {
            expect(sentence.length).toBe(1);
            expect(sentence).not.toBe("a");
            expect(await service.parseTestInput(uri, sentence, "start")).toEqual({ errors: [] });
        }
    });

    it("Resolves rule definitions across full rules and inside rule bodies", async () => {
        const source = [
            "grammar ruleRanges;",
            "",
            "start: expression EOF;",
            "",
            "expression",
            "    : NUMBER",
            "    | ID",
            "    ;",
            "",
            "fragment LETTER: [a-z];",
            "ID: LETTER+;",
            "NUMBER: [0-9]+;",
        ].join("\n");
        const uri = openGrammar("tests/backend/test-data/ruleRanges.g4", source);
        const info = await service.getGrammarInfo(uri);
        const startRule = info.rules.find((rule) => {
            return rule.name === "start";
        });
        expect(startRule?.definition?.text).toBe("start: expression EOF;");
        expect(startRule?.definition?.range).toEqual({
            start: { line: 2, character: 0 },
            end: { line: 2, character: 22 },
        });

        const expressionRule = info.rules.find((rule) => {
            return rule.name === "expression";
        });
        expect(expressionRule?.definition?.text)
            .toBe("expression\n    : NUMBER\n    | ID\n    ;");
        expect(expressionRule?.definition?.range).toEqual({
            start: { line: 4, character: 0 },
            end: { line: 7, character: 5 },
        });

        const fragmentRule = info.rules.find((rule) => {
            return rule.name === "LETTER";
        });
        expect(fragmentRule?.definition?.text).toBe("fragment LETTER: [a-z];");
        expect(fragmentRule?.definition?.range).toEqual({
            start: { line: 9, character: 0 },
            end: { line: 9, character: 23 },
        });

        expect(await service.getRuleAtPosition(uri, { line: 2, character: 3 }))
            .toEqual({ name: "start", index: 0 });
        expect(await service.getRuleAtPosition(uri, { line: 5, character: 6 }))
            .toEqual({ name: "expression", index: 1 });
        expect(await service.getRuleAtPosition(uri, { line: 9, character: 3 }))
            .toMatchObject({ name: "LETTER" });
    });
});
