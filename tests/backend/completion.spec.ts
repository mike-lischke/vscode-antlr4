/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { SymbolKind } from "../../src/types.js";

describe("Code Completion", () => {
    const backend = new AntlrFacade(".", process.cwd());
    const grammarFile = "tests/backend/test-data/completionTest.g4";
    const source = [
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

    beforeAll(() => {
        backend.loadGrammar(grammarFile, source);
    });

    afterAll(() => {
        backend.releaseGrammar(grammarFile);
    });

    it("Completes grammar options", async () => {
        const candidates = await backend.getCodeCompletionCandidates(grammarFile, 10, 2);
        expect(candidates).toHaveLength(7);
        expect(candidates.map((candidate) => {
            return [candidate.kind, candidate.name];
        })).toEqual([
            [SymbolKind.Option, "superClass"],
            [SymbolKind.Option, "language"],
            [SymbolKind.Option, "tokenVocab"],
            [SymbolKind.Option, "TokenLabelType"],
            [SymbolKind.Option, "contextSuperClass"],
            [SymbolKind.Option, "caseInsensitive"],
            [SymbolKind.Option, "exportMacro"],
        ]);
        expect(candidates.every((candidate) => {
            return candidate.source === grammarFile;
        })).toBe(true);
    });

    it("Completes parser rule elements", async () => {
        const candidates = await backend.getCodeCompletionCandidates(grammarFile, 8, 3);
        expect(candidates.map((candidate) => {
            return [candidate.kind, candidate.name];
        })).toEqual([
            [SymbolKind.Operator, "< key = value >"],
            [SymbolKind.Operator, "|"],
            [SymbolKind.ParserAction, "{ action code }"],
            [SymbolKind.ParserPredicate, "{ predicate }?"],
            [SymbolKind.LexerRule, "ID"],
            [SymbolKind.LexerRule, "INT"],
            [SymbolKind.LexerRule, "Plus"],
            [SymbolKind.LexerRule, "WS"],
            [SymbolKind.ParserRule, "main"],
            [SymbolKind.ParserRule, "expr"],
            [SymbolKind.ParserRule, "id"],
        ]);

        expect(candidates[0].description).toBe("Rule element option");
        expect(candidates[1].description).toBe("Rule alt separator");
    });

    it("Completes lexer rule elements", async () => {
        const candidates = await backend.getCodeCompletionCandidates(grammarFile, 14, 9);
        expect(candidates.map((candidate) => {
            return [candidate.kind, candidate.name];
        })).toEqual([
            [SymbolKind.Operator, "?"],
            [SymbolKind.Operator, "*"],
            [SymbolKind.Operator, "+"],
            [SymbolKind.Operator, "->"],
            [SymbolKind.Operator, "|"],
            [SymbolKind.ParserAction, "{ action code }"],
            [SymbolKind.LexerPredicate, "{ predicate }?"],
            [SymbolKind.LexerRule, "ID"],
            [SymbolKind.LexerRule, "INT"],
            [SymbolKind.LexerRule, "Plus"],
            [SymbolKind.LexerRule, "WS"],
        ]);
    });

    it("Completes lexer commands", async () => {
        const candidates = await backend.getCodeCompletionCandidates(grammarFile, 20, 9);
        expect(candidates.map((candidate) => {
            return [candidate.kind, candidate.name];
        })).toEqual([
            [SymbolKind.Keyword, "channel"],
            [SymbolKind.Keyword, "skip"],
            [SymbolKind.Keyword, "more"],
            [SymbolKind.Keyword, "mode"],
            [SymbolKind.Keyword, "push"],
            [SymbolKind.Keyword, "pop"],
        ]);
    });
});
