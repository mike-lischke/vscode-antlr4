/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { printableUnicodePoints, randomCodeBlocks } from "../../src/backend/Unicode.js";

describe("Unicode Helpers", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("Builds a printable BMP set", () => {
        const set = printableUnicodePoints({ limitToBMP: true });
        expect(set.contains(0x20)).toBe(true);
        expect(set.contains(0x41)).toBe(true);
        expect(set.contains(0xE9)).toBe(true);
        expect(set.contains(0x3C0)).toBe(true);
        expect(set.contains(0x0000)).toBe(false);
        expect(set.contains(0x000A)).toBe(false);
        expect(set.contains(0x0301)).toBe(false);
        expect(set.contains(0x0378)).toBe(false);
        expect(set.contains(0x00A0)).toBe(false);
        expect(set.contains(0xFE0F)).toBe(false);
        expect(set.contains(0x2028)).toBe(false);
        expect(set.contains(0x2029)).toBe(false);
        expect(set.contains(0xD800)).toBe(false);
        expect(set.contains(0xE000)).toBe(false);
        expect(set.contains(0xFFFF)).toBe(false);
        expect(set.contains(0x10000)).toBe(false);
    });

    it("Excludes CJK and right-to-left blocks", () => {
        const set = printableUnicodePoints({ excludeCJK: true, excludeRTL: true });
        expect(set.contains(0x4E00)).toBe(false);
        expect(set.contains(0x20000)).toBe(false);
        expect(set.contains(0x2B740)).toBe(false);
        expect(set.contains(0xAC00)).toBe(false);
        expect(set.contains(0x05D0)).toBe(false);
        expect(set.contains(0x0627)).toBe(false);
        expect(set.contains(0x0660)).toBe(false);
        expect(set.contains(0x0410)).toBe(true);
        expect(set.contains(0x0041)).toBe(true);
    });

    it("Restricts random character selection to common scripts", () => {
        const set = printableUnicodePoints({
            excludeCJK: true,
            excludeRTL: true,
            limitToBMP: true,
            restrictToCommonScripts: true,
        });
        expect(set.contains(0x41)).toBe(true);
        expect(set.contains(0x3C0)).toBe(true);
        expect(set.contains(0x0410)).toBe(true);
        expect(set.contains(0x2026)).toBe(true);
        expect(set.contains(0x1B89)).toBe(false);
        expect(set.contains(0x2B32D)).toBe(false);
        expect(set.contains(0x17757)).toBe(false);
        expect(set.contains(0x4E00)).toBe(false);
    });

    it("Includes line terminators on request", () => {
        const withoutLineTerminators = printableUnicodePoints({ limitToBMP: true });
        expect(withoutLineTerminators.contains(0x000A)).toBe(false);
        expect(withoutLineTerminators.contains(0x2028)).toBe(false);
        expect(withoutLineTerminators.contains(0x2029)).toBe(false);

        const withLineTerminators = printableUnicodePoints({ limitToBMP: true, includeLineTerminators: true });
        for (const codePoint of [0x0A, 0x0B, 0x0C, 0x0D, 0x85, 0x2028, 0x2029]) {
            expect(withLineTerminators.contains(codePoint)).toBe(true);
        }
    });

    it("Weights random code blocks", () => {
        vi.spyOn(Math, "random").mockReturnValue(0);

        const allBlocks = randomCodeBlocks();
        expect(allBlocks.contains(0x20)).toBe(true);
        expect(allBlocks.contains(0x0A)).toBe(false);
        expect(allBlocks.contains(0x0100)).toBe(false);

        const withoutLatin = randomCodeBlocks(new Map([["Basic Latin", 0]]));
        expect(withoutLatin.contains(0x20)).toBe(false);
        expect(withoutLatin.contains(0x80)).toBe(true);
    });
});
