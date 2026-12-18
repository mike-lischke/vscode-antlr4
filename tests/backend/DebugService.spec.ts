/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { LocalDebugService } from "../../src/backend/DebugService.js";

describe("LocalDebugService", () => {
    const grammarFile = "tests/backend/test-data/languageOption.g4";
    const outputDir = "generated-debug-service";

    let debugService: LocalDebugService;
    let backend: AntlrFacade;

    beforeEach(() => {
        debugService = new LocalDebugService(process.cwd());
        backend = new AntlrFacade(".", process.cwd());
    });

    afterEach(() => {
        backend.releaseGrammar(grammarFile);
        fs.rmSync(outputDir, { recursive: true, force: true });
    });

    it("Loads grammars from memory or disk and creates a debugger", async () => {
        expect(debugService.loadGrammar(grammarFile, "grammar memoryOnly;\na: 'x';\n")).toBe(true);
        debugService.releaseGrammar(grammarFile);

        expect(debugService.loadGrammar("tests/backend/test-data/missing.g4")).toBe(false);

        await backend.generate(grammarFile, { outputDir, language: "TypeScript" });
        expect(debugService.loadGrammar(grammarFile)).toBe(true);

        const debuggerInstance = debugService.createDebugger(grammarFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        expect(debuggerInstance?.isValid).toBe(true);
        expect(debuggerInstance?.ruleIndexFromName("start")).toBe(0);

        debugService.releaseGrammar(grammarFile);
    });
});
