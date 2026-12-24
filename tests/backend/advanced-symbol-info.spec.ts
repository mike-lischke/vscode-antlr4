/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { RailroadDiagramLayout } from "../../src/webview-scripts/RailroadDiagramLayout.js";
import {
    computeInlineDiagramLayout,
} from "../../src/webview-scripts/RailroadDiagramRenderer.js";
import type { IRRDDiagramNode, IRRDNode } from "../../src/webview-scripts/types.js";

describe("Advanced Symbol Information", () => {
    const backend = new AntlrFacade(".", process.cwd()); // Search path is cwd for this test.

    const terminal = (text: string, ruleName?: string): IRRDNode => {
        return ruleName ? { kind: "terminal", text, ruleName } : { kind: "terminal", text };
    };

    const token = (name: string): IRRDNode => {
        return terminal(name, name);
    };

    const nonTerminal = (text: string, ruleName?: string): IRRDNode => {
        return ruleName ? { kind: "nonTerminal", text, ruleName } : { kind: "nonTerminal", text };
    };

    const comment = (text: string): IRRDNode => {
        return { kind: "comment", text };
    };

    const sequence = (...items: IRRDNode[]): IRRDNode => {
        return { kind: "sequence", items };
    };

    const stack = (...items: IRRDNode[]): IRRDNode => {
        return { kind: "stack", items };
    };

    const choice = (...items: IRRDNode[]): IRRDNode => {
        return { kind: "choice", normal: 0, items };
    };

    const diagram = (complex: boolean, item: IRRDNode): IRRDDiagramNode => {
        return { kind: "diagram", complex, item };
    };

    it("RRD diagram", () => {
        const dummy = new RegExp("");
        let result = backend.getRRDScript("tests/backend/test-data/TLexer.g4", "Any", dummy, 0);
        expect(result).toEqual([diagram(false, choice(stack(sequence(
            token("Foo"),
            token("Dot"),
            { kind: "optional", item: token("Bar") },
            token("DotDot"),
            token("Baz"),
            token("Bar"),
        )))), false]);

        const loop = {
            kind: "zeroOrMore" as const,
            item: choice(stack(sequence(token("Comma"), nonTerminal("id", "id")))),
        };
        result = backend.getRRDScript("tests/backend/test-data/TParser.g4", "idarray", dummy, 0);
        expect(result).toEqual([diagram(true, choice(stack(sequence(
            token("OpenCurly"),
            nonTerminal("id", "id"),
            loop,
            token("CloseCurly"),
        )))), false]);

        result = backend.getRRDScript("tests/backend/test-data/TParser.g4", "expr", dummy, 0);
        expect(result).toEqual([diagram(true, choice(
            stack(sequence(nonTerminal("expr", "expr"), token("Star"), nonTerminal("expr", "expr"))),
            stack(sequence(nonTerminal("expr", "expr"), token("Plus"), nonTerminal("expr", "expr"))),
            stack(sequence(token("OpenPar"), nonTerminal("expr", "expr"), token("ClosePar"))),
            stack(sequence(comment("<assoc=right>"), nonTerminal("expr", "expr"), token("QuestionMark"),
                nonTerminal("expr", "expr"), token("Colon"), nonTerminal("expr", "expr"))),
            stack(sequence(comment("<assoc=right>"), nonTerminal("expr", "expr"), token("Equal"),
                nonTerminal("expr", "expr"))),
            stack(sequence(nonTerminal("id", "id"))),
            stack(sequence(nonTerminal("flowControl", "flowControl"))),
            stack(sequence(token("INT"))),
            stack(sequence(token("String"))),
        )), false]);
    });

    it("finds lexer rule RRDs through a token vocabulary", () => {
        const [result] = backend.getRRDScript("tests/backend/test-data/TParser.g4", "INT", new RegExp("$^"), 0);
        expect(result).toEqual(diagram(false, choice(stack(sequence({
            kind: "oneOrMore",
            item: token("Digit"),
        })))));
    });

    it("renders lexer token references as expandable RRD nodes", () => {
        const strip = new RegExp("$^");
        const [parserDiagram] = backend.getRRDScript("tests/backend/test-data/TParser.g4", "idarray", strip, 0);
        const [lexerDiagram] = backend.getRRDScript("tests/backend/test-data/TParser.g4", "OpenCurly", strip, 0);

        const collapsed = JSON.stringify(
            RailroadDiagramLayout.layoutRailroadDiagram(parserDiagram, "center").primitives,
        );
        expect(collapsed).toContain('"data-rrd-rule":"OpenCurly"');
        expect(collapsed).toContain('"data-rrd-expanded":"false"');

        const expanded = JSON.stringify(
            RailroadDiagramLayout.layoutRailroadDiagram(
                parserDiagram,
                "center",
                new Map([["item/0/0/0", lexerDiagram]]),
            ).primitives,
        );
        expect(expanded).toContain('"data-rrd-rule":"OpenCurly"');
        expect(expanded).toContain('"data-rrd-expanded":"true"');
    });

    it("wraps long RRD alternatives and reports the wrapped flag", () => {
        const [result, wrapped] = backend.getRRDScript("tests/backend/test-data/TParser.g4", "expr",
            new RegExp("$^"), 10);
        expect(wrapped).toBe(true);

        if (result.item.kind !== "choice") {
            throw new Error("Expected a choice root.");
        }

        const firstAlternative = result.item.items[0];
        if (firstAlternative.kind !== "stack") {
            throw new Error("Expected alternatives to be wrapped in a stack.");
        }

        expect(firstAlternative.items).toHaveLength(2);
        expect(firstAlternative.items[0]).toEqual(sequence(nonTerminal("expr", "expr"), token("Star")));
        expect(firstAlternative.items[1]).toEqual(sequence(nonTerminal("expr", "expr")));
    });

    it("keeps the referenced rule name independent of the stripped display text", () => {
        const [result] = backend.getRRDScript("tests/backend/test-data/TParser.g4", "expr", new RegExp("ex"), 0);
        expect(JSON.stringify(result)).toContain('"ruleName":"expr"');
        expect(JSON.stringify(result)).toContain('"text":"pr"');
    });

    it("lays out nested alternatives with consistent host dimensions", () => {
        const file = "tests/backend/test-data/rrdTablespace.g4";
        backend.loadGrammar(file, `grammar rrdTablespace;
            alterTablespace
                : TABLESPACE_SYMBOL tablespaceRef (
                    (ADD_SYMBOL | DROP_SYMBOL) DATAFILE_SYMBOL textLiteral alterTablespaceOptions?
                    | RENAME_SYMBOL TO_SYMBOL identifier
                    | {this.isServerVersionGe80014()}? alterTablespaceOptions
                )
                ;
            tablespaceRef: ID;
            textLiteral: STRING;
            alterTablespaceOptions: ID;
            identifier: ID;
            TABLESPACE_SYMBOL: 'TABLESPACE';
            ADD_SYMBOL: 'ADD';
            DROP_SYMBOL: 'DROP';
            DATAFILE_SYMBOL: 'DATAFILE';
            RENAME_SYMBOL: 'RENAME';
            TO_SYMBOL: 'TO';
            ID: [a-z]+;
            STRING: '\\'' .*? '\\'';
            WS: [ \\t\\r\\n]+ -> skip;
        `);

        try {
            const [result] = backend.getRRDScript(file, "alterTablespace", new RegExp("$^"), 0);
            const layout = RailroadDiagramLayout.layoutRailroadDiagram(result, "center");
            const host = computeInlineDiagramLayout(1000, layout.width, layout.height);
            expect(layout.width).toBe(1366.5);
            expect(layout.height).toBe(192);
            expect(host.height).toBeCloseTo(188.505, 3);
        } finally {
            backend.releaseGrammar(file);
        }
    });

    it("Preserves grammar text in RRD models", () => {
        const file = "tests/backend/test-data/rrdEscaping.g4";
        backend.loadGrammar(file, "grammar rrdEscaping;\n" +
            "start: { value === '</script>' && value !== 'a' }? 'a';\n");

        try {
            const [result] = backend.getRRDScript(file, "start", new RegExp("$^"), 0);
            const serialized = JSON.stringify(result);
            expect(serialized).toContain("value === '</script>'");
            expect(serialized).toContain("'a'");
        } finally {
            backend.releaseGrammar(file);
        }
    });
});
