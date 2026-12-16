/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";

describe("Grammar Formatting", () => {
    const backend = new AntlrFacade(".", process.cwd());
    const grammarFile = "tests/backend/test-data/formatTest.g4";
    const source = "grammar F;\nmain: A|B ;\nA:'a';\nB:'b';\n";

    beforeAll(() => {
        backend.loadGrammar(grammarFile, source);
    });

    afterAll(() => {
        backend.releaseGrammar(grammarFile);
    });

    it("Formats a complete grammar", () => {
        const [text, start, stop] = backend.formatGrammar(grammarFile, { indentWidth: 4, columnLimit: 80 },
            0, source.length);
        expect(text).toBe("grammar F;\nmain: A | B;\nA: 'a';\nB: 'b';");
        expect(start).toBe(0);
        expect(stop).toBe(36);
    });

    it("Formats a range", () => {
        const [text, start, stop] = backend.formatGrammar(grammarFile, { indentWidth: 4, columnLimit: 80 },
            11, source.length);
        expect(text).toBe("main: A | B;\nA: 'a';\nB: 'b';");
        expect(start).toBe(11);
        expect(stop).toBe(36);
    });

    it("Honors formatting options", () => {
        const [shortText, shortStart, shortStop] = backend.formatGrammar(grammarFile,
            { indentWidth: 2, allowShortBlocksOnASingleLine: false, allowShortRulesOnASingleLine: false },
            0, source.length);
        expect(shortText).toBe("grammar F;\nmain:\n  A\n  | B\n;\nA:\n  'a'\n;\nB:\n  'b'\n;");
        expect(shortStart).toBe(0);
        expect(shortStop).toBe(36);

        expect(backend.formatGrammar(grammarFile, { disabled: true }, 0, source.length)).toEqual(["", -1, -1]);
    });
});
