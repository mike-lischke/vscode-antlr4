/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { arcRadius, PathBuilder } from "./PathBuilder.js";
import type { IRRDDiagramNode, IRRDNode, IRRDTextNode, RRDDiagramAlignment } from "./types.js";

const verticalSeparation = 16;
const wrappedRowSpacing = 12;
const charWidth = 8.5;
const commentCharWidth = 7;
const diagramPadding = 20;
const expandedPaddingX = 20;
const expandedTopPadding = 6;
const expandedBottomPadding = 12;
const expandedHeaderHeight = 20;
const expandedHeaderGap = 10;
const expandedBadgeText = "EXPANDED";
const expandedBadgeWidth = 68;
const expandedBadgeHeight = 16;
const referenceToggleWidth = 20;

/** The natural height of a terminal or non-terminal node in diagram coordinates. */
export const railroadNodeHeight = 22;

export interface IRRDPathPrimitive {
    type: "path";
    d: string;
    className?: string;
}

export interface IRRDRectPrimitive {
    type: "rect";
    x: number;
    y: number;
    width: number;
    height: number;
    rx?: number;
    ry?: number;
    className?: string;
}

export interface IRRDTextPrimitive {
    type: "text";
    x: number;
    y: number;
    text: string;
    className?: string;
}

export interface IRRDGroupPrimitive {
    type: "group";
    className?: string;
    attributes?: Record<string, string>;
    children: IRRDPrimitive[];
}

export type IRRDPrimitive = IRRDPathPrimitive | IRRDRectPrimitive | IRRDTextPrimitive | IRRDGroupPrimitive;

export interface IRRDLayoutResult {
    width: number;
    height: number;
    primitives: IRRDPrimitive[];
}

interface IRRDLayoutContext {
    alignment: RRDDiagramAlignment;
    primitives: IRRDPrimitive[];
}

interface IRRDNodeReference {
    path: string;
    ruleName: string;
}

interface IRRDLayoutNode {
    width: number;
    height: number;
    up: number;
    down: number;
    needsSpace: boolean;
    format(x: number, y: number, width: number, context: IRRDLayoutContext): void;
}

export class RailroadDiagramLayout {
    /**
     * Computes the deterministic layout of a railroad diagram.
     *
     * @param diagram The diagram model to lay out.
     * @param alignment The horizontal alignment used for wrapped or narrower content.
     * @param expansions Diagrams of expanded non-terminal nodes, keyed by their node path.
     *
     * @returns The diagram dimensions and SVG primitives.
     */
    public static layoutRailroadDiagram(diagram: IRRDDiagramNode, alignment: RRDDiagramAlignment,
        expansions: ReadonlyMap<string, IRRDDiagramNode> = new Map()): IRRDLayoutResult {
        const root = RailroadDiagramLayout.createDiagramNode(diagram, expansions);
        const context: IRRDLayoutContext = { alignment, primitives: [] };
        root.format(diagramPadding, diagramPadding + root.up, root.width, context);

        return {
            width: root.width + diagramPadding * 2,
            height: root.up + root.height + root.down + diagramPadding * 2,
            primitives: context.primitives,
        };
    }

    private static determineGaps(outer: number, inner: number, alignment: RRDDiagramAlignment): [number, number] {
        const difference = outer - inner;
        if (alignment === "left") {
            return [0, difference];
        }

        return [difference / 2, difference / 2];
    }

    private static addPath(context: IRRDLayoutContext, path: PathBuilder): void {
        context.primitives.push(path.toPrimitive());
    }

    private static createSkipNode(): IRRDLayoutNode {
        return {
            width: 0,
            height: 0,
            up: 0,
            down: 0,
            needsSpace: false,
            format: (x, y, allocatedWidth, context) => {
                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).right(allocatedWidth));
            },
        };
    }

    private static createTextNode(kind: "terminal" | "nonTerminal" | "comment", text: string,
        cls?: string, reference?: IRRDNodeReference): IRRDLayoutNode {
        const isComment = kind === "comment";
        const isPredicate = isComment && (cls?.split(/\s+/).includes("rrd-predicate") ?? false);
        const extraWidth = reference ? referenceToggleWidth : 0;
        const width = text.length * (isComment ? commentCharWidth : charWidth) + (isComment ? 10 : 20) + extraWidth;
        const verticalExtent = isComment && !isPredicate ? 8 : railroadNodeHeight / 2;

        return {
            width,
            height: 0,
            up: verticalExtent,
            down: verticalExtent,
            needsSpace: true,
            format: (x, y, allocatedWidth, context) => {
                const gaps = RailroadDiagramLayout.determineGaps(allocatedWidth, width, context.alignment);
                const children: IRRDPrimitive[] = [
                    new PathBuilder(x, y).h(gaps[0]).toPrimitive(),
                    new PathBuilder(x + gaps[0] + width, y).h(gaps[1]).toPrimitive(),
                ];
                const itemX = x + gaps[0];
                const className = [kind === "nonTerminal" ? "non-terminal" : kind, cls].filter(Boolean).join(" ");

                if (isComment) {
                    if (isPredicate) {
                        children.push({
                            type: "rect",
                            x: itemX,
                            y: y - verticalExtent,
                            width,
                            height: verticalExtent * 2,
                            rx: verticalExtent,
                            ry: verticalExtent,
                            className: "rrd-predicate-pill",
                        });
                    }

                    children.push({
                        type: "text",
                        x: itemX + width / 2,
                        y: isPredicate ? y + 4 : y + 5,
                        text,
                        className: "comment",
                    });
                } else {
                    if (kind === "nonTerminal") {
                        children.push({
                            type: "rect",
                            x: itemX,
                            y: y - verticalExtent,
                            width,
                            height: railroadNodeHeight,
                            rx: 8,
                            ry: 8,
                        });
                    } else {
                        children.push({
                            type: "rect",
                            x: itemX,
                            y: y - verticalExtent,
                            width,
                            height: railroadNodeHeight,
                            rx: railroadNodeHeight / 2,
                            ry: railroadNodeHeight / 2,
                        });
                    }

                    children.push({
                        type: "text",
                        x: reference ? itemX + (width - referenceToggleWidth) / 2 : itemX + width / 2,
                        y: y + 4,
                        text,
                    });

                    if (reference) {
                        children.push(RailroadDiagramLayout.createToggleIcon(itemX + width - 14, y, false));
                    }
                }

                const group: IRRDGroupPrimitive = { type: "group", className, children };
                if (reference) {
                    group.attributes = {
                        "data-rrd-node": reference.path,
                        "data-rrd-rule": reference.ruleName,
                        "data-rrd-expanded": "false",
                        "role": "button",
                        "tabindex": "0",
                        "aria-expanded": "false",
                        "aria-label": `Expand rule ${reference.ruleName}`,
                    };
                }

                context.primitives.push(group);
            },
        };
    }

    private static createToggleIcon(x: number, y: number, expanded: boolean): IRRDPathPrimitive {
        const builder = new PathBuilder(x - 4, y).h(8);
        if (!expanded) {
            builder.m(-4, -4).v(8);
        }

        const primitive = builder.toPrimitive();
        primitive.className = "rrd-toggle-icon";

        return primitive;
    }

    private static createSequenceNode(items: IRRDLayoutNode[]): IRRDLayoutNode {
        let width = 0;
        let up = 0;
        let height = 0;
        let down = 0;

        for (const item of items) {
            width += item.width + (item.needsSpace ? 20 : 0);
            up = Math.max(up, item.up - height);
            height += item.height;
            down = Math.max(down - item.height, item.down);
        }

        if (items.length > 0) {
            if (items[0].needsSpace) {
                width -= 10;
            }

            if (items[items.length - 1].needsSpace) {
                width -= 10;
            }
        }

        return {
            width,
            height,
            up,
            down,
            needsSpace: true,
            format: (x, y, allocatedWidth, context) => {
                const gaps = RailroadDiagramLayout.determineGaps(allocatedWidth, width, context.alignment);
                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(gaps[0]));
                RailroadDiagramLayout.addPath(context,
                    new PathBuilder(x + gaps[0] + width, y + height).h(gaps[1]));

                let cursorX = x + gaps[0];
                let cursorY = y;
                for (let i = 0; i < items.length; ++i) {
                    const item = items[i];
                    if (item.needsSpace && i > 0) {
                        RailroadDiagramLayout.addPath(context, new PathBuilder(cursorX, cursorY).h(10));
                        cursorX += 10;
                    }

                    item.format(cursorX, cursorY, item.width, context);
                    cursorX += item.width;
                    cursorY += item.height;
                    if (item.needsSpace && i < items.length - 1) {
                        RailroadDiagramLayout.addPath(context, new PathBuilder(cursorX, cursorY).h(10));
                        cursorX += 10;
                    }
                }
            },
        };
    }

    private static createStackNode(items: IRRDLayoutNode[]): IRRDLayoutNode {
        if (items.length === 0) {
            return RailroadDiagramLayout.createSkipNode();
        }

        let width = 0;
        for (const item of items) {
            width = Math.max(width, item.width + (item.needsSpace ? 20 : 0));
        }

        if (items.length > 1) {
            width += arcRadius * 2;
        }

        const last = items.length - 1;
        let height = 0;
        for (let i = 0; i < items.length; ++i) {
            const item = items[i];
            height += item.height;
            if (i > 0) {
                height += Math.max(arcRadius * 2, item.up + verticalSeparation + wrappedRowSpacing);
            }

            if (i < last) {
                height += Math.max(arcRadius * 2, item.down + verticalSeparation + wrappedRowSpacing);
            }
        }

        return {
            width,
            height,
            up: items[0].up,
            down: items[last].down,
            needsSpace: true,
            format: (x, y, allocatedWidth, context) => {
                const gaps = RailroadDiagramLayout.determineGaps(allocatedWidth, width, context.alignment);
                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(gaps[0]));
                x += gaps[0];
                const initialX = x;

                if (items.length > 1) {
                    RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(arcRadius));
                    x += arcRadius;
                }

                const innerWidth = width - (items.length > 1 ? arcRadius * 2 : 0);
                for (let i = 0; i < items.length; ++i) {
                    const item = items[i];
                    item.format(x, y, innerWidth, context);
                    x += innerWidth;
                    y += item.height;

                    if (i !== last) {
                        const next = items[i + 1];
                        RailroadDiagramLayout.addPath(context, new PathBuilder(x, y)
                            .arc("ne")
                            .down(Math.max(0, item.down + verticalSeparation + wrappedRowSpacing - arcRadius * 2))
                            .arc("es")
                            .left(innerWidth)
                            .arc("nw")
                            .down(Math.max(0, next.up + verticalSeparation + wrappedRowSpacing - arcRadius * 2))
                            .arc("ws"));
                        y += Math.max(item.down + verticalSeparation + wrappedRowSpacing, arcRadius * 2)
                            + Math.max(next.up + verticalSeparation + wrappedRowSpacing, arcRadius * 2);
                        x = initialX + arcRadius;
                    }
                }

                if (items.length > 1) {
                    RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(arcRadius));
                    x += arcRadius;
                }

                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(gaps[1]));
            },
        };
    }

    private static createChoiceNode(items: IRRDLayoutNode[], normal: number): IRRDLayoutNode {
        if (items.length === 0) {
            return RailroadDiagramLayout.createSkipNode();
        }

        const normalIndex = Math.max(0, Math.min(normal, items.length - 1));
        const normalItem = items[normalIndex];
        const last = items.length - 1;
        let width = 0;
        for (const item of items) {
            width = Math.max(width, item.width);
        }
        width += arcRadius * 4;

        const height = normalItem.height;
        let up = items[0].up;
        for (let i = 0; i < normalIndex; ++i) {
            const arcs = i === normalIndex - 1 ? arcRadius * 2 : arcRadius;
            up += Math.max(arcs, items[i].height + items[i].down + verticalSeparation + items[i + 1].up);
        }

        let down = items[last].height + items[last].down;
        for (let i = normalIndex + 1; i <= last; ++i) {
            const arcs = i === normalIndex + 1 ? arcRadius * 2 : arcRadius;
            down += Math.max(arcs, items[i - 1].height + items[i - 1].down + verticalSeparation + items[i].up);
        }
        down -= normalItem.height;

        return {
            width,
            height,
            up,
            down,
            needsSpace: false,
            format: (x, y, allocatedWidth, context) => {
                const gaps = RailroadDiagramLayout.determineGaps(allocatedWidth, width, context.alignment);
                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(gaps[0]));
                RailroadDiagramLayout.addPath(context,
                    new PathBuilder(x + gaps[0] + width, y + height).h(gaps[1]));
                x += gaps[0];

                const innerWidth = width - arcRadius * 4;
                let distanceFromY = 0;
                for (let i = normalIndex - 1; i >= 0; --i) {
                    const item = items[i];
                    if (i === normalIndex - 1) {
                        distanceFromY = Math.max(arcRadius * 2, normalItem.up + verticalSeparation + item.down
                            + item.height);
                    }

                    RailroadDiagramLayout.addPath(context, new PathBuilder(x, y)
                        .arc("se")
                        .up(distanceFromY - arcRadius * 2)
                        .arc("wn"));
                    item.format(x + arcRadius * 2, y - distanceFromY, innerWidth, context);
                    RailroadDiagramLayout.addPath(context,
                        new PathBuilder(x + arcRadius * 2 + innerWidth, y - distanceFromY + item.height)
                            .arc("ne")
                            .down(distanceFromY - item.height + height - arcRadius * 2)
                            .arc("ws"));

                    distanceFromY += Math.max(arcRadius, item.up + verticalSeparation
                        + (i === 0 ? 0 : items[i - 1].down + items[i - 1].height));
                }

                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).right(arcRadius * 2));
                normalItem.format(x + arcRadius * 2, y, innerWidth, context);
                RailroadDiagramLayout.addPath(context,
                    new PathBuilder(x + arcRadius * 2 + innerWidth, y + height).right(arcRadius * 2));

                for (let i = normalIndex + 1; i <= last; ++i) {
                    const item = items[i];
                    if (i === normalIndex + 1) {
                        distanceFromY = Math.max(arcRadius * 2, height + normalItem.down + verticalSeparation
                            + item.up);
                    }

                    RailroadDiagramLayout.addPath(context, new PathBuilder(x, y)
                        .arc("ne")
                        .down(distanceFromY - arcRadius * 2)
                        .arc("ws"));
                    item.format(x + arcRadius * 2, y + distanceFromY, innerWidth, context);
                    RailroadDiagramLayout.addPath(context,
                        new PathBuilder(x + arcRadius * 2 + innerWidth, y + distanceFromY + item.height)
                            .arc("se")
                            .up(distanceFromY - arcRadius * 2 + item.height - height)
                            .arc("wn"));

                    distanceFromY += Math.max(arcRadius, item.height + item.down + verticalSeparation
                        + (i === last ? 0 : items[i + 1].up));
                }
            },
        };
    }

    private static createOneOrMoreNode(item: IRRDLayoutNode): IRRDLayoutNode {
        const repeat = RailroadDiagramLayout.createSkipNode();
        const width = Math.max(item.width, repeat.width) + arcRadius * 2;
        const height = item.height;
        const down = Math.max(arcRadius * 2,
            item.down + verticalSeparation + repeat.up + repeat.height + repeat.down);

        return {
            width,
            height,
            up: item.up,
            down,
            needsSpace: true,
            format: (x, y, allocatedWidth, context) => {
                const gaps = RailroadDiagramLayout.determineGaps(allocatedWidth, width, context.alignment);
                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(gaps[0]));
                RailroadDiagramLayout.addPath(context,
                    new PathBuilder(x + gaps[0] + width, y + height).h(gaps[1]));
                x += gaps[0];

                RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).right(arcRadius));
                item.format(x + arcRadius, y, width - arcRadius * 2, context);
                RailroadDiagramLayout.addPath(context,
                    new PathBuilder(x + width - arcRadius, y + height).right(arcRadius));

                const distanceFromY = Math.max(arcRadius * 2,
                    item.height + item.down + verticalSeparation + repeat.up);
                RailroadDiagramLayout.addPath(context, new PathBuilder(x + arcRadius, y)
                    .arc("nw")
                    .down(distanceFromY - arcRadius * 2)
                    .arc("ws"));
                repeat.format(x + arcRadius, y + distanceFromY, width - arcRadius * 2, context);
                RailroadDiagramLayout.addPath(context,
                    new PathBuilder(x + width - arcRadius, y + distanceFromY + repeat.height)
                        .arc("se")
                        .up(distanceFromY - arcRadius * 2 + repeat.height - item.height)
                        .arc("en"));
            },
        };
    }

    private static createStartNode(complex: boolean): IRRDLayoutNode {
        return {
            width: 20,
            height: 0,
            up: 10,
            down: 10,
            needsSpace: false,
            format: (x, y, _allocatedWidth, context) => {
                const path = new PathBuilder(x, y - 10);
                if (complex) {
                    path.down(20).m(0, -10).right(20);
                } else {
                    path.down(20).m(10, -20).down(20).m(-10, -10).right(20);
                }

                RailroadDiagramLayout.addPath(context, path);
            },
        };
    }

    private static createEndNode(complex: boolean): IRRDLayoutNode {
        return {
            width: 20,
            height: 0,
            up: 10,
            down: 10,
            needsSpace: false,
            format: (x, y, _allocatedWidth, context) => {
                const path = new PathBuilder(x, y).h(20);
                if (complex) {
                    path.m(0, -10).v(20);
                } else {
                    path.m(-10, -10).v(20).m(10, -20).v(20);
                }

                RailroadDiagramLayout.addPath(context, path);
            },
        };
    }

    private static createNode(node: IRRDNode, path: string,
        expansions: ReadonlyMap<string, IRRDDiagramNode>): IRRDLayoutNode {
        switch (node.kind) {
            case "terminal": {
                if (node.ruleName) {
                    const expanded = expansions.get(path);
                    if (expanded) {
                        return RailroadDiagramLayout.createExpandedNode(node, expanded, path, expansions);
                    }

                    return RailroadDiagramLayout.createTextNode("terminal", node.text, node.cls, {
                        path,
                        ruleName: node.ruleName,
                    });
                }

                return RailroadDiagramLayout.createTextNode("terminal", node.text, node.cls);
            }

            case "nonTerminal": {
                if (node.ruleName) {
                    const expanded = expansions.get(path);
                    if (expanded) {
                        return RailroadDiagramLayout.createExpandedNode(node, expanded, path, expansions);
                    }

                    return RailroadDiagramLayout.createTextNode("nonTerminal", node.text, node.cls, {
                        path,
                        ruleName: node.ruleName,
                    });
                }

                return RailroadDiagramLayout.createTextNode("nonTerminal", node.text, node.cls);
            }

            case "comment": {
                return RailroadDiagramLayout.createTextNode("comment", node.text, node.cls);
            }

            case "sequence": {
                return RailroadDiagramLayout.createSequenceNode(node.items.map((item, index) => {
                    return RailroadDiagramLayout.createNode(item, `${path}/${index}`, expansions);
                }));
            }

            case "stack": {
                return RailroadDiagramLayout.createStackNode(node.items.map((item, index) => {
                    return RailroadDiagramLayout.createNode(item, `${path}/${index}`, expansions);
                }));
            }

            case "choice": {
                return RailroadDiagramLayout.createChoiceNode(node.items.map((item, index) => {
                    return RailroadDiagramLayout.createNode(item, `${path}/${index}`, expansions);
                }), node.normal);
            }

            case "optional": {
                return RailroadDiagramLayout.createChoiceNode([
                    RailroadDiagramLayout.createSkipNode(),
                    RailroadDiagramLayout.createNode(node.item, `${path}/item`, expansions),
                ], 1);
            }

            case "zeroOrMore": {
                return RailroadDiagramLayout.createChoiceNode([
                    RailroadDiagramLayout.createSkipNode(),
                    RailroadDiagramLayout.createOneOrMoreNode(
                        RailroadDiagramLayout.createNode(node.item, `${path}/item`, expansions)),
                ], 1);
            }

            case "oneOrMore": {
                return RailroadDiagramLayout.createOneOrMoreNode(
                    RailroadDiagramLayout.createNode(node.item, `${path}/item`, expansions));
            }

            case "diagram": {
                return RailroadDiagramLayout.createNode(node.item, `${path}/item`, expansions);
            }
        }
    }

    private static createExpandedNode(node: IRRDTextNode, expansion: IRRDDiagramNode, path: string,
        expansions: ReadonlyMap<string, IRRDDiagramNode>): IRRDLayoutNode {
        const innerNode = RailroadDiagramLayout.createNode(expansion.item, `${path}/definition/item`, expansions);
        const displayText = node.text.length > 0 ? node.text : node.ruleName ?? "";
        const headerTextWidth = Math.max(20, displayText.length * charWidth) + expandedBadgeWidth;
        const contentWidth = Math.max(innerNode.width, headerTextWidth);
        const width = contentWidth + expandedPaddingX * 2;
        const up = innerNode.up + expandedHeaderGap + expandedHeaderHeight + expandedTopPadding;
        const down = innerNode.down + expandedBottomPadding;
        const height = innerNode.height;

        return {
            width,
            height,
            up,
            down,
            needsSpace: true,
            format: (x, y, allocatedWidth, context) => {
                const gaps = RailroadDiagramLayout.determineGaps(allocatedWidth, width, context.alignment);
                const boxX = x + gaps[0];
                const boxTop = y - up;
                const headerHeight = expandedTopPadding + expandedHeaderHeight;
                const headerCenter = boxTop + headerHeight / 2;
                const dividerY = boxTop + headerHeight;

                context.primitives.push(new PathBuilder(x, y).h(gaps[0]).toPrimitive());
                context.primitives.push(new PathBuilder(boxX + width, y + height).h(gaps[1]).toPrimitive());
                context.primitives.push({
                    type: "rect",
                    x: boxX,
                    y: boxTop,
                    width,
                    height: up + height + down,
                    rx: 8,
                    ry: 8,
                    className: "rrd-expanded-box",
                });

                const innerX = boxX + (width - innerNode.width) / 2;
                const innerExitX = innerX + innerNode.width;
                const exitY = y + height;
                context.primitives.push({
                    type: "path",
                    d: new PathBuilder(boxX, y).h(innerX - boxX).toPrimitive().d,
                });
                context.primitives.push({
                    type: "path",
                    d: new PathBuilder(innerExitX, exitY).h(boxX + width - innerExitX).toPrimitive().d,
                });
                innerNode.format(innerX, y, innerNode.width, context);
                context.primitives.push({
                    type: "rect",
                    x: boxX - 3,
                    y: y - 3,
                    width: 6,
                    height: 6,
                    rx: 3,
                    ry: 3,
                    className: "rrd-expanded-dot",
                });
                context.primitives.push({
                    type: "rect",
                    x: boxX + width - 3,
                    y: exitY - 3,
                    width: 6,
                    height: 6,
                    rx: 3,
                    ry: 3,
                    className: "rrd-expanded-dot",
                });

                const headerBgX = boxX + 1;
                const headerBgY = boxTop + 1;
                const headerBgWidth = width - 2;
                const headerBgHeight = headerHeight - 1;
                const headerRadius = 7;
                const headerBgPath = `M${headerBgX + headerRadius} ${headerBgY}` +
                    `h${headerBgWidth - headerRadius * 2}` +
                    `a${headerRadius} ${headerRadius} 0 0 1 ${headerRadius} ${headerRadius}` +
                    `v${headerBgHeight - headerRadius}` +
                    `h${-headerBgWidth}` +
                    `v${-(headerBgHeight - headerRadius)}` +
                    `a${headerRadius} ${headerRadius} 0 0 1 ${headerRadius} ${-headerRadius}z`;
                const badgeX = boxX + width - 8 - expandedBadgeWidth;
                const badgeY = headerCenter - expandedBadgeHeight / 2;

                context.primitives.push({
                    type: "group",
                    className: "rrd-expanded-header",
                    attributes: {
                        "data-rrd-node": path,
                        "data-rrd-rule": node.ruleName ?? "",
                        "data-rrd-expanded": "true",
                        "role": "button",
                        "tabindex": "0",
                        "aria-expanded": "true",
                        "aria-label": `Collapse rule ${node.ruleName ?? displayText}`,
                    },
                    children: [
                        {
                            type: "path",
                            d: headerBgPath,
                            className: "rrd-expanded-header-bg",
                        },
                        {
                            type: "path",
                            d: new PathBuilder(boxX + 1, dividerY).h(width - 2).toPrimitive().d,
                            className: "rrd-expanded-divider",
                        },
                        {
                            type: "rect",
                            x: boxX + 1,
                            y: boxTop + 1,
                            width: width - 2,
                            height: headerHeight - 1,
                            className: "rrd-expanded-header-hit",
                        },
                        RailroadDiagramLayout.createToggleIcon(boxX + 12, headerCenter, true),
                        {
                            type: "text",
                            x: boxX + 24,
                            y: headerCenter + 4,
                            text: displayText,
                            className: "rrd-expanded-title",
                        },
                        {
                            type: "rect",
                            x: badgeX,
                            y: badgeY,
                            width: expandedBadgeWidth,
                            height: expandedBadgeHeight,
                            rx: expandedBadgeHeight / 2,
                            ry: expandedBadgeHeight / 2,
                            className: "rrd-expanded-badge",
                        },
                        {
                            type: "text",
                            x: badgeX + expandedBadgeWidth / 2,
                            y: headerCenter + 4,
                            text: expandedBadgeText,
                            className: "rrd-expanded-badge-text",
                        },
                    ],
                });
            },
        };
    }

    private static createDiagramNode(diagram: IRRDDiagramNode,
        expansions: ReadonlyMap<string, IRRDDiagramNode>): IRRDLayoutNode {
        const items = [
            RailroadDiagramLayout.createStartNode(diagram.complex),
            RailroadDiagramLayout.createNode(diagram.item, "item", expansions),
            RailroadDiagramLayout.createEndNode(diagram.complex),
        ];
        let width = 0;
        let up = 0;
        let height = 0;
        let down = 0;

        for (const item of items) {
            width += item.width + (item.needsSpace ? 20 : 0);
            up = Math.max(up, item.up - height);
            height += item.height;
            down = Math.max(down - item.height, item.down);
        }

        return {
            width,
            height,
            up,
            down,
            needsSpace: false,
            format: (x, y, _allocatedWidth, context) => {
                for (const item of items) {
                    if (item.needsSpace) {
                        RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(10));
                        x += 10;
                    }

                    item.format(x, y, item.width, context);
                    x += item.width;
                    y += item.height;
                    if (item.needsSpace) {
                        RailroadDiagramLayout.addPath(context, new PathBuilder(x, y).h(10));
                        x += 10;
                    }
                }
            },
        };
    }
}
