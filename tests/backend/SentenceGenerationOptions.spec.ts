/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import {
    defaultSentenceGenerationOptions, parseRuleMappingsText, validateSentenceGenerationOptions,
} from "../../src/webview-scripts/SentenceGenerationOptions.js";

describe("Sentence Generation Options", () => {
    it("fills in defaults for missing options", () => {
        expect(validateSentenceGenerationOptions(undefined)).toEqual({
            options: {
                ...defaultSentenceGenerationOptions,
                ruleMappings: {},
                actionFile: "",
            },
        });
    });

    it("accepts numeric strings and adjusts derived maxima", () => {
        const result = validateSentenceGenerationOptions({
            count: "5",
            convergenceFactor: "0.5",
            minParserIterations: "4",
            minLexerIterations: "3",
            maxRecursions: "2",
            maxRecursionLabel: "",
            ruleMappings: {
                DIGITS: "12345",
                SimpleIdentifier: ["Mike", "Mary"],
            },
            actionFile: " actions.js ",
        });

        expect(result).toEqual({
            options: {
                count: 5,
                convergenceFactor: 0.5,
                minParserIterations: 4,
                maxParserIterations: 5,
                minLexerIterations: 3,
                maxLexerIterations: 13,
                maxRecursions: 2,
                maxRecursionLabel: defaultSentenceGenerationOptions.maxRecursionLabel,
                ruleMappings: {
                    DIGITS: "12345",
                    SimpleIdentifier: ["Mike", "Mary"],
                },
                actionFile: "actions.js",
            },
        });
    });

    it("parses rule mappings JSON", () => {
        expect(parseRuleMappingsText("")).toEqual({ mappings: {} });
        expect(parseRuleMappingsText('{ "DIGITS": "12345", "Names": ["Mike"] }')).toEqual({
            mappings: {
                DIGITS: "12345",
                Names: ["Mike"],
            },
        });
        expect(parseRuleMappingsText("{ invalid }").error).toContain("must be valid JSON");
        expect(parseRuleMappingsText("[]").error).toContain("must be a JSON object");
        expect(parseRuleMappingsText('{ "DIGITS": 42 }').error).toContain("must be a string or an array");
        expect(parseRuleMappingsText('{ "DIGITS": ["123", 42] }').error).toContain("only strings");
    });

    it("rejects invalid numeric option combinations", () => {
        expect(validateSentenceGenerationOptions({ count: "0" }).error).toContain("between 1 and");
        expect(validateSentenceGenerationOptions({ convergenceFactor: "0" }).error).toContain("greater than 0");
        expect(validateSentenceGenerationOptions({
            minParserIterations: 2,
            maxParserIterations: 2,
        }).error).toContain("greater than the minimum");
        expect(validateSentenceGenerationOptions({
            minLexerIterations: 5,
            maxLexerIterations: 3,
        }).error).toContain("greater than the minimum");
        expect(validateSentenceGenerationOptions({ maxRecursions: "0" }).error).toContain("greater than or equal to 1");
    });
});
