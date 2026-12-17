/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { defineConfig, ErrorManager, Issue, IssueCode } from "@antlr-ng/antlr-ng";
import type { IToolMessageOptions } from "@antlr-ng/antlr-ng";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { GenerationListener } from "../../src/backend/GenerationListener.js";
import { DiagnosticType } from "../../src/types.js";

describe("GenerationListener", () => {
    const grammarFile = "tests/backend/test-data/errorParser.g4";
    const source = "grammar errorParser;\nstart: MISSING;\nother: start;\n";

    let backend: AntlrFacade;
    let listener: GenerationListener;
    let formatOptions: IToolMessageOptions;

    beforeEach(() => {
        backend = new AntlrFacade(".", process.cwd());
        backend.loadGrammar(grammarFile, source);
        formatOptions = defineConfig({}).messageFormatOptions;

        const manager = new ErrorManager();
        manager.configure(formatOptions);
        listener = new GenerationListener(new Set([backend.getContext(grammarFile)]), manager, process.cwd());
    });

    afterEach(() => {
        backend.releaseGrammar(grammarFile);
    });

    it("Converts positioned errors into diagnostics", () => {
        const context = backend.getContext(grammarFile);
        const issue = new Issue(IssueCode.UndefinedRuleRef, formatOptions, {
            fileName: grammarFile,
            line: 2,
            column: 7,
            endLine: 2,
            endColumn: 14,
            arg: "MISSING",
        });

        listener.error(issue);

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
        expect(listener.toolErrors).toEqual([]);
    });

    it("Converts positioned warnings and uses a fallback range", () => {
        const context = backend.getContext(grammarFile);
        const issue = new Issue(IssueCode.ImplicitTokenDefinition, formatOptions, {
            fileName: grammarFile,
            line: 3,
            column: 0,
            arg: "FOO",
        });

        listener.warning(issue);

        expect(context.diagnostics).toHaveLength(1);
        expect(context.diagnostics[0]).toMatchObject({
            type: DiagnosticType.Warning,
            message: "implicit definition of token FOO in parser",
            range: {
                start: { row: 3, column: 0 },
                end: { row: 3, column: 1 },
            },
        });
    });

    it("Replaces the unrendered left recursion template message", () => {
        const context = backend.getContext(grammarFile);
        const issue = new Issue(IssueCode.LeftRecursionCycles, formatOptions, {
            fileName: grammarFile,
            line: 2,
            column: 0,
            arg: [],
        });

        listener.error(issue);

        expect(context.diagnostics).toHaveLength(1);
        expect(context.diagnostics[0].message).toBe("The following sets of rules are mutually left-recursive");
    });

    it("Collects issues without a grammar file as tool errors", () => {
        const context = backend.getContext(grammarFile);
        const issue = new Issue(IssueCode.CannotWriteFile, formatOptions, {
            line: -1,
            column: -1,
            arg: "out.ts",
            arg2: "disk full",
        });

        listener.error(issue);

        expect(context.diagnostics).toEqual([]);
        expect(listener.toolErrors).toEqual(["cannot write file out.ts: disk full"]);
    });

    it("Ignores issues for foreign grammar files", () => {
        const context = backend.getContext(grammarFile);
        const issue = new Issue(IssueCode.UndefinedRuleRef, formatOptions, {
            fileName: "tests/backend/test-data/other.g4",
            line: 2,
            column: 7,
            arg: "MISSING",
        });

        listener.error(issue);

        expect(context.diagnostics).toEqual([]);
        expect(listener.toolErrors).toEqual([]);
    });
});
