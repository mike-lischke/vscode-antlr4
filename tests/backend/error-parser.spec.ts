/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ErrorParser } from "../../src/backend/ErrorParser.js";
import { AntlrFacade } from "../../src/backend/facade.js";
import { DiagnosticType } from "../../src/types.js";

describe("ErrorParser", () => {
    const grammarFile = "tests/backend/test-data/errorParser.g4";
    const source = "grammar errorParser;\nstart: MISSING;\nother: start;\n";

    let backend: AntlrFacade;

    beforeEach(() => {
        backend = new AntlrFacade(".", process.cwd());
        backend.loadGrammar(grammarFile, source);
    });

    afterEach(() => {
        backend.releaseGrammar(grammarFile);
    });

    it("Converts positioned errors and adjusts matching ranges", () => {
        const context = backend.getContext(grammarFile);
        const parser = new ErrorParser(new Set([context]));
        expect(parser.convertErrorsToDiagnostics(
            "error(56): tests/backend/test-data/errorParser.g4:2:7: reference to undefined rule: MISSING",
        )).toBe(true);

        expect(context.diagnostics).toEqual([
            {
                type: DiagnosticType.Error,
                message: "reference to undefined rule: MISSING",
                range: {
                    start: { row: 2, column: 7 },
                    end: { row: 2, column: 14 },
                },
            },
        ]);
    });

    it("Converts positioned warnings", () => {
        const context = backend.getContext(grammarFile);
        const parser = new ErrorParser(new Set([context]));
        expect(parser.convertErrorsToDiagnostics(
            "warning(160): tests/backend/test-data/errorParser.g4:1:0: cannot find tokens file foo.tokens",
        )).toBe(true);

        expect(context.diagnostics).toHaveLength(1);
        expect(context.diagnostics[0]).toMatchObject({
            type: DiagnosticType.Warning,
            message: "cannot find tokens file foo.tokens",
        });
    });

    it("Converts errors without position information", () => {
        const context = backend.getContext(grammarFile);
        const parser = new ErrorParser(new Set([context]));
        expect(parser.convertErrorsToDiagnostics(
            "error(119): tests/backend/test-data/errorParser.g4::: " +
            "The following sets of rules are mutually left-recursive [start, other]",
        )).toBe(true);

        expect(context.diagnostics).toHaveLength(2);
        expect(context.diagnostics[0]).toMatchObject({
            type: DiagnosticType.Error,
            message: "The following sets of rules are mutually left-recursive [start, other]",
        });
        expect(context.diagnostics[0].range.start.row).toBe(2);
        expect(context.diagnostics[1].range.start.row).toBe(3);
    });

    it("Creates generic diagnostics for unpositioned errors", () => {
        const context = backend.getContext(grammarFile);
        const parser = new ErrorParser(new Set([context]));
        expect(parser.convertErrorsToDiagnostics(
            "error(99): tests/backend/test-data/errorParser.g4::: " +
            "implicitly generated grammar errorParser has no rules",
        )).toBe(true);

        expect(context.diagnostics).toEqual([
            {
                type: DiagnosticType.Error,
                message: "implicitly generated grammar errorParser has no rules",
                range: {
                    start: { row: 1, column: 0 },
                    end: { row: 1, column: 0 },
                },
            },
        ]);
    });

    it("Ignores foreign files and reports unexpected output", () => {
        const context = backend.getContext(grammarFile);
        const parser = new ErrorParser(new Set([context]));
        expect(parser.convertErrorsToDiagnostics(
            "error(56): tests/backend/test-data/other.g4:2:7: reference to undefined rule: MISSING",
        )).toBe(true);
        expect(context.diagnostics).toEqual([]);

        expect(parser.convertErrorsToDiagnostics("not an ANTLR message")).toBe(false);
        expect(context.diagnostics).toEqual([]);
    });
});
