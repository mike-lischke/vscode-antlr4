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
        expect(centered.height).toBe(140);
        expect(left.width).toBe(197);
        expect(left.height).toBe(140);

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

    it("marks non-terminal references with their node path and rule name", () => {
        const model = diagram(true, sequence(nonTerminal("LineContinuation", "LineContinuation")));
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(model, "center");
        const groups = layout.primitives.flatMap((primitive) => {
            return primitive.type === "group" ? [primitive] : [];
        });
        expect(groups).toHaveLength(1);
        expect(groups[0].className).toBe("non-terminal");
        expect(groups[0].attributes).toEqual({
            "data-rrd-node": "item/0",
            "data-rrd-rule": "LineContinuation",
            "data-rrd-expanded": "false",
            "role": "button",
            "tabindex": "0",
            "aria-expanded": "false",
            "aria-label": "Expand rule LineContinuation",
        });
    });

    it("inlines expanded rule definitions and supports nested expansion", () => {
        const model = diagram(true, sequence(
            nonTerminal("LineContinuation", "LineContinuation"),
            terminal("End"),
        ));
        const collapsed = RailroadDiagramLayout.layoutRailroadDiagram(model, "center");
        const expansion: IRRDDiagramNode = diagram(true, sequence(
            terminal("Backslash"),
            nonTerminal("Continuation", "Continuation"),
        ));
        const expanded = RailroadDiagramLayout.layoutRailroadDiagram(model, "center", new Map([
            ["item/0", expansion],
            ["item/0/definition/item/1", diagram(true, sequence(terminal("NewLine")))],
        ]));

        expect(expanded.width).toBeGreaterThan(collapsed.width);
        expect(expanded.height).toBeGreaterThan(collapsed.height);

        const headers = expanded.primitives.flatMap((primitive) => {
            return primitive.type === "group" && primitive.className === "rrd-expanded-header" ? [primitive] : [];
        });
        expect(headers.map((header) => {
            return header.attributes?.["data-rrd-node"];
        }).sort()).toEqual([
            "item/0",
            "item/0/definition/item/1",
        ]);
        expect(headers.map((header) => {
            return header.attributes?.["data-rrd-expanded"];
        })).toEqual(["true", "true"]);
        for (const header of headers) {
            const background = header.children.find((child) => {
                return child.type === "path" && child.className === "rrd-expanded-header-bg";
            });
            expect(background).toBeDefined();
            const badge = header.children.find((child) => {
                return child.type === "text" && child.className === "rrd-expanded-badge-text";
            });
            expect(badge).toMatchObject({ text: "EXPANDED" });
        }

        const referenceGroups = expanded.primitives.flatMap((primitive) => {
            return primitive.type === "group" && primitive.className === "non-terminal" ? [primitive] : [];
        });
        expect(referenceGroups).toHaveLength(0);
    });

    it("renders predicates as dashed pills", () => {
        const model = diagram(true, sequence({
            kind: "comment",
            text: "{predicate}?",
            cls: "rrd-predicate",
        }));
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(model, "center");
        const group = layout.primitives.flatMap((primitive) => {
            return primitive.type === "group" && primitive.className === "comment rrd-predicate"
                ? [primitive]
                : [];
        })[0];
        expect(group).toBeDefined();

        const pill = group.children.find((child) => {
            return child.type === "rect" && child.className === "rrd-predicate-pill";
        });
        expect(pill).toMatchObject({
            type: "rect",
            height: 22,
            rx: 11,
            ry: 11,
        });
    });

    it("includes wrapped lower alternatives in a choice height", () => {
        const model = diagram(true, choice(
            sequence(terminal("A")),
            stack(sequence(terminal("B")), sequence(terminal("C"))),
        ));
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(model, "center");

        expect(layout.height).toBe(178);
    });

    it("extends expanded diagram connectors to the frame and marks both intersections", () => {
        const model = diagram(true, sequence(nonTerminal("Ref", "Ref")));
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(model, "center", new Map([
            ["item/0", diagram(true, sequence(terminal("A")))],
        ]));
        const box = layout.primitives.find((primitive) => {
            return primitive.type === "rect" && primitive.className === "rrd-expanded-box";
        });
        expect(box?.type).toBe("rect");
        if (box?.type !== "rect") {
            throw new Error("Expected an expanded box.");
        }

        const dots = layout.primitives.filter((primitive) => {
            return primitive.type === "rect" && primitive.className === "rrd-expanded-dot";
        });
        expect(dots).toHaveLength(2);
        expect(dots.map((dot) => {
            return dot.type === "rect" ? dot.x + dot.width / 2 : 0;
        }).sort((a, b) => {
            return a - b;
        })).toEqual([box.x, box.x + box.width]);
        for (const dot of dots) {
            expect(dot).toMatchObject({
                type: "rect",
                width: 6,
                height: 6,
                rx: 3,
                ry: 3,
            });
        }
    });
});
