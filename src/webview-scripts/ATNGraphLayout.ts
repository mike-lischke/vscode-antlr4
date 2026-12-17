/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IATNGraphData, IATNLink } from "./types.js";
import { ATNStateType } from "./types.js";

export interface IATNNodeSize {
    width: number;
    height: number;
}

export interface IATNLayoutOptions {
    /** Optional per-node sizes. Missing entries use the renderer defaults. */
    nodeSizes?: IATNNodeSize[];

    /** Minimum horizontal distance between two adjacent layers. */
    horizontalGap?: number;

    /** Minimum vertical distance between two adjacent rows. */
    verticalGap?: number;
}

export interface IATNLayoutPosition {
    x: number;
    y: number;
    layer: number;
    order: number;
}

export type IATNEdgeRouteStyle = "vertical" | "elbow" | "elbowVertical" | "channel" | "detour";

export interface IATNEdgeRoute {
    linkIndex: number;
    style: IATNEdgeRouteStyle;
    points: Array<{ x: number; y: number; }>;
    label: { x: number; y: number; };
    channelAnchor?: "source" | "target";
    channelOffsetX?: number;
}

export interface IATNLayoutResult {
    positions: IATNLayoutPosition[];
    width: number;
    height: number;

    /** Link indexes of edges that close a cycle and are excluded from the layering. */
    backEdges: number[];

    /** Orthogonal detour routes for long forward edges that would otherwise cross intermediate nodes. */
    edgeRoutes: IATNEdgeRoute[];

    /** Number of crossings between adjacent layers after ordering. */
    crossings: number;
}

interface ILayoutEdge {
    index: number;
    source: number;
    target: number;
}

interface ILayoutVertex {
    id: number;
    layer: number;
}

interface IOrderingGraph {
    layerVertices: number[][];
    vertices: ILayoutVertex[];
    orderingEdges: Array<{ source: number; target: number; }>;
}

interface IGridMetrics {
    layerCenterX: Float64Array;
    rowHeight: number;
}

const defaultNodeWidth = 60;
const defaultNodeHeight = 60;
const defaultHorizontalGap = 140;
const defaultVerticalGap = 100;

export const atnGridSize = 20;

const snapToGrid = (value: number): number => {
    const snapped = Math.round(value / atnGridSize) * atnGridSize;

    return snapped === 0 ? 0 : snapped;
};

/**
 * Computes a deterministic layered grid layout for an ATN graph.
 *
 * Back edges are removed from the layering, long edges get virtual intermediate vertices for crossing
 * minimization and all resulting node positions are aligned to a fixed row/column grid.
 *
 * @param graph The ATN graph to lay out.
 * @param options Optional node sizes and grid gaps.
 *
 * @returns The computed node positions, graph bounds and layout metadata.
 */
export const layoutATNGraph = (graph: IATNGraphData, options: IATNLayoutOptions = {}): IATNLayoutResult => {
    const nodeCount = graph.nodes.length;
    if (nodeCount === 0) {
        return {
            positions: [],
            width: 0,
            height: 0,
            backEdges: [],
            edgeRoutes: [],
            crossings: 0,
        };
    }

    const edges = collectEdges(graph.links, nodeCount);
    const backEdgeIndices = findBackEdges(edges, nodeCount);
    const forwardEdges = edges.filter((edge) => {
        return !backEdgeIndices.has(edge.index);
    });

    const { ranks, maxLayer } = computeRanks(forwardEdges, nodeCount);
    const { layerVertices, vertices, orderingEdges } = buildOrderingGraph(nodeCount, maxLayer, forwardEdges, ranks);
    const best = minimizeCrossings(layerVertices, orderingEdges, vertices);
    const nodeOrders = extractNodeOrders(best.layers, nodeCount);
    const nodeSizes = normalizeNodeSizes(graph.nodes.length, options.nodeSizes);
    adjustOrdersForLongEdges(ranks, nodeOrders, forwardEdges, nodeSizes, options);

    const { positions, width, height } = createGridPositions(ranks, nodeOrders, nodeSizes, options);
    const edgeRoutes = computeATNEdgeRoutes(graph, positions, nodeSizes, backEdgeIndices, options);

    return {
        positions,
        width,
        height,
        backEdges: [...backEdgeIndices].sort((a, b) => {
            return a - b;
        }),
        edgeRoutes,
        crossings: best.crossings,
    };
};

const collectEdges = (links: IATNLink[], nodeCount: number): ILayoutEdge[] => {
    const result: ILayoutEdge[] = [];
    for (let i = 0; i < links.length; ++i) {
        const link = links[i];
        if (link.source >= 0 && link.source < nodeCount && link.target >= 0 && link.target < nodeCount) {
            result.push({
                index: i,
                source: link.source,
                target: link.target,
            });
        }
    }

    return result;
};

const findBackEdges = (edges: ILayoutEdge[], nodeCount: number): Set<number> => {
    const outgoing = createEmptyAdjacency(edges, nodeCount);
    const backEdges = new Set<number>();
    const state = new Uint8Array(nodeCount); // 0 = unvisited, 1 = visiting, 2 = done.

    const startNodes: number[] = [];
    for (let i = 0; i < nodeCount; ++i) {
        startNodes.push(i);
    }

    for (const startNode of startNodes) {
        if (state[startNode] !== 0) {
            continue;
        }

        state[startNode] = 1;
        const stack: Array<{ node: number; nextEdge: number; }> = [{ node: startNode, nextEdge: 0 }];
        while (stack.length > 0) {
            const frame = stack[stack.length - 1];
            const nodeEdges = outgoing[frame.node];
            if (frame.nextEdge >= nodeEdges.length) {
                state[frame.node] = 2;
                stack.pop();
                continue;
            }

            const edge = nodeEdges[frame.nextEdge++];
            const targetState = state[edge.target];
            if (edge.source === edge.target || targetState === 1) {
                backEdges.add(edge.index);
            } else if (targetState === 0) {
                state[edge.target] = 1;
                stack.push({ node: edge.target, nextEdge: 0 });
            }
        }
    }

    return backEdges;
};

const computeRanks = (forwardEdges: ILayoutEdge[], nodeCount: number):
    { ranks: Int32Array; maxLayer: number; } => {
    const outgoing = createEmptyAdjacency(forwardEdges, nodeCount);
    const incomingCount = new Int32Array(nodeCount);
    for (const edge of forwardEdges) {
        incomingCount[edge.target]++;
    }

    const topologicalOrder: number[] = [];
    for (let i = 0; i < nodeCount; ++i) {
        if (incomingCount[i] === 0) {
            topologicalOrder.push(i);
        }
    }

    let head = 0;
    while (head < topologicalOrder.length) {
        const node = topologicalOrder[head++];
        for (const edge of outgoing[node]) {
            incomingCount[edge.target]--;
            if (incomingCount[edge.target] === 0) {
                topologicalOrder.push(edge.target);
            }
        }
    }

    const heights = new Int32Array(nodeCount);
    for (let i = topologicalOrder.length - 1; i >= 0; --i) {
        const node = topologicalOrder[i];
        for (const edge of outgoing[node]) {
            heights[node] = Math.max(heights[node], heights[edge.target] + 1);
        }
    }

    let maxLayer = 0;
    for (let i = 0; i < nodeCount; ++i) {
        if (heights[i] > maxLayer) {
            maxLayer = heights[i];
        }
    }

    const ranks = new Int32Array(nodeCount);
    for (let i = 0; i < nodeCount; ++i) {
        ranks[i] = maxLayer - heights[i];
    }

    return { ranks, maxLayer };
};

const createEmptyAdjacency = (edges: ILayoutEdge[], nodeCount: number): ILayoutEdge[][] => {
    const result: ILayoutEdge[][] = Array.from({ length: nodeCount }, () => {
        return [];
    });

    for (const edge of edges) {
        result[edge.source].push(edge);
    }

    return result;
};

const buildOrderingGraph = (nodeCount: number, maxLayer: number, forwardEdges: ILayoutEdge[],
    ranks: Int32Array): IOrderingGraph => {
    const vertices: ILayoutVertex[] = [];
    const layerVertices: number[][] = Array.from({ length: maxLayer + 1 }, () => {
        return [];
    });
    const orderingEdges: Array<{ source: number; target: number; }> = [];

    for (let i = 0; i < nodeCount; ++i) {
        vertices.push({ id: i, layer: ranks[i] });
    }

    let nextVertexId = nodeCount;
    for (const edge of forwardEdges) {
        const sourceLayer = ranks[edge.source];
        const targetLayer = ranks[edge.target];
        let previous = edge.source;
        for (let layer = sourceLayer + 1; layer < targetLayer; ++layer) {
            const vertex: ILayoutVertex = { id: nextVertexId++, layer };
            vertices.push(vertex);
            orderingEdges.push({ source: previous, target: vertex.id });
            previous = vertex.id;
        }

        orderingEdges.push({ source: previous, target: edge.target });
    }

    for (const vertex of vertices) {
        layerVertices[vertex.layer].push(vertex.id);
    }

    return { layerVertices, vertices, orderingEdges };
};

const minimizeCrossings = (initialLayers: number[][], orderingEdges: Array<{ source: number; target: number; }>,
    vertices: ILayoutVertex[]): { layers: number[][]; crossings: number; } => {
    const layers = initialLayers.map((layer) => {
        return [...layer];
    });
    const position = new Int32Array(vertices.length);
    const updatePositions = (): void => {
        for (const layer of layers) {
            for (let i = 0; i < layer.length; ++i) {
                position[layer[i]] = i;
            }
        }
    };

    const upNeighbors: number[][] = Array.from({ length: vertices.length }, () => {
        return [];
    });
    const downNeighbors: number[][] = Array.from({ length: vertices.length }, () => {
        return [];
    });
    for (const edge of orderingEdges) {
        downNeighbors[edge.source].push(edge.target);
        upNeighbors[edge.target].push(edge.source);
    }

    updatePositions();
    let bestLayers = layers.map((layer) => {
        return [...layer];
    });
    let bestCrossings = countCrossings(layers, orderingEdges, position);

    const sweep = (direction: 1 | -1): void => {
        const start = direction === 1 ? 1 : layers.length - 2;
        const end = direction === 1 ? layers.length : -1;
        const step = direction === 1 ? 1 : -1;
        for (let layerIndex = start; layerIndex !== end; layerIndex += step) {
            const layer = layers[layerIndex];
            const sorted = [...layer].sort((a, b) => {
                const centerA = barycenter(a, direction === 1 ? upNeighbors[a] : downNeighbors[a], position);
                const centerB = barycenter(b, direction === 1 ? upNeighbors[b] : downNeighbors[b], position);
                if (centerA !== centerB) {
                    return centerA - centerB;
                }

                return position[a] - position[b];
            });

            layers[layerIndex] = sorted;
            for (let i = 0; i < sorted.length; ++i) {
                position[sorted[i]] = i;
            }
        }

        const crossings = countCrossings(layers, orderingEdges, position);
        if (crossings < bestCrossings) {
            bestCrossings = crossings;
            bestLayers = layers.map((layer) => {
                return [...layer];
            });
        }
    };

    for (let iteration = 0; iteration < 4; ++iteration) {
        sweep(1);
        sweep(-1);
    }

    return { layers: bestLayers, crossings: bestCrossings };
};

const barycenter = (vertex: number, neighbors: number[], position: Int32Array): number => {
    if (neighbors.length === 0) {
        return position[vertex];
    }

    let sum = 0;
    for (const neighbor of neighbors) {
        sum += position[neighbor];
    }

    return sum / neighbors.length;
};

const countCrossings = (layers: number[][], orderingEdges: Array<{ source: number; target: number; }>,
    position: Int32Array): number => {
    const layerOf = new Int32Array(layers.length);
    for (let layerIndex = 0; layerIndex < layers.length; ++layerIndex) {
        for (const vertex of layers[layerIndex]) {
            layerOf[vertex] = layerIndex;
        }
    }

    const pairsByLayer = new Map<number, Array<{ source: number; target: number; }>>();
    for (const edge of orderingEdges) {
        const sourceLayer = layerOf[edge.source];
        const list = pairsByLayer.get(sourceLayer) ?? [];
        list.push(edge);
        pairsByLayer.set(sourceLayer, list);
    }

    let crossings = 0;
    for (const edges of pairsByLayer.values()) {
        for (let i = 0; i < edges.length; ++i) {
            for (let j = i + 1; j < edges.length; ++j) {
                const first = edges[i];
                const second = edges[j];
                const firstSource = position[first.source];
                const firstTarget = position[first.target];
                const secondSource = position[second.source];
                const secondTarget = position[second.target];
                if ((firstSource < secondSource && firstTarget > secondTarget)
                    || (firstSource > secondSource && firstTarget < secondTarget)) {
                    crossings++;
                }
            }
        }
    }

    return crossings;
};

const extractNodeOrders = (layers: number[][], nodeCount: number): Int32Array => {
    const orders = new Int32Array(nodeCount);
    for (const layer of layers) {
        let order = 0;
        for (const vertex of layer) {
            if (vertex < nodeCount) {
                orders[vertex] = order++;
            }
        }
    }

    return orders;
};

const normalizeNodeSizes = (nodeCount: number, sizes?: IATNNodeSize[]): IATNNodeSize[] => {
    const result: IATNNodeSize[] = [];
    for (let i = 0; i < nodeCount; ++i) {
        const size = sizes?.[i];
        if (size) {
            result.push(size);
        } else {
            result.push({ width: defaultNodeWidth, height: defaultNodeHeight });
        }
    }

    return result;
};

const computeGridMetrics = (ranks: Int32Array, sizes: IATNNodeSize[],
    options: IATNLayoutOptions): IGridMetrics => {
    const horizontalGap = options.horizontalGap ?? defaultHorizontalGap;
    const verticalGap = options.verticalGap ?? defaultVerticalGap;

    let maxLayer = 0;
    for (const rank of ranks) {
        maxLayer = Math.max(maxLayer, rank);
    }

    const layerMaxWidth = new Float64Array(maxLayer + 1);
    for (let i = 0; i < ranks.length; ++i) {
        layerMaxWidth[ranks[i]] = Math.max(layerMaxWidth[ranks[i]], sizes[i].width);
    }

    const layerCenterX = new Float64Array(maxLayer + 1);
    let xCursor = 0;
    for (let layer = 0; layer <= maxLayer; ++layer) {
        const width = Math.max(layerMaxWidth[layer], defaultNodeWidth);
        layerCenterX[layer] = xCursor + width / 2;
        xCursor += width + horizontalGap;
    }

    let maxHeight = defaultNodeHeight;
    for (const size of sizes) {
        maxHeight = Math.max(maxHeight, size.height);
    }

    return {
        layerCenterX,
        rowHeight: maxHeight + verticalGap,
    };
};

const createGridPositions = (ranks: Int32Array, orders: Int32Array, sizes: IATNNodeSize[],
    options: IATNLayoutOptions): { positions: IATNLayoutPosition[]; width: number; height: number; } => {
    const metrics = computeGridMetrics(ranks, sizes, options);
    const positions: IATNLayoutPosition[] = [];
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < ranks.length; ++i) {
        const x = metrics.layerCenterX[ranks[i]];
        const y = orders[i] * metrics.rowHeight;
        positions.push({ x, y, layer: ranks[i], order: orders[i] });
        minX = Math.min(minX, x - sizes[i].width / 2);
        maxX = Math.max(maxX, x + sizes[i].width / 2);
        minY = Math.min(minY, y - sizes[i].height / 2);
        maxY = Math.max(maxY, y + sizes[i].height / 2);
    }

    const shiftX = -(minX + maxX) / 2;
    const shiftY = -(minY + maxY) / 2;
    minX = Number.POSITIVE_INFINITY;
    maxX = Number.NEGATIVE_INFINITY;
    minY = Number.POSITIVE_INFINITY;
    maxY = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < positions.length; ++i) {
        const position = positions[i];
        position.x = snapToGrid(position.x + shiftX);
        position.y = snapToGrid(position.y + shiftY);
        minX = Math.min(minX, position.x - sizes[i].width / 2);
        maxX = Math.max(maxX, position.x + sizes[i].width / 2);
        minY = Math.min(minY, position.y - sizes[i].height / 2);
        maxY = Math.max(maxY, position.y + sizes[i].height / 2);
    }

    const recenterX = snapToGrid((minX + maxX) / 2);
    const recenterY = snapToGrid((minY + maxY) / 2);
    if (recenterX !== 0 || recenterY !== 0) {
        for (const position of positions) {
            position.x -= recenterX;
            position.y -= recenterY;
        }

        minX -= recenterX;
        maxX -= recenterX;
        minY -= recenterY;
        maxY -= recenterY;
    }

    return {
        positions,
        width: maxX - minX,
        height: maxY - minY,
    };
};

const adjustOrdersForLongEdges = (ranks: Int32Array, orders: Int32Array, forwardEdges: ILayoutEdge[],
    sizes: IATNNodeSize[], options: IATNLayoutOptions): void => {
    const metrics = computeGridMetrics(ranks, sizes, options);
    const movedIntermediate = new Set<number>();
    const adjustedTargets = new Set<number>();

    for (const edge of forwardEdges) {
        const sourceLayer = ranks[edge.source];
        const targetLayer = ranks[edge.target];
        if (targetLayer - sourceLayer !== 2) {
            continue;
        }

        const sourceX = metrics.layerCenterX[sourceLayer];
        const sourceY = orders[edge.source] * metrics.rowHeight;
        const targetX = metrics.layerCenterX[targetLayer];
        const targetY = orders[edge.target] * metrics.rowHeight;

        for (let i = 0; i < ranks.length; ++i) {
            if (ranks[i] !== sourceLayer + 1 || movedIntermediate.has(i)) {
                continue;
            }

            const centerX = metrics.layerCenterX[sourceLayer + 1];
            const centerY = orders[i] * metrics.rowHeight;
            const halfWidth = sizes[i].width / 2 + 12;
            const halfHeight = sizes[i].height / 2 + 12;
            if (lineIntersectsRect(sourceX, sourceY, targetX, targetY, centerX - halfWidth, centerY - halfHeight,
                centerX + halfWidth, centerY + halfHeight)) {
                const newOrder = adjacentFreeOrder(i, ranks, orders);
                if (newOrder !== undefined) {
                    orders[i] = newOrder;
                    movedIntermediate.add(i);
                } else if (!adjustedTargets.has(edge.target)) {
                    orders[edge.target] = nextFreeOrder(edge.target, ranks, orders);
                    adjustedTargets.add(edge.target);

                    break;
                }
            }
        }
    }
};

export const computeATNEdgeRoutes = (graph: IATNGraphData, positions: IATNLayoutPosition[],
    nodeSizes: IATNNodeSize[], backEdgeIndices: Iterable<number>,
    options: IATNLayoutOptions = {}): IATNEdgeRoute[] => {
    const nodeCount = graph.nodes.length;
    if (nodeCount === 0 || positions.length !== nodeCount) {
        return [];
    }

    const ranks = new Int32Array(nodeCount);
    for (let i = 0; i < nodeCount; ++i) {
        ranks[i] = positions[i].layer;
    }

    const backEdges = new Set<number>(backEdgeIndices);
    const edges = collectEdges(graph.links, nodeCount);
    const forwardEdges = edges.filter((edge) => {
        return !backEdges.has(edge.index);
    });

    return createEdgeRoutes(graph, positions, ranks, normalizeNodeSizes(nodeCount, nodeSizes), forwardEdges, options);
};

const createEdgeRoutes = (graph: IATNGraphData, positions: IATNLayoutPosition[], ranks: Int32Array,
    sizes: IATNNodeSize[], forwardEdges: ILayoutEdge[], options: IATNLayoutOptions): IATNEdgeRoute[] => {
    const horizontalGap = options.horizontalGap ?? defaultHorizontalGap;
    const verticalGap = options.verticalGap ?? defaultVerticalGap;
    let maxHeight = defaultNodeHeight;
    for (const size of sizes) {
        maxHeight = Math.max(maxHeight, size.height);
    }
    const rowHeight = maxHeight + verticalGap;

    const layerLeft = new Map<number, number>();
    const layerRight = new Map<number, number>();
    for (let i = 0; i < positions.length; ++i) {
        const layer = ranks[i];
        const left = positions[i].x - sizes[i].width / 2;
        const right = positions[i].x + sizes[i].width / 2;
        layerLeft.set(layer, Math.min(layerLeft.get(layer) ?? left, left));
        layerRight.set(layer, Math.max(layerRight.get(layer) ?? right, right));
    }

    const routes: IATNEdgeRoute[] = [];
    let detourIndex = 0;
    for (const edge of forwardEdges) {
        const sourceLayer = ranks[edge.source];
        const targetLayer = ranks[edge.target];
        const sourcePosition = positions[edge.source];
        const targetPosition = positions[edge.target];
        const sameRow = Math.abs(sourcePosition.y - targetPosition.y) < 0.5;

        if (sameRow) {
            if (targetLayer - sourceLayer <= 1 || !edgeCollides(positions, ranks, edge, sizes)) {
                continue;
            }

            const laneSide = sourcePosition.y <= 0 ? -1 : 1;
            const laneSlotOffset = ((detourIndex % 3) - 1) * atnGridSize;
            const laneY = snapToGrid(sourcePosition.y + laneSide * (rowHeight / 2 + laneSlotOffset));
            const isRuleNode = graph.nodes[edge.target].type === ATNStateType.INVALID_TYPE;
            const targetAnchorY = isRuleNode
                ? targetPosition.y + (laneY < targetPosition.y ? -1 : 1) * sizes[edge.target].height / 2
                : targetPosition.y;

            routes.push({
                linkIndex: edge.index,
                style: "vertical",
                points: [
                    { x: sourcePosition.x, y: sourcePosition.y },
                    { x: sourcePosition.x, y: laneY },
                    { x: targetPosition.x, y: laneY },
                    { x: targetPosition.x, y: targetAnchorY },
                ],
                label: {
                    x: (sourcePosition.x + targetPosition.x) / 2,
                    y: laneY,
                },
            });

            ++detourIndex;

            continue;
        }

        const rowCenterY = Math.max(sourcePosition.y, targetPosition.y);
        const laneSlotOffset = ((detourIndex % 3) - 1) * atnGridSize;
        const laneY = snapToGrid(rowCenterY + rowHeight / 2 + laneSlotOffset);
        const isRuleTarget = graph.nodes[edge.target].type === ATNStateType.INVALID_TYPE;
        const targetAnchorX = isRuleTarget
            ? targetPosition.x - sizes[edge.target].width / 2
            : targetPosition.x;
        const elbowTargetAnchorY = isRuleTarget
            ? targetPosition.y + (sourcePosition.y < targetPosition.y ? -1 : 1) * sizes[edge.target].height / 2
            : targetPosition.y;
        const elbowPoints = [
            { x: sourcePosition.x, y: sourcePosition.y },
            { x: targetPosition.x, y: sourcePosition.y },
            { x: targetPosition.x, y: elbowTargetAnchorY },
        ];
        const elbowHorizontalLength = Math.abs(targetPosition.x - sourcePosition.x);
        const elbowVerticalLength = Math.abs(elbowTargetAnchorY - sourcePosition.y);
        const elbowCandidate = {
            style: "elbow" as const,
            points: elbowPoints,
            label: elbowHorizontalLength >= elbowVerticalLength
                ? {
                    x: (sourcePosition.x + targetPosition.x) / 2,
                    y: sourcePosition.y,
                }
                : {
                    x: targetPosition.x,
                    y: (sourcePosition.y + elbowTargetAnchorY) / 2,
                },
        };

        const elbowVerticalPoints = [
            { x: sourcePosition.x, y: sourcePosition.y },
            { x: sourcePosition.x, y: targetPosition.y },
            { x: targetAnchorX, y: targetPosition.y },
        ];
        const elbowVerticalHorizontalLength = Math.abs(targetAnchorX - sourcePosition.x);
        const elbowVerticalVerticalLength = Math.abs(targetPosition.y - sourcePosition.y);
        const elbowVerticalCandidate = {
            style: "elbowVertical" as const,
            points: elbowVerticalPoints,
            label: elbowVerticalVerticalLength >= elbowVerticalHorizontalLength
                ? {
                    x: sourcePosition.x,
                    y: (sourcePosition.y + targetPosition.y) / 2,
                }
                : {
                    x: (sourcePosition.x + targetAnchorX) / 2,
                    y: targetPosition.y,
                },
        };

        const hasHorizontalSibling = forwardEdges.some((other) => {
            if (other.index === edge.index || other.source !== edge.source) {
                return false;
            }

            const otherTarget = positions[other.target];

            return Math.abs(sourcePosition.y - otherTarget.y) < 0.5 && otherTarget.x > sourcePosition.x;
        });
        const elbowCandidates = hasHorizontalSibling
            ? [elbowVerticalCandidate, elbowCandidate]
            : [elbowCandidate, elbowVerticalCandidate];
        let elbowRouteCreated = false;
        for (const candidate of elbowCandidates) {
            if (!polylineCollides(positions, sizes, edge, candidate.points)) {
                routes.push({
                    linkIndex: edge.index,
                    style: candidate.style,
                    points: candidate.points,
                    label: candidate.label,
                });
                elbowRouteCreated = true;

                break;
            }
        }

        if (elbowRouteCreated) {
            continue;
        }

        const targetAnchorY = isRuleTarget
            ? targetPosition.y + (laneY < targetPosition.y ? -1 : 1) * sizes[edge.target].height / 2
            : targetPosition.y;
        const outerVerticalPoints = [
            { x: sourcePosition.x, y: sourcePosition.y },
            { x: sourcePosition.x, y: laneY },
            { x: targetPosition.x, y: laneY },
            { x: targetPosition.x, y: targetAnchorY },
        ];
        if (!polylineCollides(positions, sizes, edge, outerVerticalPoints)) {
            routes.push({
                linkIndex: edge.index,
                style: "vertical",
                points: outerVerticalPoints,
                label: {
                    x: (sourcePosition.x + targetPosition.x) / 2,
                    y: laneY,
                },
            });

            ++detourIndex;

            continue;
        }

        const xOut = snapToGrid((layerRight.get(sourceLayer) ?? sourcePosition.x + sizes[edge.source].width / 2)
            + horizontalGap / 2);
        const xIn = snapToGrid((layerLeft.get(targetLayer) ?? targetPosition.x - sizes[edge.target].width / 2)
            - horizontalGap / 2);

        const channelTargetPoints = [
            { x: sourcePosition.x, y: sourcePosition.y },
            { x: xIn, y: sourcePosition.y },
            { x: xIn, y: targetPosition.y },
            { x: targetAnchorX, y: targetPosition.y },
        ];
        if (!polylineCollides(positions, sizes, edge, channelTargetPoints)) {
            routes.push({
                linkIndex: edge.index,
                style: "channel",
                channelAnchor: "target",
                channelOffsetX: xIn - targetPosition.x,
                points: channelTargetPoints,
                label: {
                    x: (sourcePosition.x + xIn) / 2,
                    y: sourcePosition.y,
                },
            });

            continue;
        }

        const channelSourcePoints = [
            { x: sourcePosition.x, y: sourcePosition.y },
            { x: xOut, y: sourcePosition.y },
            { x: xOut, y: targetPosition.y },
            { x: targetAnchorX, y: targetPosition.y },
        ];
        if (!polylineCollides(positions, sizes, edge, channelSourcePoints)) {
            routes.push({
                linkIndex: edge.index,
                style: "channel",
                channelAnchor: "source",
                channelOffsetX: xOut - sourcePosition.x,
                points: channelSourcePoints,
                label: {
                    x: (xOut + targetPosition.x) / 2,
                    y: targetPosition.y,
                },
            });

            continue;
        }

        routes.push({
            linkIndex: edge.index,
            style: "detour",
            points: [
                { x: sourcePosition.x, y: sourcePosition.y },
                { x: xOut, y: sourcePosition.y },
                { x: xOut, y: laneY },
                { x: xIn, y: laneY },
                { x: xIn, y: targetPosition.y },
                { x: targetAnchorX, y: targetPosition.y },
            ],
            label: {
                x: (xOut + xIn) / 2,
                y: laneY,
            },
        });

        ++detourIndex;
    }

    return routes;
};

const polylineCollides = (positions: IATNLayoutPosition[], sizes: IATNNodeSize[], edge: ILayoutEdge,
    points: Array<{ x: number; y: number; }>): boolean => {
    for (let i = 0; i < positions.length; ++i) {
        if (i === edge.source || i === edge.target) {
            continue;
        }

        const node = positions[i];
        const halfWidth = sizes[i].width / 2 + 12;
        const halfHeight = sizes[i].height / 2 + 12;
        const left = node.x - halfWidth;
        const right = node.x + halfWidth;
        const top = node.y - halfHeight;
        const bottom = node.y + halfHeight;
        for (let j = 0; j < points.length - 1; ++j) {
            if (lineIntersectsRect(points[j].x, points[j].y, points[j + 1].x, points[j + 1].y, left, top, right,
                bottom)) {
                return true;
            }
        }
    }

    return false;
};

const edgeCollides = (positions: IATNLayoutPosition[], ranks: Int32Array, edge: ILayoutEdge,
    sizes: IATNNodeSize[]): boolean => {
    const sourceLayer = ranks[edge.source];
    const targetLayer = ranks[edge.target];
    const source = positions[edge.source];
    const target = positions[edge.target];
    for (let i = 0; i < ranks.length; ++i) {
        const layer = ranks[i];
        if (layer <= sourceLayer || layer >= targetLayer) {
            continue;
        }

        const node = positions[i];
        const halfWidth = sizes[i].width / 2 + 12;
        const halfHeight = sizes[i].height / 2 + 12;
        if (lineIntersectsRect(source.x, source.y, target.x, target.y, node.x - halfWidth, node.y - halfHeight,
            node.x + halfWidth, node.y + halfHeight)) {
            return true;
        }
    }

    return false;
};

const lineIntersectsRect = (x1: number, y1: number, x2: number, y2: number, left: number, top: number,
    right: number, bottom: number): boolean => {
    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;

    const clip = (p: number, q: number): boolean => {
        if (p === 0) {
            return q >= 0;
        }

        const r = q / p;
        if (p < 0) {
            if (r > t1) {
                return false;
            }

            if (r > t0) {
                t0 = r;
            }
        } else {
            if (r < t0) {
                return false;
            }

            if (r < t1) {
                t1 = r;
            }
        }

        return true;
    };

    return clip(-dx, x1 - left) && clip(dx, right - x1) && clip(-dy, y1 - top) && clip(dy, bottom - y1);
};

const nextFreeOrder = (node: number, ranks: Int32Array, orders: Int32Array): number => {
    const layer = ranks[node];
    const used = new Set<number>();
    for (let i = 0; i < ranks.length; ++i) {
        if (i !== node && ranks[i] === layer) {
            used.add(orders[i]);
        }
    }

    let order = orders[node] + 1;
    while (used.has(order)) {
        ++order;
    }

    return order;
};

const adjacentFreeOrder = (node: number, ranks: Int32Array, orders: Int32Array): number | undefined => {
    const layer = ranks[node];
    const used = new Set<number>();
    for (let i = 0; i < ranks.length; ++i) {
        if (i !== node && ranks[i] === layer) {
            used.add(orders[i]);
        }
    }

    const order = orders[node];
    if (!used.has(order - 1)) {
        return order - 1;
    }

    if (!used.has(order + 1)) {
        return order + 1;
    }

    return undefined;
};
