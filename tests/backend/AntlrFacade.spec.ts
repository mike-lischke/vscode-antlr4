/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { CodeActionType, DiagnosticType, GrammarType, SymbolKind } from "../../src/types.js";

describe("AntlrFacade", () => {
    const parserFile = "tests/backend/test-data/TParser.g4";
    const lexerFile = "tests/backend/test-data/TLexer.g4";
    const combinedFile = "tests/backend/test-data/t.g4";

    let backend: AntlrFacade;

    beforeAll(() => {
        AntlrFacade.initialize();
    });

    beforeEach(() => {
        backend = new AntlrFacade(".", process.cwd());
    });

    it("Tracks loaded contexts and reference counts", () => {
        const file = "tests/backend/test-data/lifecycle.g4";
        const source = "grammar lifecycle; start: TOKEN; TOKEN: 'x';";

        expect(backend.getSelfDiagnostics().contextCount).toBe(0);

        const first = backend.loadGrammar(file, source);
        expect(backend.getSelfDiagnostics().contextCount).toBe(1);
        expect(backend.loadGrammar(file, source)).toBe(first);
        expect(backend.getSelfDiagnostics().contextCount).toBe(1);

        backend.releaseGrammar(file);
        expect(backend.getSelfDiagnostics().contextCount).toBe(1);

        backend.releaseGrammar(file);
        expect(backend.getSelfDiagnostics().contextCount).toBe(0);
    });

    it("Loads and releases imported grammars", () => {
        backend.loadGrammar(parserFile);
        expect(backend.getSelfDiagnostics().contextCount).toBe(2);
        expect(backend.getDependencies(parserFile)).toEqual([lexerFile]);
        expect(backend.getDependencies(lexerFile)).toEqual([]);

        backend.releaseGrammar(parserFile);
        expect(backend.getSelfDiagnostics().contextCount).toBe(0);
    });

    it("Resolves grammar files relative to the extension directory", () => {
        const nestedBackend = new AntlrFacade(".", path.join(process.cwd(), "tests/backend"));
        try {
            nestedBackend.loadGrammar("test-data/TParser.g4");
            expect(nestedBackend.getDiagnostics("test-data/TParser.g4")).toHaveLength(0);
            expect(nestedBackend.getDependencies("test-data/TParser.g4")).toEqual(["test-data/TLexer.g4"]);
        } finally {
            nestedBackend.releaseGrammar("test-data/TParser.g4");
        }

        expect(nestedBackend.getSelfDiagnostics().contextCount).toBe(0);
    });

    it("Resolves token vocabulary symbols to their dependency grammar", () => {
        backend.loadGrammar(parserFile);
        try {
            const info = backend.listTopLevelSymbols(parserFile, true).find((entry) => {
                return entry.kind === SymbolKind.TokenVocab;
            });
            expect(info).toMatchObject({
                name: "tokenVocab",
                source: lexerFile,
            });
            expect(info?.definition?.text).toBe("lexer grammar TLexer;");
        } finally {
            backend.releaseGrammar(parserFile);
        }
    });

    it("Reports context details and metadata", () => {
        backend.loadGrammar(parserFile);
        expect(backend.getContextDetails(parserFile)).toEqual({
            type: GrammarType.Parser,
            unreferencedRules: ["main", "conquer", "special2", "array", "idarray", "any"],
            imports: ["TLexer"],
        });

        expect(backend.getContextDetails(lexerFile)).toEqual({
            type: GrammarType.Lexer,
            unreferencedRules: ["Minus", "Dollar", "Ampersand", "Any", "Comment", "WS", "WS2"],
            imports: [],
        });

        backend.loadGrammar(combinedFile);
        expect(backend.getContextDetails(combinedFile)).toEqual({
            type: GrammarType.Combined,
            unreferencedRules: ["x", "y", "D"],
            imports: [],
        });
        expect(backend.getDependencies(combinedFile)).toEqual([]);
        expect(backend.getDependencies("tests/backend/test-data/nonexisting.g4")).toEqual([]);

        // Without a generation run no interpreter data (and hence no metadata) is available.
        expect(backend.getLexerVocabulary(combinedFile)).toBeUndefined();
        expect(backend.getRuleList(combinedFile)).toBeUndefined();
        expect(backend.getChannels(combinedFile)).toBeUndefined();
        expect(backend.getModes(combinedFile)).toBeUndefined();

        backend.releaseGrammar(combinedFile);
        backend.releaseGrammar(parserFile);
    });

    it("Reports antlr-ng grammar diagnostics and errors", async () => {
        const outputDir = "generated-facade-diagnostics";
        try {
            backend.loadGrammar(combinedFile);
            expect(backend.getDiagnostics(combinedFile)).toEqual([]);

            await backend.generate(combinedFile, { outputDir, language: "Java" });
            const diagnostics = backend.getDiagnostics(combinedFile);
            expect(diagnostics).toHaveLength(2);
            expect(diagnostics[0]).toMatchObject({
                type: DiagnosticType.Error,
                message: "BLAH is not a recognized channel name",
                range: {
                    start: { row: 8, column: 18 },
                    end: { row: 8, column: 22 },
                },
            });
            expect(diagnostics[1]).toMatchObject({
                type: DiagnosticType.Warning,
                message: "implicit definition of token ZZ in parser",
                range: {
                    start: { row: 3, column: 3 },
                    end: { row: 3, column: 5 },
                },
            });
            expect(backend.hasErrors(combinedFile)).toBe(true);

            backend.loadGrammar(parserFile);
            expect(backend.getDiagnostics(parserFile)).toEqual([]);
            expect(backend.hasErrors(parserFile)).toBe(false);
            expect(backend.getDiagnostics(lexerFile)).toEqual([]);
            expect(backend.hasErrors(lexerFile)).toBe(false);
        } finally {
            backend.releaseGrammar(combinedFile);
            backend.releaseGrammar(parserFile);
            fs.rmSync(outputDir, { recursive: true, force: true });
        }
    });

    it("Lists actions and predicates with counts", () => {
        backend.loadGrammar(parserFile);

        const parserCounts = backend.getActionCounts(parserFile);
        expect(parserCounts.size).toBe(6);
        expect(parserCounts.get(CodeActionType.GlobalNamed)).toBe(27);
        expect(parserCounts.get(CodeActionType.LocalNamed)).toBe(4);
        expect(parserCounts.get(CodeActionType.ParserAction)).toBe(2);
        expect(parserCounts.get(CodeActionType.LexerAction)).toBe(0);
        expect(parserCounts.get(CodeActionType.ParserPredicate)).toBe(2);
        expect(parserCounts.get(CodeActionType.LexerPredicate)).toBe(0);

        const globalActions = backend.listActions(parserFile, CodeActionType.GlobalNamed);
        expect(globalActions).toHaveLength(27);
        expect(globalActions[0]).toMatchObject({
            kind: SymbolKind.GlobalNamedAction,
            name: "parser::header",
            source: parserFile,
        });
        expect(globalActions[26].name).toBe("parser::basevisitordefinitions");

        const localActions = backend.listActions(parserFile, CodeActionType.LocalNamed);
        expect(localActions.map((action) => {
            return action.name;
        })).toEqual(["and_", "and_", "special", "special"]);
        expect(localActions.map((action) => {
            return action.description;
        })).toEqual(["{ doInit(); }", "{ doAfter(); }", "{ doInit(); }", "{ doAfter(); }"]);

        const parserActions = backend.listActions(parserFile, CodeActionType.ParserAction);
        expect(parserActions.map((action) => {
            return [action.kind, action.name, action.description];
        })).toEqual([
            [SymbolKind.ParserAction, "", "{ myAction(); }"],
            [SymbolKind.ParserAction, "", "{ $ID.text; }"],
        ]);

        const parserPredicates = backend.listActions(parserFile, CodeActionType.ParserPredicate);
        expect(parserPredicates.map((action) => {
            return action.description;
        })).toEqual(["{doesItBlend()}", "{doesItBlend()}"]);

        const lexerCounts = backend.getActionCounts(lexerFile);
        expect(lexerCounts.get(CodeActionType.GlobalNamed)).toBe(7);
        expect(lexerCounts.get(CodeActionType.LocalNamed)).toBe(0);
        expect(lexerCounts.get(CodeActionType.LexerAction)).toBe(2);
        expect(lexerCounts.get(CodeActionType.LexerPredicate)).toBe(3);

        expect(backend.listActions(lexerFile, CodeActionType.GlobalNamed)).toHaveLength(7);
        expect(backend.listActions(lexerFile, CodeActionType.LexerAction).map((action) => {
            return action.description;
        })).toEqual(["{ myFooLexerAction(); }", "{ myBarLexerAction(); }"]);
        expect(backend.listActions(lexerFile, CodeActionType.LexerPredicate).map((action) => {
            return action.description;
        })).toEqual(["{canTestFoo()}", "{isItFoo()}", "{isItBar()}"]);

        backend.releaseGrammar(parserFile);
    });

    it("Finds symbol occurrences and reference counts", () => {
        backend.loadGrammar(parserFile);

        expect(backend.countReferences(parserFile, "expr")).toBe(14);
        const occurrences = backend.getSymbolOccurrences(parserFile, "expr");
        expect(occurrences).toHaveLength(15);
        expect(occurrences[0]).toMatchObject({
            kind: SymbolKind.ParserRule,
            name: "expr",
            source: parserFile,
        });
        expect(occurrences[0].definition?.range.start).toEqual({ row: 100, column: 0 });
        expect(occurrences.slice(1).every((entry) => {
            return entry.kind === SymbolKind.RuleReference;
        })).toBe(true);
        expect(occurrences[1].definition?.range.start).toEqual({ row: 96, column: 6 });

        backend.releaseGrammar(parserFile);
    });
});
