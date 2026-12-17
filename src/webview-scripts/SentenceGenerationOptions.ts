/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IRuleMappings, ISentenceGenerationOptions } from "../types.js";

export const maxSentenceCount = 1000;

export const defaultSentenceGenerationOptions: Required<ISentenceGenerationOptions> = {
    count: 1,
    convergenceFactor: 0.25,
    minParserIterations: 0,
    maxParserIterations: 1,
    minLexerIterations: 0,
    maxLexerIterations: 10,
    maxRecursions: 3,
    maxRecursionLabel: "⨱",
    ruleMappings: {},
    actionFile: "",
};

export interface ISentenceGenerationOptionsResult {
    options?: ISentenceGenerationOptions;
    error?: string;
}

export interface IRuleMappingsResult {
    mappings?: IRuleMappings;
    error?: string;
}

const toNumber = (value: unknown): number => {
    if (typeof value === "number") {
        return value;
    }

    if (typeof value === "string" && value.trim().length > 0) {
        return Number(value);
    }

    return Number.NaN;
};

const readNumber = (value: unknown, label: string, defaultValue: number): number | string => {
    if (value === undefined) {
        return defaultValue;
    }

    const result = toNumber(value);
    if (!Number.isFinite(result)) {
        return `${label} must be a number.`;
    }

    return result;
};

const parseRuleMappingsValue = (value: unknown): IRuleMappings | string => {
    if (value === undefined) {
        return {};
    }

    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return "Rule mappings must be a JSON object.";
    }

    const mappings: IRuleMappings = {};
    const entries = Object.entries(value as Record<string, unknown>);
    for (const [key, entry] of entries) {
        if (typeof entry === "string") {
            mappings[key] = entry;
            continue;
        }

        if (Array.isArray(entry)) {
            const values: string[] = [];
            for (const item of entry as unknown[]) {
                if (typeof item !== "string") {
                    return `Rule mapping for "${key}" must contain only strings.`;
                }

                values.push(item);
            }

            mappings[key] = values;
            continue;
        }

        return `Rule mapping for "${key}" must be a string or an array of strings.`;
    }

    return mappings;
};

/**
 * Parses the rule mappings JSON editor content.
 *
 * @param text The JSON text entered by the user.
 *
 * @returns The parsed mappings or an error message.
 */
export const parseRuleMappingsText = (text: string): IRuleMappingsResult => {
    const trimmed = text.trim();
    if (trimmed.length === 0) {
        return { mappings: {} };
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(trimmed) as unknown;
    } catch (reason: unknown) {
        const message = reason instanceof Error ? reason.message : String(reason);

        return { error: `Rule mappings must be valid JSON: ${message}` };
    }

    const mappings = parseRuleMappingsValue(parsed);
    if (typeof mappings === "string") {
        return { error: mappings };
    }

    return { mappings };
};

/**
 * Validates and normalizes sentence generation options from the webview.
 *
 * @param raw The raw options sent by the webview or loaded from workspace state.
 *
 * @returns The normalized options or an error message.
 */
export const validateSentenceGenerationOptions = (raw: unknown): ISentenceGenerationOptionsResult => {
    const input = raw !== null && typeof raw === "object" && !Array.isArray(raw)
        ? raw as Record<string, unknown>
        : {};

    const count = readNumber(input.count, "Number of sentences", defaultSentenceGenerationOptions.count);
    if (typeof count === "string") {
        return { error: count };
    }

    if (!Number.isInteger(count) || count < 1 || count > maxSentenceCount) {
        return { error: `Number of sentences must be an integer between 1 and ${maxSentenceCount}.` };
    }

    const convergenceFactor = readNumber(input.convergenceFactor, "Convergence factor",
        defaultSentenceGenerationOptions.convergenceFactor);
    if (typeof convergenceFactor === "string") {
        return { error: convergenceFactor };
    }

    if (convergenceFactor <= 0 || convergenceFactor > 1) {
        return { error: "Convergence factor must be greater than 0 and at most 1." };
    }

    const minParserIterations = readNumber(input.minParserIterations, "Minimum parser iterations",
        defaultSentenceGenerationOptions.minParserIterations);
    if (typeof minParserIterations === "string") {
        return { error: minParserIterations };
    }

    if (!Number.isInteger(minParserIterations) || minParserIterations < 0) {
        return { error: "Minimum parser iterations must be a non-negative integer." };
    }

    const maxParserIterations = readNumber(input.maxParserIterations, "Maximum parser iterations",
        Math.max(defaultSentenceGenerationOptions.maxParserIterations, minParserIterations + 1));
    if (typeof maxParserIterations === "string") {
        return { error: maxParserIterations };
    }

    if (!Number.isInteger(maxParserIterations) || maxParserIterations <= minParserIterations) {
        return { error: "Maximum parser iterations must be an integer greater than the minimum." };
    }

    const minLexerIterations = readNumber(input.minLexerIterations, "Minimum lexer iterations",
        defaultSentenceGenerationOptions.minLexerIterations);
    if (typeof minLexerIterations === "string") {
        return { error: minLexerIterations };
    }

    if (!Number.isInteger(minLexerIterations) || minLexerIterations < 0) {
        return { error: "Minimum lexer iterations must be a non-negative integer." };
    }

    const maxLexerIterations = readNumber(input.maxLexerIterations, "Maximum lexer iterations",
        Math.max(defaultSentenceGenerationOptions.maxLexerIterations, minLexerIterations + 10));
    if (typeof maxLexerIterations === "string") {
        return { error: maxLexerIterations };
    }

    if (!Number.isInteger(maxLexerIterations) || maxLexerIterations <= minLexerIterations) {
        return { error: "Maximum lexer iterations must be an integer greater than the minimum." };
    }

    const maxRecursions = readNumber(input.maxRecursions, "Maximum recursions",
        defaultSentenceGenerationOptions.maxRecursions);
    if (typeof maxRecursions === "string") {
        return { error: maxRecursions };
    }

    if (!Number.isInteger(maxRecursions) || maxRecursions < 1) {
        return { error: "Maximum recursions must be an integer greater than or equal to 1." };
    }

    let maxRecursionLabel = defaultSentenceGenerationOptions.maxRecursionLabel;
    if (input.maxRecursionLabel !== undefined) {
        if (typeof input.maxRecursionLabel !== "string") {
            return { error: "Maximum recursion label must be a string." };
        }

        if (input.maxRecursionLabel.trim().length > 0) {
            maxRecursionLabel = input.maxRecursionLabel;
        }
    }

    const ruleMappings = parseRuleMappingsValue(input.ruleMappings);
    if (typeof ruleMappings === "string") {
        return { error: ruleMappings };
    }

    let actionFile = "";
    if (input.actionFile !== undefined) {
        if (typeof input.actionFile !== "string") {
            return { error: "Action file must be a string." };
        }

        actionFile = input.actionFile.trim();
    }

    return {
        options: {
            count,
            convergenceFactor,
            minParserIterations,
            maxParserIterations,
            minLexerIterations,
            maxLexerIterations,
            maxRecursions,
            maxRecursionLabel,
            ruleMappings,
            actionFile,
        },
    };
};
