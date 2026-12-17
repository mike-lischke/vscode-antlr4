/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { afterEach, describe, expect, it } from "vitest";

import { Log, type ILogChannel, type LogLevel } from "../../src/backend/Log.js";

describe("Log", () => {
    const lines: string[] = [];
    let shown = 0;
    const channel: ILogChannel = {
        appendLine: (value: string) => {
            lines.push(value);
        },
        show: () => {
            shown++;
        },
    };

    const setLevel = (level: LogLevel): void => {
        Log.updateLogLevel(level);
    };

    afterEach(() => {
        lines.length = 0;
        shown = 0;
        Log.updateLogLevel("none");
    });

    it("filters messages by log level", () => {
        Log.setChannel(channel);
        setLevel("none");
        Log.error("error");
        Log.warn("warn");
        Log.info("info");
        Log.debug("debug");
        expect(lines).toEqual([]);
        expect(shown).toBe(0);

        setLevel("error");
        Log.error("error");
        Log.warn("warn");
        Log.info("info");
        Log.debug("debug");
        expect(lines).toEqual(["error"]);
        expect(shown).toBe(1);

        lines.length = 0;
        setLevel("warn");
        Log.warn("warn");
        Log.info("info");
        Log.debug("debug");
        expect(lines).toEqual(["[warn] warn"]);

        lines.length = 0;
        setLevel("info");
        Log.info("info");
        Log.debug("debug");
        expect(lines).toEqual(["[info] info"]);

        lines.length = 0;
        setLevel("debug");
        Log.debug("debug");
        expect(lines).toEqual(["[debug] debug"]);
    });

    it("formats error values", () => {
        Log.setChannel(channel);
        setLevel("error");

        Log.error(["message", new Error("failure"), 42]);
        expect(lines[0]).toBe("message");
        expect(lines[1]).toContain("failure");
        expect(lines[2]).toBe("42");
        expect(shown).toBe(1);
    });
});
