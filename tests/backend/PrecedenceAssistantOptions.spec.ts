/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import {
    parsePrecedenceAssistantEditorState, parsePrecedenceOperators,
} from "../../src/webview-scripts/PrecedenceAssistantOptions.js";

describe("Precedence Assistant Options", () => {
    it("keeps valid operator entries and normalizes labels", () => {
        const operators = parsePrecedenceOperators([
            {
                operator: "PLUS", arity: "infix", associativity: "left", level: 2, label: "Add",
            },
            { operator: "MINUS", arity: "prefix", associativity: "right", level: 1 },
            { operator: "INC", arity: "postfix", associativity: "left", level: 3, label: 42 },
        ]);

        expect(operators).toEqual([
            {
                operator: "PLUS", arity: "infix", associativity: "left", level: 2, label: "Add",
            },
            { operator: "MINUS", arity: "prefix", associativity: "right", level: 1 },
            { operator: "INC", arity: "postfix", associativity: "left", level: 3 },
        ]);
    });

    it("drops malformed operator entries", () => {
        expect(parsePrecedenceOperators(undefined)).toEqual([]);
        expect(parsePrecedenceOperators("PLUS")).toEqual([]);
        expect(parsePrecedenceOperators([
            null,
            { operator: 42, arity: "infix", associativity: "left", level: 1 },
            { operator: "PLUS", arity: "binary", associativity: "left", level: 1 },
            { operator: "PLUS", arity: "infix", associativity: "both", level: 1 },
            { operator: "PLUS", arity: "infix", associativity: "left", level: "1" },
        ])).toEqual([]);
    });

    it("parses editor state and rejects missing required fields", () => {
        expect(parsePrecedenceAssistantEditorState({
            ruleName: "expr",
            primary: "INT",
            operators: [{ operator: "PLUS", arity: "infix", associativity: "left", level: 1 }],
        })).toEqual({
            ruleName: "expr",
            primary: "INT",
            operators: [{ operator: "PLUS", arity: "infix", associativity: "left", level: 1 }],
        });
        expect(parsePrecedenceAssistantEditorState(undefined)).toBeUndefined();
        expect(parsePrecedenceAssistantEditorState({ ruleName: "expr" })).toBeUndefined();
        expect(parsePrecedenceAssistantEditorState({ ruleName: "expr", primary: 42 })).toBeUndefined();
    });
});
