/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import type { IRRDDiagramNode, IRRDNode } from "../../src/webview-scripts/types.js";
import { RailroadDiagramLayout } from "../../src/webview-scripts/RailroadDiagramLayout.js";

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

describe("Railroad Diagram Layout", () => {
    it("lays out a simple rule with start and end markers", () => {
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(
            diagram(false, choice(stack(sequence(terminal("A"))))), "center");

        expect(layout.width).toBe(168.5);
        expect(layout.height).toBe(62);
        const groups = layout.primitives.filter((primitive) => {
            return primitive.type === "group";
        });
        expect(groups).toHaveLength(1);
        expect(groups[0].className).toBe("terminal");
    });

    it("stacks wrapped sequences and aligns rows according to the requested alignment", () => {
        const model = diagram(true, choice(stack(
            sequence(terminal("A")),
            sequence(terminal("BB")),
        )));

        const centered = RailroadDiagramLayout.layoutRailroadDiagram(model, "center");
        const left = RailroadDiagramLayout.layoutRailroadDiagram(model, "left");
        expect(centered.width).toBe(197);
        expect(centered.height).toBe(139);
        expect(left.width).toBe(197);
        expect(left.height).toBe(139);

        const rectX = (layout: typeof centered): number[] => {
            return layout.primitives.flatMap((primitive) => {
                if (primitive.type !== "group") {
                    return [];
                }

                return primitive.children.filter((child) => {
                    return child.type === "rect";
                }).map((rect) => {
                    return rect.x;
                });
            });
        };

        expect(rectX(centered)).toEqual([84.25, 80]);
        expect(rectX(left)).toEqual([70, 70]);
    });

    it("renders repetition and comments with their CSS classes", () => {
        const model = diagram(true, choice(stack(sequence(
            { kind: "zeroOrMore", item: nonTerminal("item") },
            comment("note"),
        ))));
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(model, "center");
        expect(layout.width).toBe(302);
        expect(layout.height).toBe(94);

        const classNames = layout.primitives.flatMap((primitive) => {
            if (primitive.type === "group") {
                return [primitive.className, ...primitive.children.map((child) => {
                    return child.type === "text" ? child.className : undefined;
                })];
            }

            return [];
        });
        expect(classNames).toContain("non-terminal");
        expect(classNames).toContain("comment");

        const paths = layout.primitives.filter((primitive) => {
            return primitive.type === "path";
        }).map((primitive) => {
            return primitive.d;
        });
        expect(paths).toContain("M90 20h74");
        expect(paths).toContain("M100 74h54");
    });
});
