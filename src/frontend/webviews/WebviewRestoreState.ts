/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { createHash } from "node:crypto";

export interface IWebviewRestoreState {
    title: string;
    fullList?: boolean;
    ruleName?: string;
    ruleIndex?: number;
}

/**
 * Handles persistence keys and validation for webviews that are restored when their grammar is opened again.
 */
export class WebviewRestoreState {
    /**
     * Computes the workspace state key under which the webview state for a grammar is stored.
     *
     * @param kind The webview kind (for example "rrd").
     * @param filePath The path of the grammar file.
     *
     * @returns The workspace state key.
     */
    public static keyFor(kind: string, filePath: string): string {
        const hash = createHash("md5").update(filePath).digest("hex");

        return `antlr4.webview.${kind}.${hash}`;
    }

    /**
     * Validates and normalizes a stored webview state entry.
     *
     * @param value The value read from the workspace state.
     *
     * @returns The parsed state or undefined when the value is invalid.
     */
    public static parse(value: unknown): IWebviewRestoreState | undefined {
        if (!value || typeof value !== "object") {
            return undefined;
        }

        const source = value as Record<string, unknown>;
        if (typeof source.title !== "string") {
            return undefined;
        }

        const state: IWebviewRestoreState = { title: source.title };
        if (typeof source.fullList === "boolean") {
            state.fullList = source.fullList;
        }

        if (typeof source.ruleName === "string") {
            state.ruleName = source.ruleName;
        }

        if (typeof source.ruleIndex === "number") {
            state.ruleIndex = source.ruleIndex;
        }

        return state;
    }
}
