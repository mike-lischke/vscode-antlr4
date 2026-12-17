/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TerminalNode, Token } from "antlr4ng";
import { describe, expect, it } from "vitest";

import { ContextSymbolTable } from "../../src/backend/ContextSymbolTable.js";
import { SemanticListener } from "../../src/backend/SemanticListener.js";
import { TokenSymbol } from "../../src/backend/parser-symbols/TokenSymbol.js";
import { LexerRuleSpecContext } from "../../src/parser/ANTLRv4Parser.js";
import { DiagnosticType, IDiagnosticEntry } from "../../src/types.js";

describe("SemanticListener", () => {
    it("Reports duplicate symbols from dependencies synchronously", () => {
        const dependency = new ContextSymbolTable("dependency", { allowDuplicateSymbols: true });
        dependency.addNewSymbolOfType(TokenSymbol, undefined, "DUP");

        const table = new ContextSymbolTable("main", { allowDuplicateSymbols: true });
        table.addDependencies(dependency);

        const diagnostics: IDiagnosticEntry[] = [];
        const listener = new SemanticListener(diagnostics, table);

        const token = {
            column: 1,
            line: 2,
            start: 10,
            stop: 13,
        } as unknown as Token;
        const terminal = {
            getText: () => {
                return "DUP";
            },
            symbol: token,
        } as unknown as TerminalNode;
        const context = {
            TOKEN_REF: () => {
                return terminal;
            },
        } as unknown as LexerRuleSpecContext;

        listener.exitLexerRuleSpec(context);

        expect(diagnostics).toEqual([{
            type: DiagnosticType.Error,
            message: "Duplicate symbol 'DUP'",
            range: {
                start: { column: 1, row: 2 },
                end: { column: 5, row: 2 },
            },
        }]);
    });
});
