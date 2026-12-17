/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { atnGridSize, computeATNEdgeRoutes, layoutATNGraph } from "../../src/webview-scripts/ATNGraphLayout.js";
import type { IATNGraphData, IATNLink, IATNNode } from "../../src/webview-scripts/types.js";
import { ATNStateType } from "../../src/webview-scripts/types.js";

const makeNode = (id: number): IATNNode => {
    return { id, name: String(id), type: ATNStateType.BASIC };
};

const makeLink = (source: number, target: number): IATNLink => {
    return { source, target, type: 1, labels: [] };
};

const makeGraph = (nodeCount: number, links: Array<[number, number]>): IATNGraphData => {
    return {
        nodes: Array.from({ length: nodeCount }, (_, index) => {
            return makeNode(index);
        }),
        links: links.map(([source, target]) => {
            return makeLink(source, target);
        }),
    };
};

const expectNoOverlaps = (graph: IATNGraphData, positions: Array<{ x: number; y: number; }>,
    sizes?: Array<{ width: number; height: number; }>): void => {
    for (let i = 0; i < positions.length; ++i) {
        const widthI = sizes?.[i]?.width ?? 60;
        const heightI = sizes?.[i]?.height ?? 60;
        for (let j = i + 1; j < positions.length; ++j) {
            const widthJ = sizes?.[j]?.width ?? 60;
            const heightJ = sizes?.[j]?.height ?? 60;
            const overlapX = Math.abs(positions[i].x - positions[j].x) < (widthI + widthJ) / 2;
            const overlapY = Math.abs(positions[i].y - positions[j].y) < (heightI + heightJ) / 2;
            expect(overlapX && overlapY, `${graph.nodes[i].id} overlaps ${graph.nodes[j].id}`).toBe(false);
        }
    }
};

describe("ATN Graph Layout", () => {
    it("places a linear path on consecutive grid columns", () => {
        const graph = makeGraph(4, [[0, 1], [1, 2], [2, 3]]);
        const result = layoutATNGraph(graph);

        expect(result.positions.map((position) => {
            return position.layer;
        })).toEqual([0, 1, 2, 3]);
        expect(result.positions.map((position) => {
            return position.order;
        })).toEqual([0, 0, 0, 0]);
        expect(result.crossings).toBe(0);
        expect(result.backEdges).toEqual([]);
        expect(new Set(result.positions.map((position) => {
            return position.y;
        })).size).toBe(1);

        for (let i = 1; i < result.positions.length; ++i) {
            expect(result.positions[i].x).toBeGreaterThan(result.positions[i - 1].x);
        }

        expectNoOverlaps(graph, result.positions);
    });

    it("reorders parallel branches to avoid crossings", () => {
        const graph = makeGraph(5, [[0, 1], [0, 2], [1, 4], [2, 3]]);
        const result = layoutATNGraph(graph);

        expect(result.positions[4].layer).toBe(2);
        expect(result.positions[3].layer).toBe(2);
        expect(result.positions[4].order).toBeLessThan(result.positions[3].order);
        expect(result.crossings).toBe(0);
        expectNoOverlaps(graph, result.positions);
    });

    it("excludes back edges from layering", () => {
        const graph = makeGraph(4, [[0, 1], [1, 2], [2, 3], [3, 1]]);
        const result = layoutATNGraph(graph);

        expect(result.backEdges).toEqual([3]);
        expect(result.positions.map((position) => {
            return position.layer;
        })).toEqual([0, 1, 2, 3]);
        expect(result.crossings).toBe(0);
        expectNoOverlaps(graph, result.positions);
    });

    it("handles long forward edges with virtual intermediate vertices", () => {
        const graph = makeGraph(4, [[0, 1], [1, 2], [2, 3], [0, 3]]);
        const result = layoutATNGraph(graph);

        expect(result.backEdges).toEqual([]);
        expect(result.positions.map((position) => {
            return position.layer;
        })).toEqual([0, 1, 2, 3]);
        expect(result.positions.map((position) => {
            return position.order;
        })).toEqual([0, 0, 0, 0]);
        expect(result.edgeRoutes.map((route) => {
            return route.linkIndex;
        })).toEqual([3]);
        expect(result.edgeRoutes[0].style).toBe("vertical");
        expect(result.edgeRoutes[0].points).toHaveLength(4);
        expect(result.edgeRoutes[0].label.y).toBeLessThan(-result.height / 2);
        expectNoOverlaps(graph, result.positions);
    });

    it("uses a single-corner elbow route when the horizontal and vertical path is clear", () => {
        const graph = makeGraph(2, [[0, 1]]);
        const positions = [
            { x: 0, y: 0, layer: 0, order: 0 },
            { x: 300, y: 160, layer: 1, order: 0 },
        ];
        const routes = computeATNEdgeRoutes(graph, positions, [], []);
        const route = routes.find((entry) => {
            return entry.linkIndex === 0;
        });

        expect(route?.style).toBe("elbow");
        expect(route?.points).toHaveLength(3);
        expect(route?.points[2].x).toBe(positions[1].x);
        expect(route?.label.x).toBe(150);
        expect(route?.label.y).toBe(positions[0].y);
    });

    it("reduces a blocked detour to a three-segment channel route", () => {
        const graph = makeGraph(8, [
            [0, 1], [0, 2],
            [2, 3], [3, 4], [4, 5],
            [5, 6], [5, 7],
            [2, 6],
        ]);
        const positions = [
            { x: 0, y: 0, layer: 0, order: 0 },
            { x: 200, y: 0, layer: 1, order: 0 },
            { x: 200, y: 160, layer: 1, order: 1 },
            { x: 400, y: 0, layer: 2, order: 0 },
            { x: 600, y: 0, layer: 3, order: 0 },
            { x: 800, y: 0, layer: 4, order: 0 },
            { x: 1000, y: 0, layer: 5, order: 0 },
            { x: 1000, y: 160, layer: 5, order: 1 },
        ];
        const routes = computeATNEdgeRoutes(graph, positions, [], []);
        const route = routes.find((entry) => {
            return entry.linkIndex === 7;
        });

        expect(route?.style).toBe("channel");
        expect(route?.channelAnchor).toBe("target");
        expect(route?.points).toHaveLength(4);
        expect(route?.points[1].x).toBe(route?.points[2].x);
    });

    it("routes skip edges on the side of their own branch row", () => {
        const graph = makeGraph(10, [
            [0, 1], [0, 2],
            [1, 3], [3, 5], [5, 7],
            [2, 4], [4, 6], [6, 8],
            [1, 7], [2, 8],
            [7, 9], [8, 9],
        ]);
        const result = layoutATNGraph(graph);

        expect(result.positions[1].y).toBeLessThan(0);
        expect(result.positions[2].y).toBeGreaterThan(0);
        const topRoute = result.edgeRoutes.find((route) => {
            return route.linkIndex === 8;
        });
        const bottomRoute = result.edgeRoutes.find((route) => {
            return route.linkIndex === 9;
        });
        expect(topRoute?.label.y).toBeLessThan(-result.height / 2);
        expect(bottomRoute?.label.y).toBeGreaterThan(result.height / 2);
        expectNoOverlaps(graph, result.positions);
    });

    it("routes slanted forward edges with two or three segments", () => {
        const graph = makeGraph(3, [[0, 1], [0, 2]]);
        const result = layoutATNGraph(graph);

        const route = result.edgeRoutes.find((entry) => {
            return entry.linkIndex === 1;
        });
        expect(route?.style).toBe("elbowVertical");
        expect(route?.points).toHaveLength(3);
        expect(route?.points[1].x).toBe(result.positions[0].x);
    });

    it("recomputes edge routes when node positions change", () => {
        const graph = makeGraph(3, [[0, 1], [0, 2]]);
        const layout = layoutATNGraph(graph);
        const movedPositions = layout.positions.map((position) => {
            return { ...position };
        });
        movedPositions[2].y = movedPositions[0].y;
        const alignedRoutes = computeATNEdgeRoutes(graph, movedPositions, [], []);

        expect(alignedRoutes.some((route) => {
            return route.linkIndex === 1;
        })).toBe(false);

        movedPositions[2].y += 160;
        const slantedRoutes = computeATNEdgeRoutes(graph, movedPositions, [], []);
        const route = slantedRoutes.find((entry) => {
            return entry.linkIndex === 1;
        });
        expect(route?.style).toBe("elbowVertical");
        expect(route?.label.x).toBe(0);
        expect(route?.label.y).toBe(movedPositions[2].y);

        movedPositions[2].x = movedPositions[0].x;
        const verticalRoutes = computeATNEdgeRoutes(graph, movedPositions, [], []);
        const verticalRoute = verticalRoutes.find((entry) => {
            return entry.linkIndex === 1;
        });
        expect(verticalRoute?.style).toBe("elbowVertical");
        expect(verticalRoute?.label.x).toBe(movedPositions[0].x);
        expect(verticalRoute?.label.y).toBe((movedPositions[0].y + movedPositions[2].y) / 2);
    });

    it("aligns loop exits and their end node with the last layer", () => {
        const graph = makeGraph(8, [
            [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 6], [6, 7], [5, 1],
        ]);
        const result = layoutATNGraph(graph);
        const maxLayer = Math.max(...result.positions.map((position) => {
            return position.layer;
        }));

        expect(result.backEdges).toEqual([7]);
        expect(result.positions[5].layer).toBe(maxLayer);
        expect(result.positions[7].layer).toBe(maxLayer);
    });

    it("keeps rows compact when many long edges collide with intermediate nodes", () => {
        const graph = makeGraph(7, [
            [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6],
            [0, 6], [1, 6], [2, 6], [3, 6], [0, 5], [1, 5],
        ]);
        const result = layoutATNGraph(graph);

        expect(result.positions.map((position) => {
            return position.order;
        })).toEqual([0, 0, 0, 0, 0, 0, 0]);
        expect(result.height).toBe(60);
        expect(result.edgeRoutes.length).toBeGreaterThan(0);
        expectNoOverlaps(graph, result.positions);
    });

    it("moves an intermediate node out of the row when a skip edge would cross it", () => {
        const graph = makeGraph(4, [[0, 1], [0, 2], [1, 2], [2, 3]]);
        const result = layoutATNGraph(graph);

        expect(result.positions[0].order).toBe(0);
        expect(result.positions[1].order).toBe(-1);
        expect(result.positions[2].order).toBe(0);
        expect(result.positions[3].order).toBe(0);
        expect(result.edgeRoutes.some((route) => {
            return route.linkIndex === 1;
        })).toBe(false);
        expectNoOverlaps(graph, result.positions);
    });

    it("places initial node positions and route waypoints on grid points", () => {
        const graph = makeGraph(5, [[0, 1], [0, 2], [1, 4], [2, 3]]);
        const nodeSizes = [
            { width: 90, height: 50 },
            { width: 70, height: 50 },
            { width: 130, height: 50 },
            { width: 80, height: 50 },
            { width: 110, height: 50 },
        ];
        const result = layoutATNGraph(graph, { nodeSizes });

        for (const position of result.positions) {
            expect(Number.isInteger(position.x / atnGridSize)).toBe(true);
            expect(Number.isInteger(position.y / atnGridSize)).toBe(true);
        }

        for (const route of result.edgeRoutes) {
            for (let i = 0; i < route.points.length - 1; ++i) {
                expect(Number.isInteger(route.points[i].x / atnGridSize)).toBe(true);
                expect(Number.isInteger(route.points[i].y / atnGridSize)).toBe(true);
            }
        }
    });

    it("keeps variable node sizes separated and produces deterministic results", () => {
        const graph = makeGraph(5, [[0, 1], [0, 2], [1, 4], [2, 3]]);
        const nodeSizes = [
            { width: 100, height: 60 },
            { width: 80, height: 60 },
            { width: 140, height: 60 },
            { width: 80, height: 60 },
            { width: 160, height: 60 },
        ];

        const first = layoutATNGraph(graph, { nodeSizes });
        const second = layoutATNGraph(graph, { nodeSizes });

        expect(first).toEqual(second);
        expect(first.width).toBeGreaterThan(0);
        expect(first.height).toBeGreaterThan(0);
        expectNoOverlaps(graph, first.positions, nodeSizes);

        for (let i = 0; i < first.positions.length; ++i) {
            const left = first.positions[i].x - nodeSizes[i].width / 2;
            const right = first.positions[i].x + nodeSizes[i].width / 2;
            expect(left).toBeGreaterThanOrEqual(-first.width / 2 - atnGridSize / 2);
            expect(right).toBeLessThanOrEqual(first.width / 2 + atnGridSize / 2);
        }
    });
});
