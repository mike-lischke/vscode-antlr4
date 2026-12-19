/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { WebviewRestoreState } from "../../src/frontend/webviews/WebviewRestoreState.js";

describe("Webview Restore State", () => {
    it("builds stable workspace state keys per view kind and grammar", () => {
        const key = WebviewRestoreState.keyFor("rrd", "/work/test.g4");
        expect(key).toMatch(/^antlr4\.webview\.rrd\.[0-9a-f]{32}$/);
        expect(key).toBe(WebviewRestoreState.keyFor("rrd", "/work/test.g4"));
        expect(key).not.toBe(WebviewRestoreState.keyFor("atn", "/work/test.g4"));
        expect(key).not.toBe(WebviewRestoreState.keyFor("rrd", "/work/other.g4"));
    });

    it("parses stored webview state", () => {
        expect(WebviewRestoreState.parse({
            title: "RRD: test.g4",
            fullList: true,
            ruleName: "start",
            ruleIndex: 2,
        })).toEqual({
            title: "RRD: test.g4",
            fullList: true,
            ruleName: "start",
            ruleIndex: 2,
        });
    });

    it("rejects invalid states and drops invalid fields", () => {
        expect(WebviewRestoreState.parse(undefined)).toBeUndefined();
        expect(WebviewRestoreState.parse(null)).toBeUndefined();
        expect(WebviewRestoreState.parse("RRD: test.g4")).toBeUndefined();
        expect(WebviewRestoreState.parse({})).toBeUndefined();
        expect(WebviewRestoreState.parse({ title: 42 })).toBeUndefined();
        expect(WebviewRestoreState.parse({
            title: "ATN: test.g4",
            fullList: "yes",
            ruleName: 5,
            ruleIndex: "3",
        })).toEqual({ title: "ATN: test.g4" });
    });
});
