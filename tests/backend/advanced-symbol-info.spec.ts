/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import { layoutRailroadDiagram } from "../../src/webview-scripts/RailroadDiagramLayout.js";
import {
    computeInlineDiagramLayout,
} from "../../src/webview-scripts/RailroadDiagramRenderer.js";
import type { IRRDDiagramNode, IRRDNode } from "../../src/webview-scripts/types.js";

describe("Advanced Symbol Information", () => {
    const backend = new AntlrFacade(".", process.cwd()); // Search path is cwd for this test.

    const terminal = (text: string): IRRDNode => {
        return { kind: "terminal", text };
    };

    const nonTerminal = (text: string): IRRDNode => {
        return { kind: "nonTerminal", text };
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
            terminal("Foo"),
            terminal("Dot"),
            { kind: "optional", item: terminal("Bar") },
            terminal("DotDot"),
            terminal("Baz"),
            terminal("Bar"),
        )))), false]);

        const loop = {
            kind: "zeroOrMore" as const,
            item: choice(stack(sequence(terminal("Comma"), nonTerminal("id")))),
        };
        result = backend.getRRDScript("tests/backend/test-data/TParser.g4", "idarray", dummy, 0);
        expect(result).toEqual([diagram(true, choice(stack(sequence(
            terminal("OpenCurly"),
            nonTerminal("id"),
            loop,
            terminal("CloseCurly"),
        )))), false]);

        result = backend.getRRDScript("tests/backend/test-data/TParser.g4", "expr", dummy, 0);
        expect(result).toEqual([diagram(true, choice(
            stack(sequence(nonTerminal("expr"), terminal("Star"), nonTerminal("expr"))),
            stack(sequence(nonTerminal("expr"), terminal("Plus"), nonTerminal("expr"))),
            stack(sequence(terminal("OpenPar"), nonTerminal("expr"), terminal("ClosePar"))),
            stack(sequence(comment("<assoc=right>"), nonTerminal("expr"), terminal("QuestionMark"),
                nonTerminal("expr"), terminal("Colon"), nonTerminal("expr"))),
            stack(sequence(comment("<assoc=right>"), nonTerminal("expr"), terminal("Equal"),
                nonTerminal("expr"))),
            stack(sequence(nonTerminal("id"))),
            stack(sequence(nonTerminal("flowControl"))),
            stack(sequence(terminal("INT"))),
            stack(sequence(terminal("String"))),
        )), false]);
    });

    it("Reference Graph", () => {
        const graph = backend.getReferenceGraph("tests/backend/test-data/TParser.g4");
        expect(graph.size).toEqual(48);

        let element = graph.get("TParser.expr");
        expect(element).toBeDefined();
        if (element) {
            expect(element.tokens.size).toEqual(9);
            expect(element.tokens).toContain("TLexer.QuestionMark");
        }

        element = graph.get("TParser.flowControl");
        expect(element).toBeDefined();
        if (element) {
            expect(element.rules.size).toEqual(1);
            expect(element.tokens.size).toEqual(2);
            expect(element.literals.size).toEqual(1);
            expect(element.rules).toContain("TParser.expr");
            expect(element.tokens).toContain("TLexer.Continue");
            expect(element.literals.has("return")).toBeTruthy();
        }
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
        expect(firstAlternative.items[0]).toEqual(sequence(nonTerminal("expr"), terminal("Star")));
        expect(firstAlternative.items[1]).toEqual(sequence(nonTerminal("expr")));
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
            const layout = layoutRailroadDiagram(result, "center");
            const host = computeInlineDiagramLayout(1000, layout.width, layout.height);
            expect(layout.width).toBe(1246.5);
            expect(layout.height).toBe(192);
            expect(host.height).toBeCloseTo(202.031, 3);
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
