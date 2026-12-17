/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { SourceContext } from "../../src/backend/SourceContext.js";

describe("Base Handling", () => {
    const backend = new AntlrFacade(".", process.cwd()); // Search path is cwd for this test.

    it("Create Backend", () => {
        expect(1).toBe(1);
        expect(backend).toHaveProperty("loadGrammar");
        expect(backend).toHaveProperty("releaseGrammar");
        expect(backend).toHaveProperty("reparse");
        expect(backend).toHaveProperty("infoForSymbol");
        expect(backend).toHaveProperty("listTopLevelSymbols");
        expect(backend).toHaveProperty("getDiagnostics");
    });

    it("Load Grammar", () => {
        const fileName = "tests/backend/test-data/t.g4";
        const context = backend.loadGrammar(fileName);
        try {
            expect(context).toBeInstanceOf(SourceContext);
        } finally {
            backend.releaseGrammar(fileName);
        }

        expect(backend.getSelfDiagnostics().contextCount).toBe(0);
    });

    it("Unload grammar", () => {
        const fileName = "tests/backend/test-data/t.g4";
        const first = backend.loadGrammar(fileName);
        backend.releaseGrammar(fileName);
        expect(backend.getSelfDiagnostics().contextCount).toBe(0);

        const context = backend.loadGrammar("tests/backend/t.g"); // Non-existing grammar.
        try {
            expect(context).toBeInstanceOf(SourceContext);
            expect(context).not.toEqual(first);
        } finally {
            backend.releaseGrammar("tests/backend/t.g");
        }

        expect(backend.getSelfDiagnostics().contextCount).toBe(0);
        const second = backend.loadGrammar(fileName);
        expect(second).not.toBe(first);
        backend.releaseGrammar(fileName);
        expect(backend.getSelfDiagnostics().contextCount).toBe(0);
    });
});
