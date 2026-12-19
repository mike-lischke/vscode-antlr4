/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import {
    defaultParserGenerationSettings, normalizeParserGenerationSettings, parserGenerationLanguageValues,
    parserGenerationSettingsEqual,
} from "../../src/webview-scripts/ParserGenerationOptions.js";

describe("Parser Generation Options", () => {
    it("uses the defaults for missing or invalid settings", () => {
        const defaults = {
            outputDir: "generated",
            importDir: "imports",
            package: "org.example",
            language: "Java",
            listeners: true,
            visitors: false,
        };

        expect(normalizeParserGenerationSettings(undefined, defaults)).toEqual(defaults);
        expect(normalizeParserGenerationSettings({
            outputDir: 42,
            importDir: null,
            package: false,
            language: [],
            listeners: "yes",
            visitors: 1,
        }, defaults)).toEqual(defaults);
        expect(normalizeParserGenerationSettings({
            language: "Go",
            listeners: false,
        }, defaults)).toEqual({
            ...defaults,
            language: "Go",
            listeners: false,
        });
    });

    it("keeps valid values, including empty strings and disabled flags", () => {
        expect(normalizeParserGenerationSettings({
            outputDir: "gen",
            importDir: "",
            package: "",
            language: "TypeScript",
            listeners: false,
            visitors: true,
        }, defaultParserGenerationSettings)).toEqual({
            outputDir: "gen",
            importDir: "",
            package: "",
            language: "TypeScript",
            listeners: false,
            visitors: true,
        });
    });

    it("detects equal and different parser generation settings", () => {
        const settings = {
            outputDir: "gen",
            importDir: "imports",
            package: "org.example",
            language: "TypeScript",
            listeners: true,
            visitors: false,
        };

        expect(parserGenerationSettingsEqual(settings, { ...settings })).toBe(true);
        const changed: Array<Partial<typeof settings>> = [
            { outputDir: "" },
            { importDir: "" },
            { package: "" },
            { language: "Java" },
            { listeners: false },
            { visitors: true },
        ];
        for (const change of changed) {
            expect(parserGenerationSettingsEqual(settings, { ...settings, ...change })).toBe(false);
        }
    });

    it("builds language options with default entry and preserves unlisted values", () => {
        expect(parserGenerationLanguageValues(["Java", "TypeScript"], "")).toEqual(["", "Java", "TypeScript"]);
        expect(parserGenerationLanguageValues(["Java", "TypeScript"], "TypeScript"))
            .toEqual(["", "Java", "TypeScript"]);
        expect(parserGenerationLanguageValues(["Java", "TypeScript"], "JavaScript"))
            .toEqual(["", "Java", "TypeScript", "JavaScript"]);
    });
});
