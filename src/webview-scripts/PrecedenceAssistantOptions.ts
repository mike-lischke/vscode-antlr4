/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IPrecedenceAssistantEditorState, IPrecedenceOperator } from "./types.js";

const isOperatorArity = (value: unknown): value is IPrecedenceOperator["arity"] => {
    return value === "prefix" || value === "infix" || value === "postfix";
};

const isAssociativity = (value: unknown): value is IPrecedenceOperator["associativity"] => {
    return value === "left" || value === "right";
};

/**
 * Normalizes operator entries received from a webview or the workspace.
 *
 * @param value The raw operator list.
 *
 * @returns The valid operator entries.
 */
export const parsePrecedenceOperators = (value: unknown): IPrecedenceOperator[] => {
    const result: IPrecedenceOperator[] = [];
    if (!Array.isArray(value)) {
        return result;
    }

    for (const entry of value as unknown[]) {
        if (!entry || typeof entry !== "object") {
            continue;
        }

        const record = entry as Record<string, unknown>;
        if (typeof record.operator !== "string" || !isOperatorArity(record.arity)
            || !isAssociativity(record.associativity) || typeof record.level !== "number") {
            continue;
        }

        const operator: IPrecedenceOperator = {
            operator: record.operator,
            arity: record.arity,
            associativity: record.associativity,
            level: record.level,
        };
        if (typeof record.label === "string") {
            operator.label = record.label;
        }
        result.push(operator);
    }

    return result;
};

/**
 * Normalizes an editor state sent by the precedence assistant webview.
 *
 * @param value The raw state.
 *
 * @returns The normalized editor state, or undefined when required fields are missing.
 */
export const parsePrecedenceAssistantEditorState = (value: unknown):
    IPrecedenceAssistantEditorState | undefined => {
    if (!value || typeof value !== "object") {
        return undefined;
    }

    const record = value as Record<string, unknown>;
    if (typeof record.ruleName !== "string" || typeof record.primary !== "string") {
        return undefined;
    }

    return {
        ruleName: record.ruleName,
        primary: record.primary,
        operators: parsePrecedenceOperators(record.operators),
    };
};
