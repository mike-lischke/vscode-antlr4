/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";

import { describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";

describe("GrammarDebugger", () => {
    const backend = new AntlrFacade(".", process.cwd()); // Search path is cwd for this test.

    it("Run interpreter", async () => {
        await backend.generate("tests/backend/test-data/CPP14.g4", {
            outputDir: "generated-debugger",
            language: "Java",
        });

        try {
            const code = fs.readFileSync("tests/backend/test-data/code.cpp", { encoding: "utf8" });
            const d = backend.createDebugger("tests/backend/test-data/CPP14.g4", "", "generated-debugger");
            expect(d).toBeDefined();
            expect(d?.isValid).toBe(true);

            if (d) {
                expect(d.ruleNameFromIndex(0)).toBe("translationunit");
                expect(d.ruleIndexFromName("translationunit")).toBe(0);
                expect(d.inputSize).toBe(0);

                d.start(0, code, true);
                expect(d.inputSize).toBeGreaterThan(0);
                expect(d.errorCount).toBe(0);
                expect(d.currentParseTree?.name).toBe("translationunit");
            }
        } finally {
            backend.releaseGrammar("tests/backend/test-data/CPP14.g4");
            fs.rmSync("generated-debugger", { recursive: true, force: true });
        }
    });
});
