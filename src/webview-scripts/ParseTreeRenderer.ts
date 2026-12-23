/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParseTreeLayoutMode } from "./types.js";
import type { IParseTreeNode, IVSCode } from "./types.js";
import type {
    IParseTreeErrorNode, IParseTreeNodeSize, IParseTreeLayoutResult, IVisibleParseTreeNode,
} from "./ParseTreeLayout.js";
import { ParseTreeLayout } from "./ParseTreeLayout.js";

export interface IParseTreeRendererData {
    parseTreeData?: IParseTreeNode | null;
    selectedNodeId?: number | null;
    hiddenTokenNames?: string;
    layout?: ParseTreeLayoutMode;
}

export interface IParseTreeBounds {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

export interface IParseTreeTransform {
    x: number;
    y: number;
    k: number;
}

// The parse tree renderer is used in webviews as a single instance class.
export class ParseTreeRenderer {
    private static readonly parseTreePadding = 40;
    private static readonly minParseTreeScale = 0.01;
    private static readonly maxParseTreeScale = 3;
    private static readonly zoomFactor = 1.25;
    private static readonly svgNamespace = "http://www.w3.org/2000/svg";

    private width = 1000;
    private height = 1000;

    private svg: d3.Selection<SVGSVGElement, unknown, null, undefined>;
    private topGroup: d3.Selection<SVGGElement, unknown, null, undefined>;
    private edgesGroup: d3.Selection<SVGGElement, unknown, null, undefined>;
    private nodesGroup: d3.Selection<SVGGElement, unknown, null, undefined>;
    private zoom: d3.ZoomBehavior<SVGSVGElement, unknown>;

    private treeRoot?: IParseTreeNode;
    private visibleRoot?: IVisibleParseTreeNode;
    private layout?: IParseTreeLayoutResult;
    private errorNodes: IParseTreeErrorNode[] = [];
    private hiddenTokenPattern?: RegExp;
    private readonly collapsedIds = new Set<number>();
    private selectedKey?: string;
    private clustered = true;
    private chainsCollapsed = false;
    private hasTransform = false;
    private readonly loadingOverlay?: HTMLElement;

    private readonly nodeElements = new Map<string, SVGGElement>();
    private readonly nodeSignatures = new Map<string, string>();
    private readonly edgeElements = new Map<string, SVGPathElement>();
    private readonly connectorElements = new Map<string, SVGCircleElement>();
    private readonly nodeMap = new Map<string, IVisibleParseTreeNode>();
    private readonly nodeSizes = new Map<string, IParseTreeNodeSize>();

    public constructor(private readonly vscode: IVSCode) {
        const svgElement = document.querySelector<SVGSVGElement>("svg.parseTreeSvg");
        if (!svgElement) {
            throw new Error("The parse tree webview has no SVG element.");
        }

        this.loadingOverlay = document.getElementById("parseTreeLoading") ?? undefined;
        this.svg = d3.select<SVGSVGElement, unknown>(svgElement)
            .attr("xmlns", ParseTreeRenderer.svgNamespace)
            .attr("version", "1.1")
            .attr("viewBox", `0 0 ${this.width} ${this.height}`);

        this.topGroup = this.svg.append<SVGGElement>("g").classed("parse-tree-top-group", true);
        this.edgesGroup = this.topGroup.append<SVGGElement>("g").classed("parse-tree-edges", true);
        this.nodesGroup = this.topGroup.append<SVGGElement>("g").classed("parse-tree-nodes", true);

        this.zoom = d3.zoom<SVGSVGElement, unknown>()
            .scaleExtent([ParseTreeRenderer.minParseTreeScale, ParseTreeRenderer.maxParseTreeScale])
            .on("zoom", (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
                this.topGroup.attr("transform", event.transform.toString());
                this.updateZoomStatus(event.transform.k);
            });
        this.svg.call(this.zoom).on("dblclick.zoom", null);

        this.initializeControls();
    }

    /**
     * Computes the initial zoom transform that fits a parse tree's bounds into the available viewport.
     *
     * @param viewWidth The viewport width.
     * @param viewHeight The viewport height.
     * @param bounds The tree bounds in layout coordinates.
     * @param maxScale The maximum initial scale.
     *
     * @returns The transform to place the whole tree inside the viewport.
     */
    public static computeTransform(viewWidth: number, viewHeight: number,
        bounds: IParseTreeBounds, maxScale: number): IParseTreeTransform {
        const width = Math.max(1, bounds.maxX - bounds.minX);
        const height = Math.max(1, bounds.maxY - bounds.minY);
        const availableWidth = Math.max(1, viewWidth - ParseTreeRenderer.parseTreePadding * 2);
        const availableHeight = Math.max(1, viewHeight - ParseTreeRenderer.parseTreePadding * 2);
        const scale = Math.max(ParseTreeRenderer.minParseTreeScale,
            Math.min(maxScale, availableWidth / width, availableHeight / height));

        return {
            x: (viewWidth - width * scale) / 2 - bounds.minX * scale,
            y: (viewHeight - height * scale) / 2 - bounds.minY * scale,
            k: scale,
        };
    }

    /**
     * Computes a zoomed transform that keeps the given viewport center fixed.
     *
     * @param transform The current transform.
     * @param factor The scale multiplier.
     * @param centerX The viewport center X coordinate.
     * @param centerY The viewport center Y coordinate.
     *
     * @returns The zoomed transform.
     */
    public static computeZoomTransform(transform: IParseTreeTransform, factor: number,
        centerX: number, centerY: number): IParseTreeTransform {
        const scale = Math.max(ParseTreeRenderer.minParseTreeScale,
            Math.min(ParseTreeRenderer.maxParseTreeScale, transform.k * factor));
        if (scale === transform.k) {
            return transform;
        }

        const ratio = scale / transform.k;

        return {
            x: centerX - (centerX - transform.x) * ratio,
            y: centerY - (centerY - transform.y) * ratio,
            k: scale,
        };
    }

    /**
     * Computes the SVG path connecting a parent node to a child node.
     *
     * Children shifted down by the clustered layout are connected through a connector on their natural depth,
     * followed by a vertical stem to the child.
     *
     * @param parent The parent node.
     * @param child The child node.
     *
     * @returns The SVG path data.
     */
    public static computeEdgePath(parent: IVisibleParseTreeNode, child: IVisibleParseTreeNode): string {
        const x1 = parent.centerX;
        const y1 = parent.top + parent.height;
        const x2 = child.centerX;
        const y2 = child.top;
        const connectorY = child.connectorY;
        const targetY = connectorY ?? y2;
        const midY = y1 + (targetY - y1) * 0.52;
        const curve = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${targetY}`;

        return connectorY !== undefined ? `${curve} L ${x2} ${y2}` : curve;
    }

    private static compileHiddenTokenPattern(pattern: string): RegExp | undefined {
        if (pattern.length === 0) {
            return undefined;
        }

        try {
            return new RegExp(pattern);
        } catch {
            return undefined;
        }
    }

    /**
     * Loads a new parse tree and updates the header, sidebar and canvas.
     *
     * @param data The parse tree data to render.
     */
    public loadNewTree(data: IParseTreeRendererData): void {
        const hadTree = this.treeRoot !== undefined;
        this.treeRoot = data.parseTreeData ?? undefined;
        if (data.hiddenTokenNames !== undefined) {
            this.hiddenTokenPattern = ParseTreeRenderer.compileHiddenTokenPattern(data.hiddenTokenNames);
        }
        if (data.layout !== undefined) {
            this.clustered = data.layout === ParseTreeLayoutMode.Clustered;
            this.updateLayoutSwitch();
        }
        this.errorNodes = ParseTreeLayout.findErrorNodes(this.treeRoot);
        this.updateErrorSummary();
        this.renderTree(!hadTree);
        if (typeof data.selectedNodeId === "number"
            && (this.selectedKey === undefined || !this.nodeMap.has(this.selectedKey))) {
            this.selectNodeById(data.selectedNodeId);
        }

        this.setLoading(false);
    }

    /**
     * Selects and reveals a parse tree node by its id.
     *
     * @param id The id of the parse tree node.
     * @param notify Whether selecting the node should be reported to the extension.
     */
    public selectNodeById(id: number, notify = false): void {
        this.revealNode(String(id), notify);
    }

    /**
     * Shows or hides the loading overlay over the current parse tree.
     *
     * @param loading Whether a new parse tree is being prepared.
     */
    public setLoading(loading: boolean): void {
        if (this.loadingOverlay) {
            this.loadingOverlay.hidden = !loading;
        }

        this.svg.node()?.parentElement?.setAttribute("aria-busy", String(loading));
    }

    /**
     * Fits the parse tree back into the viewport.
     */
    public resetTransformation(): void {
        this.applyFitTransform();
    }

    /**
     * Creates a detached SVG copy that contains the complete diagram instead of the currently visible viewport.
     *
     * @returns The prepared SVG element, or undefined when no parse tree is rendered.
     */
    public createExportSVG(): SVGSVGElement | undefined {
        const source = this.svg.node();
        const layout = this.layout;
        if (!source || !layout) {
            return undefined;
        }

        const clone = source.cloneNode(true) as SVGSVGElement;
        clone.querySelector(".parse-tree-top-group")?.removeAttribute("transform");

        const padding = 20;
        clone.setAttribute("viewBox",
            `${-padding} ${-padding} ${layout.width + padding * 2} ${layout.height + padding * 2}`);
        clone.setAttribute("width", "100%");
        clone.setAttribute("height", "100%");
        clone.setAttribute("preserveAspectRatio", "xMidYMid meet");
        clone.style.display = "block";

        return clone;
    }

    private initializeControls(): void {
        document.getElementById("clusteredButton")?.addEventListener("click", () => {
            this.setClustered(true);
        });

        document.getElementById("unclusteredButton")?.addEventListener("click", () => {
            this.setClustered(false);
        });
        this.updateLayoutSwitch();

        const toggleChainsButton = document.getElementById("toggleChainsButton");
        toggleChainsButton?.addEventListener("click", () => {
            this.chainsCollapsed = !this.chainsCollapsed;
            this.updateChainsButton();
            this.renderTree(false);
        });
        this.updateChainsButton();

        document.getElementById("jumpErrorButton")?.addEventListener("click", () => {
            const firstError = this.errorNodes.at(0);
            if (firstError) {
                this.revealNode(String(firstError.node.id));
            }
        });

        document.getElementById("resetViewButton")?.addEventListener("click", () => {
            this.resetTransformation();
        });

        document.getElementById("zoomOutButton")?.addEventListener("click", () => {
            this.zoomBy(1 / ParseTreeRenderer.zoomFactor);
        });
        document.getElementById("zoomInButton")?.addEventListener("click", () => {
            this.zoomBy(ParseTreeRenderer.zoomFactor);
        });
        this.updateZoomStatus(1);

        document.getElementById("toggleAllButton")?.addEventListener("click", () => {
            this.toggleAllNodes();
        });
        this.updateToggleAllButton();

        const toggleButton = document.getElementById("toggleInspectorButton");
        toggleButton?.addEventListener("click", () => {
            const panel = document.getElementById("inspectorPanel");
            if (!panel) {
                return;
            }

            const collapsed = panel.classList.toggle("collapsed");
            toggleButton.classList.toggle("collapsed", collapsed);
            toggleButton.setAttribute("aria-expanded", String(!collapsed));
        });
    }

    private zoomBy(factor: number): void {
        const svgElement = this.svg.node();
        if (!svgElement) {
            return;
        }

        const transform = d3.zoomTransform(svgElement);
        const width = svgElement.clientWidth > 0 ? svgElement.clientWidth : this.width;
        const height = svgElement.clientHeight > 0 ? svgElement.clientHeight : this.height;
        const next = ParseTreeRenderer.computeZoomTransform(transform, factor, width / 2, height / 2);
        if (next.k === transform.k) {
            return;
        }

        this.zoom.transform(this.svg, d3.zoomIdentity.translate(next.x, next.y).scale(next.k));
    }

    private updateZoomStatus(scale: number): void {
        const zoomLabel = document.getElementById("zoomLevelLabel");
        if (zoomLabel) {
            zoomLabel.textContent = `${Math.round(scale * 100)}%`;
        }

        const zoomOutButton = document.getElementById("zoomOutButton");
        if (zoomOutButton instanceof HTMLButtonElement) {
            zoomOutButton.disabled = scale <= ParseTreeRenderer.minParseTreeScale;
        }

        const zoomInButton = document.getElementById("zoomInButton");
        if (zoomInButton instanceof HTMLButtonElement) {
            zoomInButton.disabled = scale >= ParseTreeRenderer.maxParseTreeScale;
        }
    }

    private get allNodesCollapsed(): boolean {
        const collapsibleIds = ParseTreeLayout.collectCollapsibleIds(this.treeRoot, this.hiddenTokenPattern);

        return collapsibleIds.length > 0 && collapsibleIds.every((id) => {
            return this.collapsedIds.has(id);
        });
    }

    private updateToggleAllButton(): void {
        const button = document.getElementById("toggleAllButton");
        const label = document.getElementById("toggleAllLabel");
        const icon = document.getElementById("toggleAllIcon");
        const expanded = this.allNodesCollapsed;
        if (button) {
            button.title = expanded
                ? "Expand every rule node"
                : "Collapse every rule node so branches can be expanded one by one";
        }

        if (label) {
            label.textContent = expanded ? "Expand All" : "Collapse All";
        }

        if (icon) {
            icon.setAttribute("d", expanded
                ? "M4 3h8M8 3v7M5 7l3 3 3-3"
                : "M4 3h8M8 14V7M5 10l3-3 3 3");
        }
    }

    private toggleAllNodes(): void {
        if (this.allNodesCollapsed) {
            this.expandAll();
        } else {
            this.collapseAll();
        }
    }

    private collapseAll(): void {
        this.collapsedIds.clear();
        for (const id of ParseTreeLayout.collectCollapsibleIds(this.treeRoot, this.hiddenTokenPattern)) {
            this.collapsedIds.add(id);
        }

        this.renderTree(false);
    }

    private expandAll(): void {
        this.collapsedIds.clear();
        this.renderTree(false);
    }

    private setClustered(clustered: boolean): void {
        if (this.clustered === clustered) {
            return;
        }

        this.clustered = clustered;
        this.updateLayoutSwitch();
        this.renderTree(false);
    }

    private updateLayoutSwitch(): void {
        const clusteredButton = document.getElementById("clusteredButton");
        const unclusteredButton = document.getElementById("unclusteredButton");
        if (clusteredButton) {
            clusteredButton.setAttribute("aria-pressed", String(this.clustered));
        }

        if (unclusteredButton) {
            unclusteredButton.setAttribute("aria-pressed", String(!this.clustered));
        }
    }

    private updateChainsButton(): void {
        const button = document.getElementById("toggleChainsButton");
        const label = document.getElementById("toggleChainsLabel");
        if (button) {
            button.setAttribute("aria-pressed", String(this.chainsCollapsed));
        }

        if (label) {
            label.textContent = this.chainsCollapsed ? "Expand Chains" : "Collapse Chains";
        }
    }

    private renderTree(fit: boolean): void {
        this.visibleRoot = ParseTreeLayout.buildVisibleTree(this.treeRoot, this.collapsedIds, this.chainsCollapsed,
            this.hiddenTokenPattern);
        this.updateToggleAllButton();
        this.nodeMap.clear();

        const emptyState = document.getElementById("parseTreeEmptyState");
        const svgElement = this.svg.node();
        if (!this.visibleRoot || !svgElement) {
            this.clearTreeElements();
            this.visibleRoot = undefined;
            this.layout = undefined;
            if (emptyState) {
                emptyState.hidden = false;
            }

            this.svg.style("display", "none");
            this.selectedKey = undefined;
            this.updateSelection();
            this.updateInspector();

            return;
        }

        if (emptyState) {
            emptyState.hidden = true;
        }

        this.svg.style("display", "block");
        this.nodesGroup.attr("opacity", "0");

        const visibleKeys = new Set<string>();
        for (const node of ParseTreeLayout.collectNodes(this.visibleRoot)) {
            visibleKeys.add(node.key);
            this.nodeMap.set(node.key, node);
            this.ensureNodeGraphic(node);
        }

        for (const [key, element] of this.nodeElements) {
            if (!visibleKeys.has(key)) {
                element.remove();
                this.nodeElements.delete(key);
                this.nodeSignatures.delete(key);
                this.nodeSizes.delete(key);
            }
        }

        this.layout = ParseTreeLayout.layout(this.visibleRoot, this.nodeSizes, this.clustered);
        for (const node of this.layout.nodes) {
            this.nodeElements.get(node.key)?.setAttribute("transform", `translate(${node.left}, ${node.top})`);
        }

        this.nodesGroup.attr("opacity", "1");

        const visibleChildKeys = new Set<string>();
        for (const node of this.layout.nodes) {
            if (!node.parent) {
                continue;
            }

            visibleChildKeys.add(node.key);
            this.ensureEdge(node, node.parent);
            this.ensureConnector(node);
        }

        for (const [key, edge] of this.edgeElements) {
            if (!visibleChildKeys.has(key)) {
                edge.remove();
                this.edgeElements.delete(key);
            }
        }

        for (const [key, connector] of this.connectorElements) {
            if (!visibleChildKeys.has(key)) {
                connector.remove();
                this.connectorElements.delete(key);
            }
        }

        if (this.selectedKey && !this.nodeMap.has(this.selectedKey)) {
            this.selectedKey = undefined;
        }

        if (fit || !this.hasTransform) {
            this.applyFitTransform();
        }

        this.updateSelection();
        this.updateInspector();
    }

    private clearTreeElements(): void {
        this.nodesGroup.selectAll("*").remove();
        this.edgesGroup.selectAll("*").remove();
        this.nodeElements.clear();
        this.nodeSignatures.clear();
        this.edgeElements.clear();
        this.connectorElements.clear();
        this.nodeSizes.clear();
    }

    private ensureNodeGraphic(node: IVisibleParseTreeNode): void {
        const signature = this.nodeSignature(node);
        const element = this.nodeElements.get(node.key);
        if (element && this.nodeSignatures.get(node.key) === signature) {
            return;
        }

        element?.remove();
        const created = this.createNodeGraphic(node);
        this.nodeElements.set(node.key, created.element);
        this.nodeSignatures.set(node.key, signature);
        this.nodeSizes.set(node.key, created.size);
    }

    private nodeSignature(node: IVisibleParseTreeNode): string {
        return JSON.stringify([
            node.kind,
            node.key,
            node.source.id,
            node.label,
            node.range,
            node.value,
            node.errorMessage ?? "",
            node.hasError,
            node.parent !== undefined,
            node.kind === "rule" ? node.source.children.length : 0,
            node.collapsible,
            node.collapsed,
            node.chainLength ?? "",
            node.chainNames ?? [],
            node.source.symbol?.tokenIndex ?? "",
            node.source.symbol?.text ?? "",
        ]);
    }

    private ensureEdge(node: IVisibleParseTreeNode, parent: IVisibleParseTreeNode): void {
        let path = this.edgeElements.get(node.key);
        if (!path) {
            path = this.createSvgElement("path");
            path.setAttribute("data-child-key", node.key);
            this.edgesGroup.node()?.appendChild(path);
            this.edgeElements.set(node.key, path);
        }

        path.setAttribute("class", this.hasErrorHighlight(node) ? "parse-tree-edge is-error" : "parse-tree-edge");
        path.setAttribute("d", ParseTreeRenderer.computeEdgePath(parent, node));
    }

    private hasErrorHighlight(node: IVisibleParseTreeNode): boolean {
        return node.kind === "error" || (node.hasError && node.collapsed);
    }

    private ensureConnector(node: IVisibleParseTreeNode): void {
        let connector = this.connectorElements.get(node.key);
        if (node.connectorY === undefined) {
            if (connector) {
                connector.remove();
                this.connectorElements.delete(node.key);
            }

            return;
        }

        if (!connector) {
            connector = this.createSvgElement("circle");
            connector.setAttribute("data-child-key", node.key);
            connector.setAttribute("r", "4");
            this.edgesGroup.node()?.appendChild(connector);
            this.connectorElements.set(node.key, connector);
        }

        connector.setAttribute("class",
            this.hasErrorHighlight(node) ? "parse-tree-connector is-error" : "parse-tree-connector");
        connector.setAttribute("cx", String(node.centerX));
        connector.setAttribute("cy", String(node.connectorY));
    }

    private applyFitTransform(): void {
        const svgElement = this.svg.node();
        if (!svgElement || !this.layout) {
            return;
        }

        this.width = svgElement.clientWidth > 0 ? svgElement.clientWidth : 1000;
        this.height = svgElement.clientHeight > 0 ? svgElement.clientHeight : 1000;
        this.svg.attr("viewBox", `0 0 ${this.width} ${this.height}`);

        const bounds: IParseTreeBounds = {
            minX: 0,
            minY: 0,
            maxX: this.layout.width,
            maxY: this.layout.height,
        };
        const transform = ParseTreeRenderer.computeTransform(this.width, this.height, bounds, 0.75);
        this.zoom.transform(this.svg, d3.zoomIdentity.translate(transform.x, transform.y).scale(transform.k));
        this.hasTransform = true;
    }

    private createNodeGraphic(node: IVisibleParseTreeNode): { element: SVGGElement; size: IParseTreeNodeSize; } {
        const element = this.createSvgElement("g");
        const classes = ["parse-tree-node", `parse-tree-node--${node.kind}`];
        if (node.kind === "rule") {
            if (!node.parent) {
                classes.push("is-root");
            } else if (node.source.children.length === 1) {
                classes.push("is-unary");
            }
        }

        if (node.collapsed) {
            classes.push("is-collapsed");
        }

        if (node.hasError && node.collapsed) {
            classes.push("has-error");
        }

        element.setAttribute("class", classes.join(" "));
        element.setAttribute("data-key", node.key);
        element.setAttribute("tabindex", "0");
        element.setAttribute("role", "button");
        element.setAttribute("aria-label", `${node.label} ${node.range}`);

        const title = this.createSvgElement("title");
        title.textContent = this.nodeTooltip(node);
        element.appendChild(title);
        this.nodesGroup.node()?.appendChild(element);

        const size = node.kind === "rule" || node.kind === "chain"
            ? this.populateRuleNode(node, element)
            : this.populateTerminalNode(node, element);
        this.bindNodeEvents(element, node);

        return { element, size };
    }

    private populateRuleNode(node: IVisibleParseTreeNode, group: SVGGElement): IParseTreeNodeSize {
        const height = 28;
        const paddingX = 10;
        const box = this.createSvgElement("rect");
        const radius = node.kind === "chain" ? height / 2 : 8;
        box.setAttribute("class", "parse-tree-node-box");
        box.setAttribute("height", String(height));
        box.setAttribute("rx", String(radius));
        box.setAttribute("ry", String(radius));
        group.appendChild(box);

        let cursor = paddingX;
        if (node.kind === "chain") {
            const icon = this.createSvgElement("path");
            icon.setAttribute("class", "parse-tree-node-icon");
            icon.setAttribute("d", "M 1 4 L 6 0 L 11 4 M 1 8 L 6 12 L 11 8");
            icon.setAttribute("transform", `translate(${cursor}, 8)`);
            group.appendChild(icon);
            cursor += 17;
        }

        const name = this.createSvgElement("text");
        name.setAttribute("class", "parse-tree-node-name");
        name.setAttribute("x", String(cursor));
        name.setAttribute("y", String(height / 2));
        name.setAttribute("dy", "0.35em");
        name.textContent = node.label;
        group.appendChild(name);
        cursor += name.getComputedTextLength() + 8;

        const range = this.createSvgElement("text");
        range.setAttribute("class", "parse-tree-range-text");
        range.setAttribute("y", String(height / 2));
        range.setAttribute("dy", "0.35em");
        range.textContent = node.range;
        group.appendChild(range);

        const rangeWidth = range.getComputedTextLength();
        const badge = this.createSvgElement("rect");
        badge.setAttribute("class", "parse-tree-range-badge");
        badge.setAttribute("x", String(cursor));
        badge.setAttribute("y", String((height - 16) / 2));
        badge.setAttribute("width", String(rangeWidth + 10));
        badge.setAttribute("height", "16");
        badge.setAttribute("rx", "3");
        badge.setAttribute("ry", "3");
        group.insertBefore(badge, range);
        range.setAttribute("x", String(cursor + 5));
        cursor += rangeWidth + 10;

        if (node.hasError && node.collapsed) {
            cursor += 4;
            this.appendErrorIcon(group, cursor, 8);
            cursor += 18;
        }

        if (node.collapsible) {
            cursor += 4;
            this.appendCollapseToggle(group, cursor, node.collapsed, height);
            cursor += 18;
        }

        const width = cursor + paddingX;
        box.setAttribute("width", String(width));

        return {
            width,
            height,
            footprintWidth: width,
            bottomOverflow: 0,
        };
    }

    private populateTerminalNode(node: IVisibleParseTreeNode, group: SVGGElement): IParseTreeNodeSize {
        const isError = node.kind === "error";
        const height = 26;
        const paddingX = 10;
        const box = this.createSvgElement("rect");
        box.setAttribute("class", "parse-tree-node-box");
        box.setAttribute("height", String(height));
        box.setAttribute("rx", String(height / 2));
        box.setAttribute("ry", String(height / 2));
        group.appendChild(box);

        let cursor = paddingX;
        if (isError) {
            this.appendErrorIcon(group, cursor, 7);
            cursor += 18;
        }

        const name = this.createSvgElement("text");
        name.setAttribute("class", "parse-tree-node-name");
        name.setAttribute("x", String(cursor));
        name.setAttribute("y", String(height / 2));
        name.setAttribute("dy", "0.35em");
        name.textContent = node.label;
        group.appendChild(name);
        cursor += name.getComputedTextLength();

        const symbol = node.source.symbol;
        if (!isError && node.source.implicit !== true && symbol && symbol.tokenIndex >= 0) {
            cursor += 5;
            const index = this.createSvgElement("text");
            index.setAttribute("class", "parse-tree-index");
            index.setAttribute("x", String(cursor));
            index.setAttribute("y", String(height / 2));
            index.setAttribute("dy", "0.35em");
            index.textContent = String(symbol.tokenIndex);
            group.appendChild(index);
            cursor += index.getComputedTextLength();
        }

        const width = cursor + paddingX;
        box.setAttribute("width", String(width));

        let valueWidth = 0;
        const valueText = isError ? this.errorNodeLabel(node) : node.value;
        if (valueText.length > 0) {
            const value = this.createSvgElement("text");
            value.setAttribute("class", isError
                ? "parse-tree-token-value parse-tree-error-value"
                : "parse-tree-token-value");
            value.setAttribute("text-anchor", "middle");
            value.setAttribute("x", String(width / 2));
            value.setAttribute("y", String(height + 18));
            value.textContent = valueText;
            group.appendChild(value);
            valueWidth = value.getComputedTextLength();
        }

        return {
            width,
            height,
            footprintWidth: Math.max(width, valueWidth),
            bottomOverflow: valueWidth > 0 ? 22 : 0,
        };
    }

    private appendErrorIcon(group: SVGGElement, x: number, y: number): void {
        const icon = this.createSvgElement("g");
        icon.setAttribute("class", "parse-tree-node-icon parse-tree-error-icon");
        icon.setAttribute("transform", `translate(${x}, ${y})`);
        const circle = this.createSvgElement("circle");
        circle.setAttribute("cx", "6");
        circle.setAttribute("cy", "6");
        circle.setAttribute("r", "5");
        const mark = this.createSvgElement("path");
        mark.setAttribute("d", "M 6 3.4 L 6 7 M 6 9.2 L 6 9.3");
        icon.append(circle, mark);
        group.appendChild(icon);
    }

    private appendCollapseToggle(group: SVGGElement, x: number, collapsed: boolean, height: number): void {
        const toggle = this.createSvgElement("g");
        toggle.setAttribute("class", "parse-tree-collapse-toggle");
        toggle.setAttribute("transform", `translate(${x}, 0)`);

        const hit = this.createSvgElement("rect");
        hit.setAttribute("class", "parse-tree-collapse-hit");
        hit.setAttribute("width", "18");
        hit.setAttribute("height", String(height));
        toggle.appendChild(hit);

        const chevron = this.createSvgElement("path");
        chevron.setAttribute("class", "parse-tree-chevron");
        chevron.setAttribute("transform", `translate(9, ${height / 2})`);
        chevron.setAttribute("d", collapsed ? "M -2 -4 L 2 0 L -2 4" : "M -4 -2 L 0 2 L 4 -2");
        toggle.appendChild(chevron);
        group.appendChild(toggle);
    }

    private errorNodeLabel(node: IVisibleParseTreeNode): string {
        const message = node.value.length > 0 ? node.value : node.errorMessage ?? "Error";
        const symbol = node.source.symbol;
        if (symbol && symbol.tokenIndex < 0) {
            return `${message} · no index`;
        }

        return message;
    }

    private nodeTooltip(node: IVisibleParseTreeNode): string {
        const errorNote = node.hasError && node.collapsed && node.kind !== "error" ? " · Contains errors" : "";
        switch (node.kind) {
            case "rule": {
                return `${node.label} · Tokens ${node.range}${errorNote}`;
            }

            case "terminal": {
                return `${node.label} · Token ${node.range} · ${node.value}`;
            }

            case "error": {
                return `${node.label} · ${node.errorMessage ?? node.value}`;
            }

            default: {
                return `${node.chainNames?.join(" → ") ?? node.label} · ${node.range}${errorNote}`;
            }
        }
    }

    private createSvgElement<K extends keyof SVGElementTagNameMap>(tagName: K): SVGElementTagNameMap[K] {
        return document.createElementNS(ParseTreeRenderer.svgNamespace, tagName);
    }

    private bindNodeEvents(element: SVGGElement, node: IVisibleParseTreeNode): void {
        element.addEventListener("click", (event) => {
            const target = event.target;
            if (target instanceof Element && target.closest(".parse-tree-collapse-toggle")) {
                return;
            }

            this.selectNode(node.key);
        });

        element.addEventListener("dblclick", (event) => {
            if (node.collapsible) {
                event.preventDefault();
                this.toggleCollapse(node.source.id);
            }
        });

        element.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                this.selectNode(node.key);
            } else if (event.key === "ArrowLeft" && node.collapsible && !node.collapsed) {
                event.preventDefault();
                this.toggleCollapse(node.source.id);
            } else if (event.key === "ArrowRight" && node.collapsible && node.collapsed) {
                event.preventDefault();
                this.toggleCollapse(node.source.id);
            }
        });

        element.querySelector<SVGGElement>(".parse-tree-collapse-toggle")?.addEventListener("click", (event) => {
            event.stopPropagation();
            this.toggleCollapse(node.source.id);
        });
    }

    private toggleCollapse(id: number): void {
        if (this.collapsedIds.has(id)) {
            this.collapsedIds.delete(id);
        } else {
            this.collapsedIds.add(id);
        }

        this.renderTree(false);
    }

    private selectNode(key: string): void {
        const node = this.nodeMap.get(key);
        if (!node) {
            return;
        }

        this.selectedKey = key;
        this.updateSelection();
        this.updateInspector();
        this.notifySelection(node);
    }

    private notifySelection(node: IVisibleParseTreeNode): void {
        this.vscode.postMessage({
            command: "parseTreeNodeSelected",
            nodeId: node.source.id,
        });
    }

    private updateSelection(): void {
        const highlighted = new Set<string>();
        const selected = this.selectedKey ? this.nodeMap.get(this.selectedKey) : undefined;
        let current = selected;
        while (current) {
            highlighted.add(current.key);
            current = current.parent;
        }

        for (const [key, element] of this.nodeElements) {
            element.classList.toggle("is-selected", key === this.selectedKey);
            element.classList.toggle("is-path", highlighted.has(key) && key !== this.selectedKey);
        }

        for (const [childKey, edge] of this.edgeElements) {
            edge.classList.toggle("is-highlighted", highlighted.has(childKey));
        }

        for (const [childKey, connector] of this.connectorElements) {
            connector.classList.toggle("is-highlighted", highlighted.has(childKey));
        }
    }

    private updateInspector(): void {
        const kindElement = document.getElementById("inspectorKind");
        const titleElement = document.getElementById("inspectorTitle");
        const metaElement = document.getElementById("inspectorMeta");
        const descriptionElement = document.getElementById("inspectorDescription");
        if (!kindElement || !titleElement || !metaElement || !descriptionElement) {
            return;
        }

        const node = this.selectedKey ? this.nodeMap.get(this.selectedKey) : undefined;
        if (!node) {
            kindElement.textContent = "—";
            kindElement.className = "parseTreeKindBadge";
            titleElement.textContent = "No node selected";
            metaElement.textContent = "—";
            descriptionElement.textContent = "Select a node in the parse tree to inspect it.";

            return;
        }

        kindElement.textContent = node.kind.toUpperCase();
        kindElement.className = `parseTreeKindBadge kind-${node.kind}`;
        titleElement.textContent = this.inspectorTitle(node);
        metaElement.textContent = this.inspectorMeta(node);
        descriptionElement.textContent = this.inspectorDescription(node);
    }

    private inspectorTitle(node: IVisibleParseTreeNode): string {
        if (node.kind === "chain") {
            const names = node.chainNames ?? [];
            if (names.length > 1) {
                return `${names[0]} → … → ${names[names.length - 1]}`;
            }
        }

        return node.label;
    }

    private inspectorMeta(node: IVisibleParseTreeNode): string {
        const symbol = node.source.symbol;
        switch (node.kind) {
            case "rule": {
                return `ParserRuleContext · Tokens ${node.range}`;
            }

            case "terminal": {
                if (!symbol || symbol.tokenIndex < 0) {
                    return "TerminalNode · No Input Index";
                }

                return `TerminalNode · Token ${symbol.tokenIndex}`;
            }

            case "error": {
                if (!symbol || symbol.tokenIndex < 0) {
                    return "ErrorNode · No Input Index";
                }

                return `ErrorNode · Token ${symbol.tokenIndex}`;
            }

            default: {
                return `Collapsed chain · ${node.chainLength ?? 0} unary rules · Tokens ${node.range}`;
            }
        }
    }

    private inspectorDescription(node: IVisibleParseTreeNode): string {
        const source = node.source;
        switch (node.kind) {
            case "rule": {
                const parts = [
                    `Rule index ${source.ruleIndex ?? "?"}`,
                    `${source.children.length} ${source.children.length === 1 ? "child" : "children"}`,
                ];
                if (source.start) {
                    parts.push(`Starts at line ${source.start.line}, column ${source.start.offset + 1}`);
                }

                if (node.collapsed) {
                    parts.push("Children are collapsed");
                }

                if (node.hasError && node.collapsed) {
                    parts.push("Contains errors");
                }

                return parts.join(" · ");
            }

            case "terminal": {
                const symbol = source.symbol;
                if (!symbol) {
                    return node.value;
                }

                return `Token text ${JSON.stringify(symbol.text)} · Line ${symbol.line}, Column ${symbol.offset + 1}`;
            }

            case "error": {
                const message = node.errorMessage ?? node.value;
                const symbol = source.symbol;
                if (!symbol) {
                    return message;
                }

                return `${message} · Line ${symbol.line}, Column ${symbol.offset + 1}`;
            }

            default: {
                return node.chainNames?.join(" → ") ?? node.label;
            }
        }
    }

    private updateErrorSummary(): void {
        const jumpButton = document.getElementById("jumpErrorButton");
        const jumpLabel = document.getElementById("jumpErrorLabel");
        const section = document.getElementById("parseTreeErrorSection");
        const countLabel = document.getElementById("parseTreeErrorCount");
        const cards = document.getElementById("parseTreeErrorCards");
        const count = this.errorNodes.length;

        if (jumpButton && jumpLabel) {
            jumpButton.hidden = count === 0;
            jumpLabel.textContent = `${count} ${count === 1 ? "Error" : "Errors"}`;
        }

        if (section && countLabel && cards) {
            section.hidden = count === 0;
            countLabel.textContent = `${count} ${count === 1 ? "error" : "errors"}`;
            cards.replaceChildren();
            for (const error of this.errorNodes) {
                cards.appendChild(this.createErrorCard(error));
            }
        }
    }

    private createErrorCard(error: IParseTreeErrorNode): HTMLElement {
        const card = document.createElement("article");
        card.className = "inspectorCard parseTreeErrorCard";

        const header = document.createElement("div");
        header.className = "inspectorCardHeader";
        const titleGroup = document.createElement("div");
        titleGroup.className = "inspectorTitleGroup";
        const dot = document.createElement("span");
        dot.className = "inspectorDot parseTreeErrorDot";
        const title = document.createElement("h2");
        title.textContent = error.node.name;
        titleGroup.append(dot, title);
        const badge = document.createElement("span");
        badge.className = "parseTreeErrorBadge";
        badge.textContent = "ERROR";
        header.append(titleGroup, badge);

        const meta = document.createElement("p");
        meta.className = "parseTreeErrorMeta";
        meta.textContent = this.errorMeta(error);

        const message = document.createElement("p");
        message.className = "parseTreeErrorMessage";
        message.textContent = error.node.error ?? error.node.symbol?.text ?? "Syntax error";

        const footer = document.createElement("footer");
        footer.className = "parseTreeErrorActionRow";
        const button = document.createElement("button");
        button.className = "parseTreeErrorAction";
        button.type = "button";
        button.textContent = "Highlight Error Branch";
        button.addEventListener("click", () => {
            this.revealNode(String(error.node.id));
        });
        footer.appendChild(button);
        card.append(header, meta, message, footer);

        return card;
    }

    private errorMeta(error: IParseTreeErrorNode): string {
        const parts: string[] = [];
        const symbol = error.node.symbol;
        if (error.ruleName) {
            parts.push(`Rule ${error.ruleName}`);
        }

        if (symbol) {
            if (symbol.tokenIndex < 0) {
                parts.push("No Input Index");
            } else {
                parts.push(`Token ${symbol.tokenIndex}`);
            }

            parts.push(`Line ${symbol.line}, Column ${symbol.offset + 1}`);
        }

        return parts.join(" · ");
    }

    private revealNode(key: string, notify = false): void {
        if (!this.nodeMap.has(key) && this.treeRoot) {
            const path = this.findPath(this.treeRoot, key);
            if (path) {
                for (const node of path) {
                    this.collapsedIds.delete(node.id);
                }

                this.renderTree(false);
            }
        }

        if (!this.nodeMap.has(key) && this.chainsCollapsed) {
            this.chainsCollapsed = false;
            this.updateChainsButton();
            this.renderTree(false);
        }

        let selectedKey = key;
        let node = this.nodeMap.get(selectedKey);
        if (!node && this.treeRoot) {
            const path = this.findPath(this.treeRoot, key);
            if (path) {
                for (let i = path.length - 2; i >= 0; --i) {
                    const ancestorKey = String(path[i].id);
                    const ancestor = this.nodeMap.get(ancestorKey);
                    if (ancestor) {
                        selectedKey = ancestorKey;
                        node = ancestor;
                        break;
                    }
                }
            }
        }
        if (!node) {
            return;
        }

        this.selectedKey = selectedKey;
        this.updateSelection();
        this.updateInspector();
        this.centerNode(node);
        if (notify) {
            this.notifySelection(node);
        }
    }

    private findPath(root: IParseTreeNode, key: string): IParseTreeNode[] | undefined {
        if (String(root.id) === key) {
            return [root];
        }

        for (const child of root.children) {
            const path = this.findPath(child, key);
            if (path) {
                return [root, ...path];
            }
        }

        return undefined;
    }

    private centerNode(node: IVisibleParseTreeNode): void {
        const svgElement = this.svg.node();
        if (!svgElement) {
            return;
        }

        const width = svgElement.clientWidth > 0 ? svgElement.clientWidth : this.width;
        const height = svgElement.clientHeight > 0 ? svgElement.clientHeight : this.height;
        const transform = d3.zoomTransform(svgElement);
        const centerX = node.centerX * transform.k + transform.x;
        const centerY = (node.top + node.height / 2) * transform.k + transform.y;
        const margin = 80;
        if (centerX >= margin && centerX <= width - margin && centerY >= margin && centerY <= height - margin) {
            return;
        }

        const x = width / 2 - node.centerX * transform.k;
        const y = height / 2 - (node.top + node.height / 2) * transform.k;
        this.zoom.transform(this.svg, d3.zoomIdentity.translate(x, y).scale(transform.k));
    }
}
