/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IPosition, IRange, ITextDocumentContentChange } from "../api/types.js";

/**
 * Computes the character offset for the given 0-based position in a text.
 *
 * @param text The text to inspect.
 * @param position The position to convert.
 *
 * @returns The character offset, clamped to the text length.
 */
export const offsetAt = (text: string, position: IPosition): number => {
    let line = 0;
    let offset = 0;
    while (line < position.line) {
        const newline = text.indexOf("\n", offset);
        if (newline < 0) {
            return text.length;
        }

        offset = newline + 1;
        line++;
    }

    return Math.min(offset + position.character, text.length);
};

/**
 * Computes the 0-based position for the given character offset in a text.
 *
 * @param text The text to inspect.
 * @param offset The character offset to convert.
 *
 * @returns The position, clamped to the text length.
 */
export const positionAt = (text: string, offset: number): IPosition => {
    const clamped = Math.max(0, Math.min(offset, text.length));
    const prefix = text.substring(0, clamped);
    const lines = prefix.split("\n");

    return {
        line: lines.length - 1,
        character: lines[lines.length - 1].length,
    };
};

/**
 * Applies a content change to the given text.
 *
 * @param text The original text.
 * @param change The change to apply.
 *
 * @returns The resulting text.
 */
export const applyTextChange = (text: string, change: ITextDocumentContentChange): string => {
    if (!change.range) {
        return change.text;
    }

    const start = offsetAt(text, change.range.start);
    const end = offsetAt(text, change.range.end);

    return text.substring(0, start) + change.text + text.substring(end);
};

export const rangeOffset = (text: string, range: IRange): [number, number] => {
    return [offsetAt(text, range.start), offsetAt(text, range.end)];
};
