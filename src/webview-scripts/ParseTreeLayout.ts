/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IParseTreeNode } from "./types.js";

export interface IParseTreeNodeSize {
    width: number;
    height: number;
    footprintWidth: number;
    bottomOverflow: number;
}

export interface IVisibleParseTreeNode {
    key: string;
    kind: "rule" | "terminal" | "error" | "chain";

    /** The original tree node. For a collapsed chain this is the first rule of the chain. */
    source: IParseTreeNode;

    /** Display text for the node itself. */
    label: string;

    /** Token range or token index shown next to the node. */
    range: string;

    /** Token text (or error text) shown below terminal nodes. */
    value: string;

    /** Y coordinate of the connector on the node's natural depth in clustered layouts. */
    connectorY?: number;

    /** The message reported by the interpreter (only valid for error nodes). */
    errorMessage?: string;

    /** True when this node is an error node or contains an error node in its subtree. */
    hasError: boolean;

    /** Indicates that the node's children are hidden by a manual collapse. */
    collapsed: boolean;
    hasChildren: boolean;
    collapsible: boolean;
    chainLength?: number;
    chainNames?: string[];

    children: IVisibleParseTreeNode[];
    parent?: IVisibleParseTreeNode;

    depth: number;
    row: number;
    centerX: number;
    top: number;
    left: number;
    width: number;
    height: number;
    footprintWidth: number;
    bottomOverflow: number;
}

export interface IParseTreeLayoutResult {
    nodes: IVisibleParseTreeNode[];
    width: number;
    height: number;
}

export interface IParseTreeErrorNode {
    node: IParseTreeNode;
    ruleName?: string;
}

export class ParseTreeLayout {
    public static readonly horizontalGap = 28;
    public static readonly verticalGap = 24;

    private static readonly defaultSize: IParseTreeNodeSize = {
        width: 80,
        height: 28,
        footprintWidth: 80,
        bottomOverflow: 0,
    };

    /**
     * Builds the visible tree from the parse tree, honoring manually collapsed nodes and optionally replacing
     * maximal chains of unary rule nodes with a single collapsed chain node.
     *
     * @param root The parse tree root.
     * @param collapsedIds Ids of the parse tree nodes whose children are hidden.
     * @param collapseChains Whether unary rule chains should be collapsed.
     * @param hiddenTokenPattern Pattern for terminal nodes which are omitted from the visible tree.
     *
     * @returns The root of the visible tree, or undefined when no parse tree is available.
     */
    public static buildVisibleTree(root: IParseTreeNode | undefined, collapsedIds: ReadonlySet<number>,
        collapseChains: boolean, hiddenTokenPattern?: RegExp): IVisibleParseTreeNode | undefined {
        if (!root) {
            return undefined;
        }

        return ParseTreeLayout.buildNode(root, undefined, collapsedIds, collapseChains, hiddenTokenPattern,
            new Map());
    }

    /**
     * Collects the ids of all rule nodes that have children and can therefore be collapsed.
     *
     * @param root The parse tree root.
     * @param hiddenTokenPattern Pattern for terminal nodes which are omitted from the visible tree.
     *
     * @returns The ids of all collapsible rule nodes in pre-order.
     */
    public static collectCollapsibleIds(root: IParseTreeNode | undefined, hiddenTokenPattern?: RegExp): number[] {
        if (!root) {
            return [];
        }

        const result: number[] = [];
        const visit = (node: IParseTreeNode): void => {
            const children = ParseTreeLayout.filteredChildren(node, hiddenTokenPattern);
            if (node.type === "rule" && children.length > 0) {
                result.push(node.id);
            }

            for (const child of children) {
                visit(child);
            }
        };
        visit(root);

        return result;
    }

    /**
     * Formats the token span of a parse tree node for display.
     *
     * @param node The parse tree node.
     *
     * @returns The formatted token range or index.
     */
    public static formatRange(node: IParseTreeNode): string {
        if (node.type === "rule") {
            if (!node.range || node.range.length === 0) {
                return "--";
            }

            if (node.range.length === 1) {
                return String(node.range.startIndex);
            }

            return `${node.range.startIndex}..${node.range.stopIndex}`;
        }

        if (!node.symbol || node.symbol.tokenIndex < 0) {
            return "no index";
        }

        return String(node.symbol.tokenIndex);
    }

    /**
     * @param root The visible tree root.
     *
     * @returns All visible nodes in pre-order.
     */
    public static collectNodes(root: IVisibleParseTreeNode): IVisibleParseTreeNode[] {
        const result: IVisibleParseTreeNode[] = [];
        ParseTreeLayout.collect(root, result);

        return result;
    }

    /**
     * Assigns top-down positions to all visible nodes. In clustered mode all leaves are aligned on the deepest
     * row; in unclustered mode every node keeps its natural depth as row.
     *
     * @param root The visible tree root.
     * @param sizes The measured node sizes by node key.
     * @param clustered Whether leaves are aligned on the deepest row.
     *
     * @returns The layout result with positions applied to the nodes and the overall graph size.
     */
    public static layout(root: IVisibleParseTreeNode, sizes: ReadonlyMap<string, IParseTreeNodeSize>,
        clustered = true): IParseTreeLayoutResult {
        const nodes = ParseTreeLayout.collectNodes(root);
        let maxDepth = 0;

        const assignDepth = (node: IVisibleParseTreeNode, depth: number): void => {
            node.depth = depth;
            maxDepth = Math.max(maxDepth, depth);
            for (const child of node.children) {
                assignDepth(child, depth + 1);
            }
        };
        assignDepth(root, 0);

        for (const node of nodes) {
            const size = sizes.get(node.key) ?? ParseTreeLayout.defaultSize;
            node.width = size.width;
            node.height = size.height;
            node.footprintWidth = Math.max(size.width, size.footprintWidth);
            node.bottomOverflow = size.bottomOverflow;
            node.row = clustered && node.children.length === 0 ? maxDepth : node.depth;
        }

        const rowHeights = new Array<number>(maxDepth + 1).fill(0);
        for (const node of nodes) {
            rowHeights[node.row] = Math.max(rowHeights[node.row], node.height);
        }

        const rowTops = new Array<number>(maxDepth + 1).fill(0);
        let currentTop = 0;
        let maxBottomOverflow = 0;
        for (let row = 0; row <= maxDepth; ++row) {
            rowTops[row] = currentTop;
            currentTop += rowHeights[row];
            if (row < maxDepth) {
                currentTop += ParseTreeLayout.verticalGap;
            }
        }

        for (const node of nodes) {
            node.top = rowTops[node.row] + (rowHeights[node.row] - node.height) / 2;
            maxBottomOverflow = Math.max(maxBottomOverflow, node.bottomOverflow);
            if (clustered && node.children.length === 0 && node.row > node.depth) {
                node.connectorY = rowTops[node.depth];
            } else {
                node.connectorY = undefined;
            }
        }

        const subtreeWidths = new Map<string, number>();
        const computeWidth = (node: IVisibleParseTreeNode): number => {
            let width = node.footprintWidth;
            if (node.children.length > 0) {
                let childrenWidth = 0;
                for (const child of node.children) {
                    childrenWidth += computeWidth(child);
                }
                childrenWidth += (node.children.length - 1) * ParseTreeLayout.horizontalGap;
                width = Math.max(width, childrenWidth);
            }

            subtreeWidths.set(node.key, width);

            return width;
        };
        const totalWidth = computeWidth(root);

        const position = (node: IVisibleParseTreeNode, left: number): void => {
            const subtreeWidth = subtreeWidths.get(node.key) ?? node.footprintWidth;
            node.centerX = left + subtreeWidth / 2;

            if (node.children.length > 0) {
                let childrenWidth = 0;
                for (const child of node.children) {
                    childrenWidth += subtreeWidths.get(child.key) ?? child.footprintWidth;
                }
                childrenWidth += (node.children.length - 1) * ParseTreeLayout.horizontalGap;

                let cursor = node.centerX - childrenWidth / 2;
                for (const child of node.children) {
                    position(child, cursor);
                    cursor += (subtreeWidths.get(child.key) ?? child.footprintWidth)
                        + ParseTreeLayout.horizontalGap;
                }
            }

            node.left = node.centerX - node.width / 2;
        };
        position(root, 0);

        for (const node of nodes) {
            if (node.connectorY !== undefined && node.parent
                && Math.abs(node.parent.centerX - node.centerX) < 0.5) {
                node.connectorY = undefined;
            }
        }

        const height = rowTops[maxDepth] + rowHeights[maxDepth] + maxBottomOverflow;

        return {
            nodes,
            width: totalWidth,
            height,
        };
    }

    /**
     * Collects all error nodes of a parse tree in parse order.
     *
     * @param root The parse tree root.
     *
     * @returns The error nodes together with the name of the enclosing rule.
     */
    public static findErrorNodes(root: IParseTreeNode | undefined): IParseTreeErrorNode[] {
        if (!root) {
            return [];
        }

        const result: IParseTreeErrorNode[] = [];
        ParseTreeLayout.collectErrorNodes(root, undefined, result);

        return result;
    }

    private static filteredChildren(node: IParseTreeNode, hiddenTokenPattern?: RegExp): IParseTreeNode[] {
        if (!hiddenTokenPattern || node.type !== "rule") {
            return node.children;
        }

        return node.children.filter((child) => {
            if (child.type !== "terminal") {
                return true;
            }

            const candidates = [child.name];
            if (child.symbol) {
                candidates.push(child.symbol.name, child.symbol.literalName, child.symbol.text);
            }

            return !candidates.some((candidate) => {
                return candidate.length > 0 && hiddenTokenPattern.test(candidate);
            });
        });
    }

    private static containsError(node: IParseTreeNode, cache: Map<number, boolean>): boolean {
        const cached = cache.get(node.id);
        if (cached !== undefined) {
            return cached;
        }

        let result = node.type === "error";
        if (!result) {
            for (const child of node.children) {
                if (ParseTreeLayout.containsError(child, cache)) {
                    result = true;
                    break;
                }
            }
        }
        cache.set(node.id, result);

        return result;
    }

    private static buildNode(node: IParseTreeNode, parent: IVisibleParseTreeNode | undefined,
        collapsedIds: ReadonlySet<number>, collapseChains: boolean,
        hiddenTokenPattern: RegExp | undefined, errorCache: Map<number, boolean>): IVisibleParseTreeNode {
        const children = ParseTreeLayout.filteredChildren(node, hiddenTokenPattern);
        if (collapseChains && node.type === "rule" && !collapsedIds.has(node.id) && children.length === 1) {
            const chain: IParseTreeNode[] = [];
            let current = node;
            let currentChildren = children;
            while (current.type === "rule" && !collapsedIds.has(current.id) && currentChildren.length === 1) {
                chain.push(current);
                current = currentChildren[0];
                currentChildren = ParseTreeLayout.filteredChildren(current, hiddenTokenPattern);
            }

            if (chain.length >= 2) {
                const first = chain[0];
                const visible: IVisibleParseTreeNode = {
                    key: `chain:${first.id}`,
                    kind: "chain",
                    source: first,
                    label: `${chain.length} unary rules`,
                    range: ParseTreeLayout.formatRange(first),
                    value: "",
                    connectorY: undefined,
                    hasError: ParseTreeLayout.containsError(first, errorCache),
                    collapsed: false,
                    hasChildren: true,
                    collapsible: false,
                    chainLength: chain.length,
                    chainNames: chain.map((entry) => {
                        return entry.name;
                    }),
                    children: [],
                    parent,
                    depth: 0,
                    row: 0,
                    centerX: 0,
                    top: 0,
                    left: 0,
                    width: 0,
                    height: 0,
                    footprintWidth: 0,
                    bottomOverflow: 0,
                };
                visible.children.push(ParseTreeLayout.buildNode(current, visible, collapsedIds, collapseChains,
                    hiddenTokenPattern, errorCache));

                return visible;
            }
        }

        const isRule = node.type === "rule";
        const hasChildren = isRule && children.length > 0;
        const collapsed = hasChildren && collapsedIds.has(node.id);
        const isImplicitTerminal = node.type === "terminal" && node.implicit === true;
        const visible: IVisibleParseTreeNode = {
            key: String(node.id),
            kind: node.type,
            source: node,
            label: node.name,
            range: ParseTreeLayout.formatRange(node),
            value: isRule || isImplicitTerminal ? "" : node.symbol?.text ?? "",
            connectorY: undefined,
            errorMessage: node.type === "error" ? node.error ?? node.symbol?.text ?? "" : undefined,
            hasError: ParseTreeLayout.containsError(node, errorCache),
            collapsed,
            hasChildren,
            collapsible: hasChildren && node.type === "rule",
            children: [],
            parent,
            depth: 0,
            row: 0,
            centerX: 0,
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            footprintWidth: 0,
            bottomOverflow: 0,
        };

        if (isRule && !collapsed) {
            for (const child of children) {
                visible.children.push(ParseTreeLayout.buildNode(child, visible, collapsedIds, collapseChains,
                    hiddenTokenPattern, errorCache));
            }
        }

        return visible;
    }

    private static collect(node: IVisibleParseTreeNode, result: IVisibleParseTreeNode[]): void {
        result.push(node);
        for (const child of node.children) {
            ParseTreeLayout.collect(child, result);
        }
    }

    private static collectErrorNodes(node: IParseTreeNode, ruleName: string | undefined,
        result: IParseTreeErrorNode[]): void {
        if (node.type === "error") {
            result.push({ node, ruleName });
        }

        const currentRule = node.type === "rule" ? node.name : ruleName;
        for (const child of node.children) {
            ParseTreeLayout.collectErrorNodes(child, currentRule, result);
        }
    }
}
