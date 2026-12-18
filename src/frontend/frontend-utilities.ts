/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { Range } from "vscode";

import type { IRange } from "../language-service/api/types.js";

/**
 * Converts a language service range (0-based, end-exclusive) into a VS Code range.
 *
 * @param range The range to convert.
 *
 * @returns The VS Code range.
 */
export const toVSCodeRange = (range: IRange): Range => {
    return new Range(range.start.line, range.start.character, range.end.line, range.end.character);
};
