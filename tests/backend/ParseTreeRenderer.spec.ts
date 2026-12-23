/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import type { IParseTreeNode } from "../../src/webview-scripts/types.js";
import type { IParseTreeNodeSize } from "../../src/webview-scripts/ParseTreeLayout.js";
import { ParseTreeLayout } from "../../src/webview-scripts/ParseTreeLayout.js";
import { ParseTreeRenderer } from "../../src/webview-scripts/ParseTreeRenderer.js";

const makeRule = (id: number, name: string, children: IParseTreeNode[], start = 0,
    stop = 0): IParseTreeNode => {
    return {
        type: "rule",
        id,
        ruleIndex: 0,
        name,
        range: {
            startIndex: start,
            stopIndex: stop,
            length: stop - start + 1,
        },
        children,
    };
};

const makeTerminal = (id: number, name: string, text: string, tokenIndex: number, literalName = "",
    implicit = false, symbolName = name): IParseTreeNode => {
    return {
        type: "terminal",
        id,
        name,
        symbol: {
            text,
            type: 1,
            name: symbolName,
            literalName,
            implicit,
            line: 1,
            offset: 0,
            channel: 0,
            tokenIndex,
            startIndex: tokenIndex,
            stopIndex: tokenIndex,
        },
        implicit,
        children: [],
    };
};

const makeError = (id: number, name: string, text: string, message: string): IParseTreeNode => {
    return {
        type: "error",
        id,
        name,
        symbol: {
            text,
            type: 1,
            name,
            literalName: "",
            implicit: false,
            line: 1,
            offset: 0,
            channel: 0,
            tokenIndex: -1,
            startIndex: -1,
            stopIndex: -1,
        },
        error: message,
        children: [],
    };
};

const defaultSize = (width = 60): IParseTreeNodeSize => {
    return {
        width,
        height: 28,
        footprintWidth: width,
        bottomOverflow: 0,
    };
};

describe("ParseTreeRenderer", () => {
    it("Fits the complete tree bounds into the viewport", () => {
        const transform = ParseTreeRenderer.computeTransform(800, 600, {
            minX: -100,
            minY: 0,
            maxX: 300,
            maxY: 2000,
        }, 0.75);

        expect(transform.k).toBeCloseTo(0.26);
        expect(transform.y + 0 * transform.k).toBeGreaterThanOrEqual(40);
        expect(transform.y + 2000 * transform.k).toBeLessThanOrEqual(560);
        expect(transform.x + -100 * transform.k).toBeGreaterThanOrEqual(40);
        expect(transform.x + 300 * transform.k).toBeLessThanOrEqual(760);
    });

    it("Caps the scale for small trees and centers them", () => {
        const transform = ParseTreeRenderer.computeTransform(800, 600, {
            minX: 0,
            minY: 0,
            maxX: 100,
            maxY: 100,
        }, 0.75);

        expect(transform.k).toBe(0.75);
        expect(transform.x).toBeCloseTo((800 - 75) / 2);
        expect(transform.y).toBeCloseTo((600 - 75) / 2);
    });

    it("zooms around the viewport center and clamps the scale", () => {
        const current = { x: 100, y: 50, k: 1 };
        const zoomed = ParseTreeRenderer.computeZoomTransform(current, 1.25, 400, 300);
        expect(zoomed.k).toBeCloseTo(1.25);
        expect(zoomed.x).toBeCloseTo(25);
        expect(zoomed.y).toBeCloseTo(-12.5);

        const maxed = ParseTreeRenderer.computeZoomTransform({ x: 0, y: 0, k: 2.5 }, 2, 400, 300);
        expect(maxed.k).toBe(3);
        const aboveMax = ParseTreeRenderer.computeZoomTransform({ x: 0, y: 0, k: 3 }, 1.25, 400, 300);
        expect(aboveMax).toEqual({ x: 0, y: 0, k: 3 });

        const minned = ParseTreeRenderer.computeZoomTransform({ x: 0, y: 0, k: 0.02 }, 0.1, 400, 300);
        expect(minned.k).toBe(0.01);
        const belowMin = ParseTreeRenderer.computeZoomTransform({ x: 0, y: 0, k: 0.01 }, 0.5, 400, 300);
        expect(belowMin).toEqual({ x: 0, y: 0, k: 0.01 });
    });
});

describe("ParseTreeLayout", () => {
    const buildSampleTree = (): IParseTreeNode => {
        return makeRule(1, "queries", [
            makeRule(2, "query", [
                makeRule(3, "simpleStatement", [
                    makeRule(4, "selectStatement", [
                        makeRule(5, "querySpecification", [
                            makeTerminal(6, "SELECT_SYMBOL", "select", 0),
                            makeTerminal(7, "FROM_SYMBOL", "from", 4),
                        ], 0, 6),
                    ], 0, 6),
                ], 0, 6),
                makeError(8, "SEMICOLON_SYMBOL", "<missing SEMICOLON_SYMBOL>", "missing SEMICOLON_SYMBOL at '<EOF>'"),
            ], 0, 6),
        ], 0, 6);
    };

    it("collapses maximal unary rule chains when requested", () => {
        const tree = buildSampleTree();
        const expanded = ParseTreeLayout.buildVisibleTree(tree, new Set(), false);
        expect(expanded).toBeDefined();
        expect(ParseTreeLayout.collectNodes(expanded!).map((node) => {
            return node.label;
        })).toEqual([
            "queries", "query", "simpleStatement", "selectStatement", "querySpecification", "SELECT_SYMBOL",
            "FROM_SYMBOL", "SEMICOLON_SYMBOL",
        ]);

        const collapsed = ParseTreeLayout.buildVisibleTree(tree, new Set(), true);
        expect(collapsed).toBeDefined();
        const query = collapsed!.children[0];
        const chain = query.children[0];
        expect(chain.kind).toBe("chain");
        expect(chain.chainLength).toBe(2);
        expect(chain.chainNames).toEqual(["simpleStatement", "selectStatement"]);
        expect(chain.label).toBe("2 unary rules");
        expect(chain.children).toHaveLength(1);
        expect(chain.children[0].label).toBe("querySpecification");
    });

    it("does not collapse single unary rule nodes", () => {
        const tree = makeRule(1, "root", [
            makeRule(2, "onlyUnary", [
                makeTerminal(3, "A", "a", 0),
                makeTerminal(4, "B", "b", 1),
            ], 0, 1),
        ], 0, 1);
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), true);
        expect(visible).toBeDefined();
        expect(visible!.kind).toBe("rule");
        expect(visible!.children[0].kind).toBe("rule");
        expect(visible!.children[0].label).toBe("onlyUnary");
    });

    it("collects every collapsible rule node for collapse-all", () => {
        const tree = buildSampleTree();
        expect(ParseTreeLayout.collectCollapsibleIds(tree)).toEqual([1, 2, 3, 4, 5]);
        expect(ParseTreeLayout.collectCollapsibleIds(undefined)).toEqual([]);
    });

    it("keeps unary chain collapsing active while collapsing and expanding all", () => {
        const tree = buildSampleTree();
        const collapsedIds = new Set(ParseTreeLayout.collectCollapsibleIds(tree));

        const collapsed = ParseTreeLayout.buildVisibleTree(tree, collapsedIds, true)!;
        expect(collapsed.label).toBe("queries");
        expect(collapsed.collapsed).toBe(true);
        expect(collapsed.children).toEqual([]);

        collapsedIds.clear();
        const expanded = ParseTreeLayout.buildVisibleTree(tree, collapsedIds, true)!;
        expect(expanded.children[0].children[0].kind).toBe("chain");
    });

    it("collapses all rules so individual branches can be expanded one at a time", () => {
        const tree = buildSampleTree();
        const collapsedIds = new Set(ParseTreeLayout.collectCollapsibleIds(tree));

        const collapsed = ParseTreeLayout.buildVisibleTree(tree, collapsedIds, false)!;
        expect(collapsed.label).toBe("queries");
        expect(collapsed.collapsed).toBe(true);
        expect(collapsed.children).toEqual([]);

        collapsedIds.delete(1);
        const rootExpanded = ParseTreeLayout.buildVisibleTree(tree, collapsedIds, false)!;
        expect(ParseTreeLayout.collectNodes(rootExpanded).map((node) => {
            return node.label;
        })).toEqual(["queries", "query"]);
        expect(rootExpanded.children[0].collapsed).toBe(true);
    });

    it("collapses individual subtrees and preserves their children metadata", () => {
        const tree = buildSampleTree();
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set([5]), false);
        expect(visible).toBeDefined();
        const query = visible!.children[0];
        const simpleStatement = query.children[0];
        const selectStatement = simpleStatement.children[0];
        const querySpecification = selectStatement.children[0];
        expect(querySpecification.collapsed).toBe(true);
        expect(querySpecification.hasChildren).toBe(true);
        expect(querySpecification.children).toEqual([]);
    });

    it("aligns all leaves on the deepest row and centers parents over their children", () => {
        const tree = makeRule(1, "root", [
            makeRule(2, "left", [makeTerminal(3, "T1", "a", 0)], 0, 0),
            makeRule(4, "right", [
                makeRule(5, "deeper", [makeTerminal(6, "T2", "b", 1)], 1, 1),
            ], 1, 1),
        ], 0, 1);
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        const sizes = new Map<string, IParseTreeNodeSize>();
        for (const node of ParseTreeLayout.collectNodes(visible)) {
            sizes.set(node.key, defaultSize(60));
        }

        const result = ParseTreeLayout.layout(visible, sizes);
        const nodes = new Map(result.nodes.map((node) => {
            return [node.key, node];
        }));
        const root = nodes.get("1")!;
        const left = nodes.get("2")!;
        const terminal1 = nodes.get("3")!;
        const right = nodes.get("4")!;
        const deeper = nodes.get("5")!;
        const terminal2 = nodes.get("6")!;

        expect(terminal1.top).toBe(terminal2.top);
        expect(terminal1.top).toBeGreaterThan(left.top);
        expect(deeper.top).toBeGreaterThan(right.top);
        expect(left.top).toBe(right.top);
        expect(terminal1.top).toBe(156);
        expect(root.centerX).toBe(74);
        expect(left.centerX).toBe(30);
        expect(right.centerX).toBe(118);
        expect(deeper.centerX).toBe(right.centerX);
        expect(result.width).toBe(148);
        expect(result.height).toBe(156 + 28);
    });

    it("keeps leaves at their natural depth in unclustered mode", () => {
        const tree = makeRule(1, "root", [
            makeRule(2, "left", [makeTerminal(3, "T1", "a", 0)], 0, 0),
            makeRule(4, "right", [
                makeRule(5, "deeper", [makeTerminal(6, "T2", "b", 1)], 1, 1),
            ], 1, 1),
        ], 0, 1);
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        const sizes = new Map<string, IParseTreeNodeSize>();
        for (const node of ParseTreeLayout.collectNodes(visible)) {
            sizes.set(node.key, defaultSize(60));
        }

        const clustered = ParseTreeLayout.layout(visible, sizes, true);
        const unclusteredVisible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        const unclustered = ParseTreeLayout.layout(unclusteredVisible, sizes, false);
        const clusteredNodes = new Map(clustered.nodes.map((node) => {
            return [node.key, node];
        }));
        const unclusteredNodes = new Map(unclustered.nodes.map((node) => {
            return [node.key, node];
        }));

        expect(clusteredNodes.get("3")!.top).toBe(clusteredNodes.get("6")!.top);
        expect(unclusteredNodes.get("3")!.top).toBe(104);
        expect(unclusteredNodes.get("5")!.top).toBe(104);
        expect(unclusteredNodes.get("6")!.top).toBe(156);
        expect(unclusteredNodes.get("3")!.top).toBeLessThan(unclusteredNodes.get("6")!.top);
        expect(unclusteredNodes.get("3")!.centerX).toBe(clusteredNodes.get("3")!.centerX);
    });

    it("adapts node positions to measured node widths and token label footprints", () => {
        const tree = makeRule(1, "root", [
            makeTerminal(2, "A", "a", 0),
            makeRule(3, "branch", [makeTerminal(4, "B", "b", 1)], 1, 1),
        ], 0, 1);
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        const sizes = new Map<string, IParseTreeNodeSize>();
        for (const node of ParseTreeLayout.collectNodes(visible)) {
            sizes.set(node.key, defaultSize(60));
        }

        sizes.set("2", {
            width: 60,
            height: 28,
            footprintWidth: 140,
            bottomOverflow: 22,
        });
        sizes.set("4", {
            width: 100,
            height: 28,
            footprintWidth: 100,
            bottomOverflow: 22,
        });

        const result = ParseTreeLayout.layout(visible, sizes);
        const nodes = new Map(result.nodes.map((node) => {
            return [node.key, node];
        }));
        expect(nodes.get("2")!.centerX).toBe(70);
        expect(nodes.get("2")!.left).toBe(40);
        expect(nodes.get("3")!.centerX).toBe(218);
        expect(nodes.get("4")!.centerX).toBe(218);
        expect(nodes.get("4")!.left).toBe(168);
        expect(result.width).toBe(268);
        expect(result.height).toBe(28 + ParseTreeLayout.verticalGap + 28 + ParseTreeLayout.verticalGap + 28 + 22);
    });

    it("routes clustered leaves through connectors on their natural depth", () => {
        const buildTree = (): IParseTreeNode => {
            return makeRule(1, "root", [
                makeRule(2, "querySpecification", [
                    makeTerminal(3, "SELECT_SYMBOL", "select", 0),
                    makeRule(4, "selectItemList", [
                        makeTerminal(5, "MULT_OPERATOR", "*", 1),
                    ], 1, 1),
                    makeRule(6, "fromClause", [
                        makeTerminal(7, "FROM_SYMBOL", "from", 2),
                    ], 2, 2),
                ], 0, 2),
            ], 0, 2);
        };

        const clusteredVisible = ParseTreeLayout.buildVisibleTree(buildTree(), new Set(), false)!;
        const sizes = new Map<string, IParseTreeNodeSize>();
        for (const node of ParseTreeLayout.collectNodes(clusteredVisible)) {
            sizes.set(node.key, defaultSize(60));
        }

        const clustered = ParseTreeLayout.layout(clusteredVisible, sizes, true);
        const clusteredNodes = new Map(clustered.nodes.map((node) => {
            return [node.key, node];
        }));
        const querySpecification = clusteredNodes.get("2")!;
        const selectSymbol = clusteredNodes.get("3")!;
        const selectItemList = clusteredNodes.get("4")!;
        const multOperator = clusteredNodes.get("5")!;

        expect(querySpecification.kind).toBe("rule");
        expect(selectSymbol.kind).toBe("terminal");
        expect(selectSymbol.row).toBe(3);
        expect(selectSymbol.depth).toBe(2);
        expect(selectSymbol.connectorY).toBe(selectItemList.top);
        expect(multOperator.connectorY).toBeUndefined();

        const edge = ParseTreeRenderer.computeEdgePath(querySpecification, selectSymbol);
        expect(edge.endsWith(` ${selectSymbol.centerX} ${selectSymbol.connectorY} L ${
            selectSymbol.centerX} ${selectSymbol.top}`)).toBe(true);

        const directEdge = ParseTreeRenderer.computeEdgePath(selectItemList, multOperator);
        expect(directEdge).not.toContain(" L ");

        const unclusteredVisible = ParseTreeLayout.buildVisibleTree(buildTree(), new Set(), false)!;
        const unclustered = ParseTreeLayout.layout(unclusteredVisible, sizes, false);
        const unclusteredNodes = new Map(unclustered.nodes.map((node) => {
            return [node.key, node];
        }));
        expect(unclusteredNodes.get("3")!.top).toBe(unclusteredNodes.get("4")!.top);
        expect(unclusteredNodes.get("3")!.connectorY).toBeUndefined();
    });

    it("omits connectors when the parent is directly above the clustered leaf", () => {
        const tree = makeRule(1, "root", [
            makeRule(2, "unaryParent", [
                makeTerminal(3, "ONLY", "only", 0),
            ], 0, 0),
            makeRule(4, "deepBranch", [
                makeRule(5, "deeper", [
                    makeTerminal(6, "DEEP", "deep", 1),
                ], 1, 1),
            ], 1, 1),
        ], 0, 1);
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        const sizes = new Map<string, IParseTreeNodeSize>();
        for (const node of ParseTreeLayout.collectNodes(visible)) {
            sizes.set(node.key, defaultSize(60));
        }

        const clustered = ParseTreeLayout.layout(visible, sizes, true);
        const nodes = new Map(clustered.nodes.map((node) => {
            return [node.key, node];
        }));
        const unaryParent = nodes.get("2")!;
        const only = nodes.get("3")!;

        expect(only.row).toBe(3);
        expect(only.centerX).toBe(unaryParent.centerX);
        expect(only.connectorY).toBeUndefined();
        expect(ParseTreeRenderer.computeEdgePath(unaryParent, only)).not.toContain(" L ");
    });

    it("collects error nodes with their enclosing rule and interpreter message", () => {
        const errors = ParseTreeLayout.findErrorNodes(buildSampleTree());
        expect(errors).toHaveLength(1);
        expect(errors[0].ruleName).toBe("query");
        expect(errors[0].node.name).toBe("SEMICOLON_SYMBOL");
        expect(errors[0].node.error).toBe("missing SEMICOLON_SYMBOL at '<EOF>'");
    });

    it("hides terminal nodes matched by the token filter while keeping error nodes", () => {
        const tree = buildSampleTree();
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false, /^SELECT_SYMBOL$/);
        expect(ParseTreeLayout.collectNodes(visible!).map((node) => {
            return node.label;
        })).toEqual([
            "queries", "query", "simpleStatement", "selectStatement", "querySpecification", "FROM_SYMBOL",
            "SEMICOLON_SYMBOL",
        ]);
        expect(visible?.hasError).toBe(true);

        const allHidden = ParseTreeLayout.buildVisibleTree(tree, new Set(), false, /.*/);
        expect(ParseTreeLayout.collectNodes(allHidden!).map((node) => {
            return node.label;
        })).toEqual([
            "queries", "query", "simpleStatement", "selectStatement", "querySpecification", "SEMICOLON_SYMBOL",
        ]);
        expect(allHidden?.hasError).toBe(true);
    });

    it("rolls error highlights up to every ancestor including collapsed branches", () => {
        const tree = buildSampleTree();
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        const query = visible.children[0];
        const simpleStatement = query.children[0];
        const selectStatement = simpleStatement.children[0];
        const querySpecification = selectStatement.children[0];
        expect(visible.hasError).toBe(true);
        expect(query.hasError).toBe(true);
        expect(simpleStatement.hasError).toBe(false);
        expect(selectStatement.hasError).toBe(false);
        expect(querySpecification.hasError).toBe(false);

        const collapsedRoot = ParseTreeLayout.buildVisibleTree(tree, new Set([1]), false)!;
        expect(collapsedRoot.hasError).toBe(true);
        expect(collapsedRoot.collapsed).toBe(true);
        expect(collapsedRoot.children).toEqual([]);

        const collapsedQuery = ParseTreeLayout.buildVisibleTree(tree, new Set([2]), false)!;
        const collapsedQueryNode = collapsedQuery.children[0];
        expect(collapsedQueryNode.hasError).toBe(true);
        expect(collapsedQueryNode.collapsed).toBe(true);
        expect(collapsedQueryNode.children).toEqual([]);

        const chainTree = makeRule(10, "root", [
            makeRule(11, "middle", [
                makeRule(12, "leaf", [
                    makeError(13, "ERROR_TOKEN", "bad", "unexpected token"),
                ], 0, 0),
            ], 0, 0),
        ], 0, 0);
        const chainVisible = ParseTreeLayout.buildVisibleTree(chainTree, new Set(), true)!;
        expect(chainVisible.kind).toBe("chain");
        expect(chainVisible.hasError).toBe(true);
        expect(chainVisible.children[0].kind).toBe("error");
    });

    it("matches token filters against symbolic names, literal names and token text", () => {
        const tree = makeRule(1, "root", [
            makeTerminal(2, "(", "(", 0, "'('", true, "T__0"),
        ], 0, 0);

        for (const pattern of [/^T__0$/, /^'\('$/, /^\($/]) {
            const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false, pattern)!;
            expect(visible.children).toEqual([]);
            expect(visible.hasChildren).toBe(false);
            expect(visible.collapsible).toBe(false);
        }
    });

    it("uses literal text for implicit terminals without a duplicate value line", () => {
        const tree = makeRule(1, "root", [
            makeTerminal(2, "(", "(", 0, "'('", true, "T__0"),
        ], 0, 0);
        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false)!;
        expect(visible.children[0].label).toBe("(");
        expect(visible.children[0].value).toBe("");
    });
});
