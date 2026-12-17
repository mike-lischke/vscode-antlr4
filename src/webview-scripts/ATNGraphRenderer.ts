/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    IATNGraphData, IATNNode, IATNGraphLayoutNode, IATNLink, IATNGraphRendererData, IVSCode,
    IATNGraphUpdateMessageData, IATNStateSaveMessage,
} from "./types.js";
import { ATNStateType } from "./types.js";
import type { IATNEdgeRoute, IATNLayoutPosition, IATNNodeSize } from "./ATNGraphLayout.js";
import { atnGridSize, computeATNEdgeRoutes, layoutATNGraph } from "./ATNGraphLayout.js";

const stateType = [
    {  // Pretend that this state type is a rule. It's normally the INVALID state type.
        short: "RULE",
        long: "Rule call\nThis is not a real ATN state but a placeholder to indicate a sub rule being 'called' by " +
            "the rule transition.",
    },
    { short: "BASIC", long: "Basic state" },
    { short: "START", long: "Rule start\nThe entry node of a rule." },
    { short: "BSTART", long: "Block start state\nThe start of a regular (...) block." },
    { short: "PBSTART", long: "Plus block start state\nStart of the actual block in a (A|b|...)+ loop." },
    { short: "SBSTART", long: "Star block start\nStart of the actual block in a (A|b|...)* loop." },
    { short: "TSTART", long: "Token start\nThe entry state of a rule." },
    { short: "STOP", long: "Rule stop\nThe exit state of a rule." },
    { short: "BEND", long: "Block end\nTerminal node of a simple (A|b|...) block." },
    { short: "SLBACK", long: "Star loop back\nThe loop back state from the inner block to the star loop entry state." },
    { short: "SLENTRY", long: "Star loop entry\nEntry + exit state for (A|B|...)* loops." },
    {
        short: "PLBACK",
        long: "Plus loop back\nThe loop back state from the inner block to the plus block start state.",
    },
    { short: "LEND", long: "Loop end\nMarks the end of a * or + loop." },
];

interface ILine {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

type ATNNodeSelection = d3.Selection<SVGElement, IATNGraphLayoutNode, SVGElement, IATNGraphData>;
type ATNLinkSelection = d3.Selection<SVGPathElement, IATNLink, SVGElement, IATNGraphData>;
type ATNTextSelection = d3.Selection<SVGTextElement, IATNNode, SVGGElement, IATNGraphData>;
type ATNLinkTextSelection = d3.Selection<SVGTextElement, IATNLink, SVGGElement, IATNGraphData>;

type ATNGraphDragEvent = d3.D3DragEvent<SVGElement, IATNGraphLayoutNode, IATNGraphLayoutNode>;
type ATNRouteDragEvent = d3.D3DragEvent<SVGPathElement, IATNEdgeRoute, IATNEdgeRoute>;
type ATNEdgeFilter = "all" | "epsilon" | "atom" | "rule";

export interface IATNPushDragState {
    anchorX: number;
    maxDeltaX: number;
    nodes: Array<{ node: IATNGraphLayoutNode; startX: number; }>;
}

/**
 * Captures all nodes to the right of the dragged node so a modifier drag can push them along.
 *
 * @param nodes All nodes in the graph.
 * @param anchor The node being dragged.
 *
 * @returns The initial state for a push-right drag.
 */
export const createPushDragState = (nodes: IATNGraphLayoutNode[], anchor: IATNGraphLayoutNode): IATNPushDragState => {
    const anchorX = anchor.x ?? 0;
    const pushedNodes = nodes.filter((node) => {
        return node !== anchor && (node.x ?? 0) > anchorX;
    }).map((node) => {
        return { node, startX: node.x ?? 0 };
    });

    return { anchorX, maxDeltaX: 0, nodes: pushedNodes };
};

/**
 * Pushes the captured nodes to the right up to the current drag position. The maximum displacement is
 * remembered, so moving the anchor back to the left does not pull the pushed nodes back.
 *
 * @param state The push drag state.
 * @param targetX The snapped horizontal position of the dragged node.
 *
 * @returns True if the pushed nodes moved.
 */
export const applyPushDrag = (state: IATNPushDragState, targetX: number): boolean => {
    const deltaX = targetX - state.anchorX;
    if (deltaX <= state.maxDeltaX) {
        return false;
    }

    state.maxDeltaX = deltaX;
    for (const { node, startX } of state.nodes) {
        node.x = startX + deltaX;
        node.fx = node.x;
        node.fy = node.y ?? 0;
    }

    return true;
};

export class ATNGraphRenderer {

    private static readonly gridSize = atnGridSize;

    private svg: d3.Selection<SVGElement, IATNGraphData, HTMLElement, unknown>;
    private topGroup?: d3.Selection<SVGGElement, IATNGraphData, HTMLElement, unknown>;

    private zoom: d3.ZoomBehavior<SVGElement, IATNGraphData>;
    private figures!: ATNNodeSelection;
    private lines?: ATNLinkSelection;
    private textSelection!: ATNTextSelection;
    private descriptions!: ATNTextSelection;
    private linkLabels!: ATNLinkTextSelection;
    private selectionOutlines?: d3.Selection<SVGElement, IATNGraphLayoutNode, SVGGElement, unknown>;
    private selectedNode?: IATNGraphLayoutNode;

    private filePath!: string;
    private ruleName!: string;
    private currentNodes?: IATNGraphLayoutNode[];
    private currentGraphData?: IATNGraphData;
    private layoutPositions?: IATNLayoutPosition[];
    private backEdges = new Set<number>();
    private edgeRoutes = new Map<number, IATNEdgeRoute>();
    private currentLinks: IATNLink[] = [];
    private routeHandles?: d3.Selection<SVGPathElement, IATNEdgeRoute, SVGGElement, unknown>;
    private defaultRouteLanes = new Map<number, number>();
    private routeLaneOverrides = new Map<number, number>();
    private routeDragOffsetY = 0;
    private graphWidth = 0;
    private graphHeight = 0;
    private maxLabelCount!: number;
    private activeFilter: ATNEdgeFilter = "all";
    private backgroundMouseDownPosition?: { x: number; y: number; };
    private pushDragState?: IATNPushDragState;

    public constructor(private vscode: IVSCode) {
        this.svg = d3.select<SVGElement, IATNGraphData>("svg.graphSvg")
            .attr("xmlns", "http://www.w3.org/2000/svg")
            .attr("version", "1.1")
            .attr("width", "100%")
            .attr("height", "100%");

        this.zoom = d3.zoom<SVGElement, IATNGraphData>()
            .scaleExtent([0.15, 3])
            .on("zoom", (e: d3.D3ZoomEvent<SVGElement, IATNGraphData>) => {
                this.topGroup?.attr("transform", e.transform.toString());
            });

        this.svg.on("mousedown", this.backgroundMouseDown);
        this.svg.on("click", this.backgroundClicked);
        this.initializeSidebar();

        // Register a listener for data changes.
        window.addEventListener("message", (event: MessageEvent<unknown>) => {
            const data = event.data as IATNGraphUpdateMessageData | undefined;
            if (data?.command === "updateATNTreeData") {
                const ruleName = data.graphData.ruleName;
                document.querySelector(".ruleLabel")!.textContent = ruleName ?? "<no rule selected>";

                const ruleIndex = data.ruleIndex;
                const badge = document.querySelector<HTMLDivElement>(".badge")!;
                if (ruleIndex !== undefined) {
                    badge.textContent = `#${ruleIndex}`;
                    badge.style.opacity = "1";
                } else {
                    badge.style.opacity = "0";
                }

                this.render(data.graphData);
            }
        });
    }

    /**
     * This getter is used to return the current transformation details for caching.
     *
     * @returns The current ZoomTransform, with the values x, y, and k (for translation and scaling).
     */
    public get currentTransformation(): object {
        return d3.zoomTransform(this.topGroup!.node()!);
    }

    public render(data: IATNGraphRendererData): void {
        // Save the transformations of the existing graph (if there's one).
        if (this.currentNodes) {
            const edgeLanes: Record<string, number> = {};
            for (const [linkIndex, laneY] of this.routeLaneOverrides) {
                edgeLanes[linkIndex.toString()] = laneY;
            }

            const args: IATNStateSaveMessage = {
                command: "saveATNState",
                nodes: this.currentNodes,
                filePath: this.filePath,
                rule: this.ruleName,
                transform: d3.zoomTransform(this.topGroup!.node()!),
                edgeLanes,
            };

            this.vscode.postMessage(args);
        }

        this.currentNodes = undefined;
        this.currentGraphData = undefined;
        this.currentLinks = [];
        this.layoutPositions = undefined;
        this.selectionOutlines = undefined;
        this.selectedNode = undefined;
        this.pushDragState = undefined;
        this.routeHandles = undefined;
        this.backEdges.clear();
        this.edgeRoutes.clear();
        this.defaultRouteLanes.clear();
        this.routeLaneOverrides.clear();
        this.graphWidth = 0;
        this.graphHeight = 0;

        if (!data.ruleName) {
            this.topGroup?.remove();
            this.svg.style("display", "none");
            this.updateSidebar();

            return;
        }

        if (!data.graphData) {
            const label = document.createElement("label");
            label.classList.add("noData");
            label.innerText = "No ATN data found (code generation must run at least once in internal or external mode)";

            this.topGroup?.remove();
            document.body.appendChild(label);
            this.svg.style("display", "none");
            this.updateSidebar();

            return;
        }

        // If we have data, remove any previous message we printed.
        let labels = document.body.getElementsByClassName("noData");
        while (labels.length > 0) {
            labels.item(0)?.remove();
        }

        labels = document.body.getElementsByClassName("noSelection");
        while (labels.length > 0) {
            labels.item(0)?.remove();
        }

        this.svg.style("display", "block");

        this.filePath = data.filePath;
        this.ruleName = data.ruleName;

        this.maxLabelCount = data.maxLabelCount;
        this.currentNodes = data.graphData.nodes;
        this.currentGraphData = data.graphData;
        const links = data.graphData.links;
        this.currentLinks = links;

        this.svg.select(".topGroup").remove();
        const topGroup = this.svg.append("g").classed("topGroup", true);
        this.topGroup = topGroup;

        // Drawing primitives.
        const linesHost = topGroup.append("g").classed("linesHost", true);

        this.lines = linesHost.selectAll<SVGPathElement, IATNLink>("path")
            .data(links)
            .enter().append("path")
            .attr("class", "transition")
            .attr("marker-end", (link) => {
                if (this.currentNodes![link.target].type === ATNStateType.INVALID_TYPE) {
                    return "url(#transitionEndRect)";
                }

                return "url(#transitionEndCircle)";
            });

        topGroup.append("g").classed("routeHandlesHost", true);
        const statesHost = topGroup.append("g").classed("statesHost", true);

        const stateElements = statesHost.selectAll().data(this.currentNodes);
        stateElements.enter().append<SVGElement>((node) => {
            let s;
            let element;

            let cssClass = "state " + stateType[node.type].short;
            const recursive = node.name === data.ruleName;
            if (recursive) {
                cssClass += " recursive";
            }

            if (node.type === ATNStateType.INVALID_TYPE) {
                element = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                s = d3.select<SVGElement, IATNGraphLayoutNode>(element)
                    .attr("width", 50) // Size and offset are updated below, depending on label size.
                    .attr("height", 50)
                    .attr("y", -25)
                    .attr("rx", 5)
                    .attr("ry", recursive ? 20 : 5)
                    .attr("class", cssClass)
                    .on("mousedown", this.nodeMouseDown)
                    .on("dblclick", this.doubleClicked)
                    .call(d3.drag<SVGElement, IATNGraphLayoutNode>()
                        .on("start", this.dragStarted)
                        .on("drag", this.dragged)
                        .on("end", this.dragEnded),
                    );
            } else {
                element = document.createElementNS("http://www.w3.org/2000/svg", "circle");
                s = d3.select<SVGElement, IATNGraphLayoutNode>(element)
                    .attr("r", 30)
                    .attr("class", cssClass)
                    .on("mousedown", this.nodeMouseDown)
                    .on("dblclick", this.doubleClicked)
                    .call(d3.drag<SVGElement, IATNGraphLayoutNode>()
                        .on("start", this.dragStarted)
                        .on("drag", this.dragged)
                        .on("end", this.dragEnded),
                    );
            }

            s.append("title").text(stateType[node.type].long);

            return element;
        });

        this.figures = statesHost.selectAll<SVGElement, IATNGraphLayoutNode>(".state").data(this.currentNodes);
        const selectionHost = topGroup.append("g").classed("selectionHost", true);

        const textHost = topGroup.append("g").classed("textHost", true);
        this.textSelection = textHost.selectAll("text")
            .data(this.currentNodes)
            .enter().append("text")
            .attr("x", 0)
            .attr("y", 0)
            .attr("class", "stateLabel")
            .text((d) => {
                return d.name;
            });

        // Go through all rect elements and resize/offset them according to their label sizes.
        const textNodes = this.textSelection.nodes();
        const rectNodes = this.figures.nodes();

        const border = 20;
        for (let i = 0; i < textNodes.length; ++i) {
            if (this.currentNodes[i].type === ATNStateType.INVALID_TYPE) {
                const element = textNodes[i];
                let width = Math.ceil(element.getComputedTextLength());
                if (width < 70) {
                    width = 70;
                }
                width += border;
                const rect = rectNodes[i];
                rect.setAttribute("width", `${width}px`);
                rect.setAttribute("x", `${-width / 2}px`);

                this.currentNodes[i].width = width;
            }
        }

        this.selectionOutlines = selectionHost.selectAll<SVGElement, IATNGraphLayoutNode>("*")
            .data(this.currentNodes)
            .enter().append<SVGElement>((node) => {
                if (node.type === ATNStateType.INVALID_TYPE) {
                    const width = (node.width ?? 70) + 12;
                    const element = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                    d3.select(element)
                        .attr("x", -width / 2)
                        .attr("y", -31)
                        .attr("width", width)
                        .attr("height", 62)
                        .attr("rx", 8)
                        .attr("ry", 8);

                    return element;
                }

                const element = document.createElementNS("http://www.w3.org/2000/svg", "circle");
                d3.select(element).attr("r", 36);

                return element;
            })
            .attr("class", "selectionOutline");

        const descriptionHost = topGroup.append("g").classed("descriptionHost", true);

        this.descriptions = descriptionHost.selectAll<SVGTextElement, IATNGraphLayoutNode>("description")
            .data(this.currentNodes)
            .enter().append("text")
            .attr("x", 0)
            .attr("y", 13)
            .attr("class", "stateTypeLabel")
            .text((node) => {
                return stateType[node.type].short;
            });

        const labelsHost = topGroup.append("g").classed("labelsHost", true);

        this.linkLabels = labelsHost.selectAll<SVGTextElement, IATNLink>("labels")
            .data(links)
            .enter().append("text")
            .attr("x", 0)
            .attr("y", 0)
            .attr("class", "linkLabel")
            .call(this.appendLinkText);

        const nodeSizes = this.getNodeSizes();
        const layout = layoutATNGraph(data.graphData, { nodeSizes });
        this.layoutPositions = layout.positions.map((position) => {
            return { ...position };
        });
        this.backEdges = new Set(layout.backEdges);
        this.edgeRoutes = new Map(layout.edgeRoutes.map((route) => {
            return [route.linkIndex, route];
        }));
        this.graphWidth = layout.width;
        this.graphHeight = layout.height;
        let hasSavedNodePositions = false;
        for (let i = 0; i < this.currentNodes.length; ++i) {
            const node = this.currentNodes[i];
            node.x = layout.positions[i].x;
            node.y = layout.positions[i].y;
            if (typeof node.fx === "number" && typeof node.fy === "number") {
                node.x = node.fx;
                node.y = node.fy;
                hasSavedNodePositions = true;
            }
        }

        this.applySavedEdgeLanes(data.edgeLanes);
        if (hasSavedNodePositions) {
            this.recomputeEdgeRoutes();
        } else {
            this.rebuildRouteHandles();
        }

        this.applyInitialTransformation(data);
        this.updateVisuals();
        this.updateSidebar();
    }

    public resetTransformation = (x?: number, y?: number, scale?: number): void => {
        const viewWidth = this.svg.node()?.clientWidth ?? window.innerWidth;
        const viewHeight = this.svg.node()?.clientHeight ?? window.innerHeight;
        const resetScale = scale ?? this.computeFitScale(viewWidth, viewHeight);
        this.setMinimumZoomScale(resetScale);
        this.svg.call(this.zoom)
            // eslint-disable-next-line @typescript-eslint/unbound-method
            .call(this.zoom.transform, d3.zoomIdentity
                .translate(x ?? viewWidth / 2, y ?? viewHeight / 2)
                .scale(resetScale));

        this.resetNodePositions();
    };

    private applyInitialTransformation(data: IATNGraphRendererData): void {
        const viewWidth = this.svg.node()?.clientWidth ?? window.innerWidth;
        const viewHeight = this.svg.node()?.clientHeight ?? window.innerHeight;
        const fitScale = this.computeFitScale(viewWidth, viewHeight);
        let scale = fitScale;
        let translateX = viewWidth / 2;
        let translateY = viewHeight / 2;

        const savedX = data.initialTranslation.x;
        const savedY = data.initialTranslation.y;
        if (typeof savedX === "number" && typeof savedY === "number") {
            const savedScale = data.initialScale;
            const savedTranslateX = savedX * savedScale;
            const savedTranslateY = savedY * savedScale;
            const savedVisible = this.countVisibleNodes(savedTranslateX, savedTranslateY, savedScale,
                viewWidth, viewHeight);
            const fitVisible = this.countVisibleNodes(translateX, translateY, fitScale, viewWidth, viewHeight);
            if (savedVisible > 0 || fitVisible === 0) {
                scale = savedScale;
                translateX = savedTranslateX;
                translateY = savedTranslateY;
            }
        }

        this.setMinimumZoomScale(Math.min(fitScale, scale));
        this.svg.call(this.zoom)
            // eslint-disable-next-line @typescript-eslint/unbound-method
            .call(this.zoom.transform, d3.zoomIdentity
                .translate(translateX, translateY)
                .scale(scale))
            .on("dblclick.zoom", null);
    }

    private countVisibleNodes(translateX: number, translateY: number, scale: number, viewWidth: number,
        viewHeight: number): number {
        let count = 0;
        for (const node of this.currentNodes ?? []) {
            const screenX = (node.x ?? 0) * scale + translateX;
            const screenY = (node.y ?? 0) * scale + translateY;
            if (screenX >= 0 && screenX <= viewWidth && screenY >= 0 && screenY <= viewHeight) {
                ++count;
            }
        }

        return count;
    }

    private computeFitScale(viewWidth: number, viewHeight: number): number {
        if (this.graphWidth <= 0 || this.graphHeight <= 0 || viewWidth <= 0 || viewHeight <= 0) {
            return 0.5;
        }

        const padding = 60;
        const availableWidth = Math.max(viewWidth - padding * 2, 1);
        const availableHeight = Math.max(viewHeight - padding * 2, 1);
        const fitScale = Math.min(availableWidth / this.graphWidth, availableHeight / this.graphHeight);

        return Math.max(0.001, Math.min(1, fitScale));
    }

    private setMinimumZoomScale(scale: number): void {
        this.zoom.scaleExtent([Math.max(0.001, Math.min(0.15, scale * 0.5)), 3]);
    }

    private applySavedEdgeLanes(edgeLanes?: Record<string, number>): void {
        this.defaultRouteLanes.clear();
        this.routeLaneOverrides.clear();
        for (const [linkIndex, route] of this.edgeRoutes) {
            if (route.style === "vertical") {
                this.defaultRouteLanes.set(linkIndex, route.label.y);
            }
        }

        if (!edgeLanes) {
            return;
        }

        for (const [key, laneY] of Object.entries(edgeLanes)) {
            if (typeof laneY !== "number") {
                continue;
            }

            const linkIndex = Number(key);
            const route = this.edgeRoutes.get(linkIndex);
            if (route?.style === "vertical") {
                route.label.y = laneY;
                this.routeLaneOverrides.set(linkIndex, laneY);
            }
        }
    }

    private getNodeSizes(): IATNNodeSize[] {
        return (this.currentNodes ?? []).map((node) => {
            if (node.type === ATNStateType.INVALID_TYPE) {
                return { width: node.width ?? 70, height: 50 };
            }

            return { width: 60, height: 60 };
        });
    }

    private rebuildRouteHandles(): void {
        const host = this.topGroup?.select<SVGGElement>(".routeHandlesHost");
        if (!host) {
            this.routeHandles = undefined;

            return;
        }

        const verticalRoutes = Array.from(this.edgeRoutes.values()).filter((route) => {
            return route.style === "vertical";
        });
        const selection = host.selectAll<SVGPathElement, IATNEdgeRoute>("path")
            .data(verticalRoutes, (route) => {
                return route.linkIndex.toString();
            });
        selection.exit().remove();
        const entered = selection.enter().append("path")
            .attr("class", "routeHandle")
            .call(d3.drag<SVGPathElement, IATNEdgeRoute>()
                .on("start", this.routeDragStarted)
                .on("drag", this.routeDragged));
        this.routeHandles = entered.merge(selection);
    }

    private recomputeEdgeRoutes(): void {
        const graphData = this.currentGraphData;
        const nodes = this.currentNodes;
        const layoutPositions = this.layoutPositions;
        if (!graphData || !nodes || !layoutPositions) {
            return;
        }

        const positions = nodes.map((node, index) => {
            const layoutPosition = layoutPositions[index];

            return {
                x: node.x ?? layoutPosition.x,
                y: node.y ?? layoutPosition.y,
                layer: layoutPosition.layer,
                order: layoutPosition.order,
            };
        });
        const routes = computeATNEdgeRoutes(graphData, positions, this.getNodeSizes(), this.backEdges);
        this.edgeRoutes = new Map(routes.map((route) => {
            return [route.linkIndex, route];
        }));

        this.defaultRouteLanes.clear();
        for (const [linkIndex, route] of this.edgeRoutes) {
            if (route.style === "vertical") {
                this.defaultRouteLanes.set(linkIndex, route.label.y);
            }
        }

        for (const [linkIndex, laneY] of this.routeLaneOverrides) {
            const route = this.edgeRoutes.get(linkIndex);
            if (route?.style === "vertical") {
                route.label.y = laneY;
            }
        }

        this.rebuildRouteHandles();
    }

    private resetNodePositions(): void {
        if (!this.currentNodes || !this.layoutPositions) {
            return;
        }

        for (let i = 0; i < this.currentNodes.length; ++i) {
            const node = this.currentNodes[i];
            node.x = this.layoutPositions[i].x;
            node.y = this.layoutPositions[i].y;
            node.fx = undefined;
            node.fy = undefined;
        }

        this.routeLaneOverrides.clear();
        this.recomputeEdgeRoutes();
        this.updateVisuals();
    }

    /**
     * Splits link label text into multiple tspan entries and adds them to the link elements.
     *
     * @param links The link elements to process.
     */
    private appendLinkText = (links: ATNLinkTextSelection): void => {
        links.each((link, index, list) => {
            let lineNumber = 0;
            const element = d3.select(list[index]);
            for (const label of link.labels) {
                ++lineNumber;
                const span = element.append("tspan")
                    .attr("x", 0)
                    .attr("dy", "1.5em")
                    .text(label.content);

                if (label.class) {
                    span.classed(label.class, true);
                }

                if (lineNumber === this.maxLabelCount) {
                    const remainingCount = link.labels.length - this.maxLabelCount;
                    if (remainingCount > 0) {
                        element.append("tspan")
                            .attr("x", 0)
                            .attr("dy", "1.5em")
                            .text(`${link.labels.length - this.maxLabelCount} more ...`);
                    }

                    break;
                }
            }
        });
    };

    private updateVisuals(): void {
        this.figures.attr("transform", this.transform);
        this.textSelection.attr("transform", this.transform);
        this.descriptions.attr("transform", this.transform);

        this.transformLines();
        this.transformLinkLabels();
        this.updateRouteHandles();
        this.updateSelection();
    }

    private updateSelection(): void {
        this.selectionOutlines
            ?.attr("transform", this.transform)
            .classed("selected", (node) => {
                return node === this.selectedNode;
            });
    }

    private initializeSidebar(): void {
        const toggleButton = document.getElementById("toggleInspectorButton");
        if (toggleButton) {
            toggleButton.addEventListener("click", () => {
                const panel = document.getElementById("inspectorPanel");
                if (!panel) {
                    return;
                }

                const collapsed = panel.classList.toggle("collapsed");
                toggleButton.classList.toggle("collapsed", collapsed);
                toggleButton.setAttribute("aria-expanded", String(!collapsed));
            });
        }

        document.querySelectorAll<HTMLButtonElement>(".filterButton").forEach((button) => {
            button.addEventListener("click", () => {
                const filter = button.dataset.filter;
                if (filter !== "all" && filter !== "epsilon" && filter !== "atom" && filter !== "rule") {
                    return;
                }

                this.activeFilter = filter;
                this.updateFilterButtons();
                this.updateEdgeFilter();
            });
        });

        this.updateFilterButtons();
    }

    private updateSidebar(): void {
        this.updateInspector();
        this.updateTransitionCounts();
        this.updateFilterButtons();
        this.updateEdgeFilter();
    }

    private updateInspector(): void {
        const title = document.getElementById("inspectorTitle");
        const id = document.getElementById("inspectorId");
        const description = document.getElementById("inspectorDescription");
        const dot = document.getElementById("inspectorDot");
        const incoming = document.getElementById("inspectorIncoming");
        const outgoing = document.getElementById("inspectorOutgoing");
        if (!title || !id || !description || !dot || !incoming || !outgoing) {
            return;
        }

        const node = this.selectedNode;
        if (!node) {
            dot.style.visibility = "hidden";
            title.textContent = "No state selected";
            id.textContent = "—";
            description.textContent = "Select a state to inspect it.";
            incoming.textContent = "—";
            outgoing.textContent = "—";

            return;
        }

        const typeInfo = stateType[node.type];
        dot.style.visibility = "visible";
        const recursive = node.type === ATNStateType.INVALID_TYPE && node.name === this.ruleName;
        dot.className = `inspectorDot ${typeInfo.short}${recursive ? " recursive" : ""}`;
        title.textContent = typeInfo.short;
        id.textContent = node.type === ATNStateType.INVALID_TYPE ? node.name : `#${node.id}`;
        description.textContent = typeInfo.long.replace(/\n/g, " — ");

        const nodeIndex = this.currentNodes?.indexOf(node) ?? -1;
        let incomingCount = 0;
        let outgoingCount = 0;
        for (const link of this.currentLinks) {
            if (link.target === nodeIndex) {
                ++incomingCount;
            }

            if (link.source === nodeIndex) {
                ++outgoingCount;
            }
        }

        incoming.textContent = String(incomingCount);
        outgoing.textContent = String(outgoingCount);
    }

    private updateTransitionCounts(): void {
        const counts: Record<ATNEdgeFilter, number> = {
            all: this.currentLinks.length,
            epsilon: 0,
            atom: 0,
            rule: 0,
        };
        for (const link of this.currentLinks) {
            ++counts[this.classifyLink(link)];
        }

        const total = document.getElementById("transitionCount");
        if (total) {
            total.textContent = `${counts.all} ${counts.all === 1 ? "edge" : "edges"}`;
        }

        document.querySelectorAll<HTMLButtonElement>(".filterButton").forEach((button) => {
            const filter = button.dataset.filter;
            if (filter !== "all" && filter !== "epsilon" && filter !== "atom" && filter !== "rule") {
                return;
            }

            const count = button.querySelector(".filterCount");
            if (count) {
                count.textContent = String(counts[filter]);
            }
        });
    }

    private updateFilterButtons(): void {
        document.querySelectorAll<HTMLButtonElement>(".filterButton").forEach((button) => {
            const active = button.dataset.filter === this.activeFilter;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    private updateEdgeFilter(): void {
        if (!this.lines) {
            return;
        }

        const selectedIndex = this.selectedNode && this.currentNodes
            ? this.currentNodes.indexOf(this.selectedNode)
            : -1;
        this.lines
            .classed("filteredOut", (link) => {
                return this.activeFilter !== "all" && this.classifyLink(link) !== this.activeFilter;
            })
            .classed("connectedEdge", (link) => {
                return selectedIndex >= 0 && (link.source === selectedIndex || link.target === selectedIndex);
            })
            .attr("marker-end", (link) => {
                const connected = selectedIndex >= 0
                    && (link.source === selectedIndex || link.target === selectedIndex);
                const marker = this.currentNodes?.[link.target].type === ATNStateType.INVALID_TYPE
                    ? "transitionEndRect"
                    : "transitionEndCircle";

                return `url(#${marker}${connected ? "Connected" : ""})`;
            });
    }

    private classifyLink(link: IATNLink): Exclude<ATNEdgeFilter, "all"> {
        const headings = link.labels.filter((label) => {
            return label.class === "heading";
        }).map((label) => {
            return label.content;
        });
        if (headings.some((content) => {
            return content.toLowerCase().includes("rule transition");
        })) {
            return "rule";
        }

        return headings.length > 0 ? "atom" : "epsilon";
    }

    private updateRouteHandles(): void {
        this.routeHandles?.attr("d", (route) => {
            const link = this.currentLinks[route.linkIndex];
            const source = this.currentNodes?.[link.source];
            const target = this.currentNodes?.[link.target];
            if (!source || !target) {
                return "";
            }

            return `M ${source.x ?? 0} ${route.label.y} L ${target.x ?? 0} ${route.label.y}`;
        });
    }

    private transform = (node: IATNGraphLayoutNode) => {
        return `translate(${node.x ?? 0},${node.y ?? 0})`;
    };

    /**
     * For links that end at a rule node we have to compute the end position such that we
     * end up on the border of the node rectangle (otherwise the end marker would be hidden).
     * For other nodes we can use a static marker offset (as defined in the svg defs section).
     *
     * @param horizontal Indicates if the computation is done for x values or y values.
     * @param source The node where the link starts.
     * @param target The node where the link ends.
     *
     * @returns The computed coordinate(either for x or y).
     */
    private endCoordinate(horizontal: boolean, source: IATNGraphLayoutNode, target: IATNGraphLayoutNode): number {
        if (target.type === ATNStateType.INVALID_TYPE) {
            const sourceX = source.x ?? 0;
            const sourceY = source.y ?? 0;

            const targetX = target.x ?? 0;
            const targetY = target.y ?? 0;
            const targetWidth = target.width ?? 0;

            const line1 = {
                x1: sourceX,
                y1: sourceY,
                x2: targetX,
                y2: targetY,
            };

            let line2 = {
                x1: targetX - targetWidth / 2,
                y1: targetY - 25,
                x2: targetX + targetWidth / 2,
                y2: targetY - 25,
            };

            let intersection = this.lineIntersection(line1, line2);
            if (intersection) {
                return horizontal ? intersection.x : intersection.y;
            }

            line2 = {
                x1: targetX - targetWidth / 2,
                y1: targetY + 25,
                x2: targetX + targetWidth / 2,
                y2: targetY + 25,
            };

            intersection = this.lineIntersection(line1, line2);
            if (intersection) {
                return horizontal ? intersection.x : intersection.y;
            }

            line2 = {
                x1: targetX - targetWidth / 2,
                y1: targetY - 25,
                x2: targetX - targetWidth / 2,
                y2: targetY + 25,
            };

            intersection = this.lineIntersection(line1, line2);
            if (intersection) {
                return horizontal ? intersection.x : intersection.y;
            }

            line2 = {
                x1: targetX + targetWidth / 2,
                y1: targetY - 25,
                x2: targetX + targetWidth / 2,
                y2: targetY + 25,
            };

            intersection = this.lineIntersection(line1, line2);
            if (intersection) {
                return horizontal ? intersection.x : intersection.y;
            }
        }

        // For circle nodes or when the center of the source node is within the bounds of the target node rect.
        return (horizontal ? target.x : target.y) ?? 0;
    }

    /**
     * Computes the point where two lines intersect each other.
     *
     * @param line1 The first line.
     * @param line2 The second line.
     *
     * @returns an object with the computed coordinates or undefined, if the lines are parallel.
     */
    private lineIntersection(line1: ILine, line2: ILine): { x: number; y: number; } | undefined {
        const s1X = line1.x2 - line1.x1;
        const s1Y = line1.y2 - line1.y1;
        const s2X = line2.x2 - line2.x1;
        const s2Y = line2.y2 - line2.y1;

        const s = (-s1Y * (line1.x1 - line2.x1) + s1X * (line1.y1 - line2.y1)) / (-s2X * s1Y + s1X * s2Y);
        const t = (s2X * (line1.y1 - line2.y1) - s2Y * (line1.x1 - line2.x1)) / (-s2X * s1Y + s1X * s2Y);

        if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
            return {
                x: line1.x1 + (t * s1X),
                y: line1.y1 + (t * s1Y),
            };
        }

        return undefined;
    }

    private transformLinkLabels(): void {
        this.linkLabels
            .attr("transform", (link, index) => {
                const source = this.currentNodes?.[link.source];
                const target = this.currentNodes?.[link.target];
                if (!source || !target) {
                    return "";
                }

                // We have to compute the slope of the label and its position.
                // For the first we need the center coordinates of the figures, while positioning depends on the size
                // of the figures.
                const targetY = target.y ?? 0;
                const sourceY = source.y ?? 0;

                // For rule figures we computed a width value before, which we can use here to adjust the
                // horizontal coordinates to account for different rule name lengths.
                let sourceX = source.x ?? 0;
                let targetX = target.x ?? 0;

                if (this.backEdges.has(index)) {
                    const laneY = this.backEdgeLaneY(sourceY, targetY, index);

                    return `translate(${(targetX + sourceX) / 2}, ${laneY})`;
                }

                const route = this.edgeRoutes.get(index);
                if (route) {
                    return `translate(${route.label.x}, ${route.label.y})`;
                }

                const slope = Math.atan2((targetY - sourceY), (targetX - sourceX)) * 180 / Math.PI;

                // Now that have the slope, update the available horizontal range.
                if (source.width) {
                    sourceX += source.width / 2;
                } else {
                    sourceX += 25; // The circle radius + border.
                }

                if (target.width) {
                    targetX -= target.width / 2;
                } else {
                    targetX -= 25; // The circle radius + border.
                }

                let xOffset = 0;
                let yOffset = 0;
                let effectiveSlope = 0;

                switch (true) {
                    case (slope > -45 && slope < 45): {
                        effectiveSlope = slope;
                        break;
                    }

                    case (slope < -135 || slope > 135): {
                        effectiveSlope = slope + 180;
                        xOffset = 10;
                        break;
                    }

                    case (slope >= 45 || slope <= -45): {
                        xOffset = 10;
                        yOffset = -10;
                        break;
                    }

                    default:
                }

                return `translate(${(targetX + sourceX) / 2}, ${(targetY + sourceY) / 2}) rotate(${effectiveSlope}) ` +
                    `translate(${xOffset}, ${yOffset})`;
            });
    }

    private transformLines(): void {
        const lines = this.lines;
        if (!lines) {
            return;
        }

        lines.attr("d", (link, index) => {
            const source = this.currentNodes?.[link.source];
            const target = this.currentNodes?.[link.target];
            if (!source || !target) {
                return "";
            }

            const sourceX = source.x ?? 0;
            const sourceY = source.y ?? 0;
            const targetCenterX = target.x ?? 0;
            const targetCenterY = target.y ?? 0;

            if (this.backEdges.has(index)) {
                return this.backEdgePath(sourceX, sourceY, target, index);
            }

            const route = this.edgeRoutes.get(index);
            if (route) {
                const laneY = route.label.y;
                if (route.style === "vertical") {
                    const targetAnchorY = target.type === ATNStateType.INVALID_TYPE
                        ? targetCenterY + (laneY < targetCenterY ? -25 : 25)
                        : targetCenterY;

                    return this.roundedPath([
                        { x: sourceX, y: sourceY },
                        { x: sourceX, y: laneY },
                        { x: targetCenterX, y: laneY },
                        { x: targetCenterX, y: targetAnchorY },
                    ]);
                }

                if (route.style === "elbow") {
                    const targetAnchorY = target.type === ATNStateType.INVALID_TYPE
                        ? targetCenterY + (sourceY < targetCenterY ? -25 : 25)
                        : targetCenterY;

                    return this.roundedPath([
                        { x: sourceX, y: sourceY },
                        { x: targetCenterX, y: sourceY },
                        { x: targetCenterX, y: targetAnchorY },
                    ]);
                }

                if (route.style === "elbowVertical") {
                    const targetAnchorX = target.type === ATNStateType.INVALID_TYPE
                        ? targetCenterX - (target.width ?? 0) / 2
                        : targetCenterX;

                    return this.roundedPath([
                        { x: sourceX, y: sourceY },
                        { x: sourceX, y: targetCenterY },
                        { x: targetAnchorX, y: targetCenterY },
                    ]);
                }

                const targetAnchorX = target.type === ATNStateType.INVALID_TYPE
                    ? targetCenterX - (target.width ?? 0) / 2
                    : targetCenterX;

                if (route.style === "channel") {
                    const channelX = this.routeChannelX(route, sourceX, targetCenterX);

                    return this.roundedPath([
                        { x: sourceX, y: sourceY },
                        { x: channelX, y: sourceY },
                        { x: channelX, y: targetCenterY },
                        { x: targetAnchorX, y: targetCenterY },
                    ]);
                }

                const layoutSource = this.layoutPositions?.[link.source];
                const layoutTarget = this.layoutPositions?.[link.target];
                const xOut = layoutSource ? sourceX + route.points[1].x - layoutSource.x : route.points[1].x;
                const xIn = layoutTarget
                    ? targetCenterX + route.points[4].x - layoutTarget.x
                    : route.points[4].x;

                return this.roundedPath([
                    { x: sourceX, y: sourceY },
                    { x: xOut, y: sourceY },
                    { x: xOut, y: laneY },
                    { x: xIn, y: laneY },
                    { x: xIn, y: targetCenterY },
                    { x: targetAnchorX, y: targetCenterY },
                ]);
            }

            const targetX = this.endCoordinate(true, source, target);
            const targetY = this.endCoordinate(false, source, target);

            return `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
        });
    }

    private roundedPath(points: Array<{ x: number; y: number; }>, radius = 24): string {
        const filtered: Array<{ x: number; y: number; }> = [];
        for (const point of points) {
            const previous = filtered[filtered.length - 1];
            if (filtered.length === 0
                || Math.abs(point.x - previous.x) > 0.01
                || Math.abs(point.y - previous.y) > 0.01) {
                filtered.push(point);
            }
        }

        if (filtered.length === 0) {
            return "";
        }

        if (filtered.length === 1) {
            return `M ${filtered[0].x} ${filtered[0].y}`;
        }

        let path = `M ${filtered[0].x} ${filtered[0].y}`;
        for (let i = 1; i < filtered.length - 1; ++i) {
            const previous = filtered[i - 1];
            const corner = filtered[i];
            const next = filtered[i + 1];
            const toPreviousX = previous.x - corner.x;
            const toPreviousY = previous.y - corner.y;
            const toNextX = next.x - corner.x;
            const toNextY = next.y - corner.y;
            const previousLength = Math.hypot(toPreviousX, toPreviousY);
            const nextLength = Math.hypot(toNextX, toNextY);
            if (previousLength < 0.01 || nextLength < 0.01) {
                path += ` L ${corner.x} ${corner.y}`;
                continue;
            }

            const dot = (toPreviousX * toNextX + toPreviousY * toNextY) / (previousLength * nextLength);
            if (dot <= -0.999 || dot >= 0.999) {
                path += ` L ${corner.x} ${corner.y}`;
                continue;
            }

            const cornerRadius = Math.min(radius, previousLength / 2, nextLength / 2);
            const entryX = corner.x + (toPreviousX / previousLength) * cornerRadius;
            const entryY = corner.y + (toPreviousY / previousLength) * cornerRadius;
            const exitX = corner.x + (toNextX / nextLength) * cornerRadius;
            const exitY = corner.y + (toNextY / nextLength) * cornerRadius;
            path += ` L ${entryX} ${entryY} Q ${corner.x} ${corner.y} ${exitX} ${exitY}`;
        }

        const last = filtered[filtered.length - 1];
        path += ` L ${last.x} ${last.y}`;

        return path;
    }

    private routeChannelX(route: IATNEdgeRoute, sourceX: number, targetX: number): number {
        const offset = route.channelOffsetX ?? 0;

        return (route.channelAnchor === "source" ? sourceX : targetX) + offset;
    }

    private backEdgePath(sourceX: number, sourceY: number, target: IATNGraphLayoutNode, index: number): string {
        const targetX = target.x ?? 0;
        const targetY = target.y ?? 0;
        const laneY = this.backEdgeLaneY(sourceY, targetY, index);
        const radius = 24;
        const sourceDirection = laneY >= sourceY ? 1 : -1;
        const targetDirection = targetY >= laneY ? 1 : -1;
        const sourceLeadY = laneY - sourceDirection * radius;
        const targetLeadY = laneY + targetDirection * radius;
        const targetAnchorY = target.type === ATNStateType.INVALID_TYPE
            ? targetY - targetDirection * 25
            : targetY;

        return `M ${sourceX} ${sourceY} L ${sourceX} ${sourceLeadY} ` +
            `C ${sourceX} ${laneY}, ${targetX} ${laneY}, ${targetX} ${targetLeadY} ` +
            `L ${targetX} ${targetAnchorY}`;
    }

    private backEdgeLaneY(sourceY: number, targetY: number, index: number): number {
        const laneOffset = 70 + ((index % 4) * 30);
        if ((sourceY + targetY) / 2 >= 0) {
            return this.snapToGrid(this.graphHeight / 2 + laneOffset);
        }

        return this.snapToGrid(-this.graphHeight / 2 - laneOffset);
    }

    private routeDragStarted = (event: ATNRouteDragEvent, route: IATNEdgeRoute): void => {
        this.routeDragOffsetY = event.y - route.label.y;
    };

    private routeDragged = (event: ATNRouteDragEvent, route: IATNEdgeRoute): void => {
        route.label.y = this.snapToGrid(event.y - this.routeDragOffsetY);
        this.routeLaneOverrides.set(route.linkIndex, route.label.y);
        this.updateVisuals();
    };

    private nodeMouseDown = (event: MouseEvent, node: IATNGraphLayoutNode): void => {
        event.stopPropagation();
        this.selectedNode = node;
        this.updateSelection();
        this.updateInspector();
        this.updateEdgeFilter();
    };

    private backgroundMouseDown = (event: MouseEvent): void => {
        if (event.target !== this.svg.node()) {
            this.backgroundMouseDownPosition = undefined;

            return;
        }

        this.backgroundMouseDownPosition = { x: event.clientX, y: event.clientY };
    };

    private backgroundClicked = (event: MouseEvent): void => {
        if (event.target !== this.svg.node()) {
            return;
        }

        const start = this.backgroundMouseDownPosition;
        this.backgroundMouseDownPosition = undefined;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) {
            return;
        }

        if (!this.selectedNode) {
            return;
        }

        this.selectedNode = undefined;
        this.updateSelection();
        this.updateInspector();
        this.updateEdgeFilter();
    };

    private dragStarted = (e: ATNGraphDragEvent) => {
        e.subject.fx = e.x;
        e.subject.fy = e.y;
        this.pushDragState = undefined;
        if (this.isMetaPressed(e) && this.currentNodes) {
            this.pushDragState = createPushDragState(this.currentNodes, e.subject);
        }
    };

    private dragged = (e: ATNGraphDragEvent) => {
        const metaPressed = this.isMetaPressed(e);
        const x = this.snapToGrid(e.x);
        const y = this.snapToGrid(e.y);
        if (metaPressed && !this.pushDragState && this.currentNodes) {
            this.pushDragState = createPushDragState(this.currentNodes, e.subject);
        }

        e.subject.x = x;
        e.subject.y = y;
        e.subject.fx = x;
        e.subject.fy = y;
        if (metaPressed && this.pushDragState) {
            applyPushDrag(this.pushDragState, x);
        }

        this.recomputeEdgeRoutes();
        this.updateVisuals();
    };

    private dragEnded = (): void => {
        this.pushDragState = undefined;
    };

    private isMetaPressed(event: ATNGraphDragEvent): boolean {
        const sourceEvent = event.sourceEvent as { metaKey?: boolean; } | undefined;

        return sourceEvent?.metaKey === true;
    }

    private doubleClicked = (_event: MouseEvent, data: unknown) => {
        const node = data as IATNGraphLayoutNode;
        const index = this.currentNodes?.indexOf(node) ?? -1;
        if (index >= 0 && this.layoutPositions) {
            node.x = this.layoutPositions[index].x;
            node.y = this.layoutPositions[index].y;
            node.fx = undefined;
            node.fy = undefined;
            this.recomputeEdgeRoutes();
            this.updateVisuals();
        }
    };

    private snapToGrid(value: number): number {
        return Math.round(value / ATNGraphRenderer.gridSize) * ATNGraphRenderer.gridSize;
    }
}
