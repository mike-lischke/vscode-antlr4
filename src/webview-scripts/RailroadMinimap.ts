/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IRRDLayoutResult, IRRDPrimitive } from "./RailroadDiagramLayout.js";

const svgNamespace = "http://www.w3.org/2000/svg";
const minimapPreviewWidth = 132;
const minimapMaxPreviewHeight = 48;
const minimapPreviewPadding = 4;
const minimapMinViewportHeight = 24;
const wheelLineHeight = 16;

export interface IRailroadMinimapItem {
    name: string;
    layout: IRRDLayoutResult;
    target: HTMLElement;
}

export interface IRailroadMinimapPreviewMetrics {
    scale: number;
    width: number;
    height: number;
    offsetX: number;
    offsetY: number;
}

export interface IRailroadMinimapViewportMetrics {
    top: number;
    height: number;
    scrollOffset: number;
    maxTravel: number;
}

/**
 * Connects a rule section in the diagram list with its corresponding minimap entry.
 */
export interface IRailroadMinimapAnchor {
    mainTop: number;
    mainBottom: number;
    overviewTop: number;
    overviewBottom: number;
}

interface IRailroadMinimapEntry {
    name: string;
    element: HTMLAnchorElement;
    target: HTMLElement;
}

/**
 * Renders a navigable overview of all railroad diagrams in the full-list view, with a viewport rectangle that
 * mirrors the scroll position of the diagram list.
 */
export class RailroadMinimap {
    private readonly content: HTMLDivElement;
    private readonly viewport: HTMLDivElement;
    private readonly entries: IRailroadMinimapEntry[] = [];
    private readonly resizeObserver: ResizeObserver;
    private anchors: IRailroadMinimapAnchor[] = [];
    private overviewContentHeight = 0;
    private maxViewportTravel = 0;
    private dragging = false;
    private dragStartY = 0;
    private dragStartScrollTop = 0;
    private dragMaxTravel = 0;

    public constructor(private container: HTMLElement, private scrollHost: HTMLElement,
        items: IRailroadMinimapItem[]) {
        this.content = document.createElement("div");
        this.content.className = "rrdMinimapContent";
        this.container.appendChild(this.content);

        for (const item of items) {
            const element = document.createElement("a");
            element.className = "rrdMinimapEntry";
            element.href = item.target.id ? `#${item.target.id}` : "#";
            element.title = item.name;
            element.setAttribute("aria-label", item.name);
            element.dataset.rule = item.name;
            element.appendChild(this.createPreview(item.layout));

            element.addEventListener("click", (event) => {
                event.preventDefault();
                this.scrollTo(item.target);
            });

            this.content.appendChild(element);
            this.entries.push({ name: item.name, element, target: item.target });
        }

        this.viewport = document.createElement("div");
        this.viewport.className = "rrdMinimapViewport";
        this.viewport.addEventListener("pointerdown", (event) => {
            this.onViewportPointerDown(event);
        });
        this.viewport.addEventListener("pointermove", (event) => {
            this.onViewportPointerMove(event);
        });
        this.viewport.addEventListener("pointerup", () => {
            this.endDrag();
        });
        this.viewport.addEventListener("pointercancel", () => {
            this.endDrag();
        });
        this.viewport.addEventListener("lostpointercapture", () => {
            this.endDrag();
        });
        this.container.appendChild(this.viewport);

        this.container.addEventListener("wheel", (event) => {
            this.onWheel(event);
        }, { passive: false });
        this.scrollHost.addEventListener("scroll", () => {
            this.updateViewport();
        }, { passive: true });

        // Track container, scroll host and diagram sizes so the overview mapping and the viewport rectangle
        // stay in sync with layout changes (resizing, filtering, diagram zooming).
        this.resizeObserver = new ResizeObserver(() => {
            this.updateLayout();
        });
        this.resizeObserver.observe(this.container);
        this.resizeObserver.observe(this.scrollHost);
        for (const item of items) {
            this.resizeObserver.observe(item.target);
        }

        this.updateLayout();
    }

    /**
     * Computes the scaling and offsets for a miniature diagram preview.
     *
     * @param layoutWidth The natural diagram width.
     * @param layoutHeight The natural diagram height.
     * @param previewWidth The available preview width.
     * @param maxPreviewHeight The maximum preview height.
     *
     * @returns The scale and placement metrics for the preview.
     */
    public static computePreviewMetrics(layoutWidth: number, layoutHeight: number, previewWidth: number,
        maxPreviewHeight: number): IRailroadMinimapPreviewMetrics {
        const width = Math.max(1, layoutWidth);
        const height = Math.max(1, layoutHeight);
        const availableWidth = Math.max(1, previewWidth - minimapPreviewPadding * 2);
        const availableHeight = Math.max(1, maxPreviewHeight - minimapPreviewPadding * 2);
        const scale = Math.min(1, availableWidth / width, availableHeight / height);
        const scaledWidth = Math.max(1, width * scale);
        const scaledHeight = Math.max(1, height * scale);
        const previewHeight = Math.max(12, Math.min(maxPreviewHeight, scaledHeight + minimapPreviewPadding * 2));

        return {
            scale,
            width: scaledWidth,
            height: previewHeight,
            offsetX: (previewWidth - scaledWidth) / 2,
            offsetY: (previewHeight - scaledHeight) / 2,
        };
    }

    /**
     * Maps a scroll position of the diagram list to the corresponding position in the minimap overview.
     *
     * @param anchors The mapping anchors connecting rule sections with minimap entries.
     * @param scrollContentHeight The total scrollable height of the diagram list.
     * @param overviewContentHeight The total height of the unscaled minimap overview.
     * @param y The position in the diagram list's scroll content.
     *
     * @returns The corresponding position in the minimap overview.
     */
    public static mapScrollToOverview(anchors: IRailroadMinimapAnchor[], scrollContentHeight: number,
        overviewContentHeight: number, y: number): number {
        if (anchors.length === 0) {
            return 0;
        }

        const position = Math.max(0, Math.min(scrollContentHeight, y));
        let previousMainBottom = 0;
        let previousOverviewBottom = 0;
        for (const anchor of anchors) {
            if (position < anchor.mainTop) {
                return RailroadMinimap.interpolate(position, previousMainBottom, anchor.mainTop,
                    previousOverviewBottom, anchor.overviewTop);
            }

            if (position <= anchor.mainBottom) {
                return RailroadMinimap.interpolate(position, anchor.mainTop, anchor.mainBottom,
                    anchor.overviewTop, anchor.overviewBottom);
            }

            previousMainBottom = anchor.mainBottom;
            previousOverviewBottom = anchor.overviewBottom;
        }

        return RailroadMinimap.interpolate(position, previousMainBottom, scrollContentHeight,
            previousOverviewBottom, overviewContentHeight);
    }

    /**
     * Computes the position and size of the minimap viewport rectangle and the overview scroll offset for a
     * scroll position of the diagram list.
     *
     * @param anchors The mapping anchors connecting rule sections with minimap entries.
     * @param scrollContentHeight The total scrollable height of the diagram list.
     * @param visibleHeight The visible height of the diagram list.
     * @param scrollTop The current scroll offset of the diagram list.
     * @param overviewContentHeight The total height of the unscaled minimap overview.
     * @param windowHeight The visible height of the minimap.
     *
     * @returns The viewport rectangle metrics.
     */
    public static computeViewportMetrics(anchors: IRailroadMinimapAnchor[], scrollContentHeight: number,
        visibleHeight: number, scrollTop: number, overviewContentHeight: number,
        windowHeight: number): IRailroadMinimapViewportMetrics {
        if (anchors.length === 0 || overviewContentHeight <= 0 || windowHeight <= 0) {
            return { top: 0, height: 0, scrollOffset: 0, maxTravel: 0 };
        }

        const contentHeight = Math.max(1, scrollContentHeight);
        const visible = Math.min(contentHeight, Math.max(1, visibleHeight));
        const maxScroll = Math.max(0, contentHeight - visible);
        const clampedScrollTop = Math.min(maxScroll, Math.max(0, scrollTop));
        const progress = maxScroll > 0 ? clampedScrollTop / maxScroll : 0;

        const overviewTop = RailroadMinimap.mapScrollToOverview(anchors, contentHeight,
            overviewContentHeight, clampedScrollTop);

        // The viewport rectangle keeps a constant size while scrolling; using the visible fraction of the
        // whole list avoids a rectangle that grows and shrinks with varying rule heights.
        const displayHeight = Math.min(windowHeight, overviewContentHeight);
        const height = Math.min(displayHeight, Math.max(minimapMinViewportHeight,
            (visible / contentHeight) * overviewContentHeight));
        const maxTravel = Math.max(0, displayHeight - height);
        const desiredTop = progress * maxTravel;
        const maxScrollOffset = Math.max(0, overviewContentHeight - windowHeight);
        const scrollOffset = Math.max(0, Math.min(maxScrollOffset, overviewTop - desiredTop));
        const top = Math.max(0, Math.min(maxTravel, overviewTop - scrollOffset));

        return { top, height, scrollOffset, maxTravel };
    }

    private static interpolate(value: number, rangeStart: number, rangeEnd: number, mapStart: number,
        mapEnd: number): number {
        if (rangeEnd <= rangeStart) {
            return mapEnd;
        }

        const ratio = (value - rangeStart) / (rangeEnd - rangeStart);

        return mapStart + ratio * (mapEnd - mapStart);
    }

    /**
     * Replaces the preview of a rule after its diagram layout changed, for example through in-place expansion.
     *
     * @param name The rule name identifying the minimap entry.
     * @param layout The new diagram layout.
     */
    public updateItemLayout(name: string, layout: IRRDLayoutResult): void {
        const entry = this.entries.find((candidate) => {
            return candidate.name === name;
        });
        if (!entry) {
            return;
        }

        const preview = entry.element.querySelector<SVGSVGElement>(".rrdMinimapPreview");
        if (preview) {
            preview.replaceWith(this.createPreview(layout));
            this.updateLayout();
        }
    }

    /**
     * Applies a filter to the minimap entries.
     *
     * @param regex The filter expression matched against rule names.
     */
    public applyFilter(regex: RegExp): void {
        for (const entry of this.entries) {
            entry.element.style.display = regex.test(entry.name) ? "" : "none";
        }

        this.updateLayout();
    }

    /**
     * Recomputes the mapping between the diagram list and the minimap entries.
     */
    public updateLayout(): void {
        const hostRect = this.scrollHost.getBoundingClientRect();
        const scrollTop = this.scrollHost.scrollTop;
        const anchors: IRailroadMinimapAnchor[] = [];

        for (const entry of this.entries) {
            if (entry.element.style.display === "none") {
                continue;
            }

            const targetRect = entry.target.getBoundingClientRect();
            anchors.push({
                mainTop: targetRect.top - hostRect.top + scrollTop,
                mainBottom: targetRect.bottom - hostRect.top + scrollTop,
                overviewTop: entry.element.offsetTop,
                overviewBottom: entry.element.offsetTop + entry.element.offsetHeight,
            });
        }

        this.anchors = anchors;
        this.overviewContentHeight = this.content.scrollHeight;
        this.updateViewport();
    }

    /**
     * Updates the viewport rectangle and the overview scroll offset to reflect the current scroll position of the
     * diagram list.
     */
    public updateViewport(): void {
        const metrics = RailroadMinimap.computeViewportMetrics(this.anchors, this.scrollHost.scrollHeight,
            this.scrollHost.clientHeight, this.scrollHost.scrollTop, this.overviewContentHeight,
            this.container.clientHeight);

        this.maxViewportTravel = metrics.maxTravel;
        this.viewport.style.display = metrics.height > 0 ? "" : "none";
        this.viewport.style.top = `${metrics.top}px`;
        this.viewport.style.height = `${metrics.height}px`;
        this.content.style.transform = metrics.scrollOffset > 0
            ? `translateY(${-metrics.scrollOffset}px)`
            : "";
    }

    private onViewportPointerDown(event: PointerEvent): void {
        if (event.button !== 0) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        this.dragging = true;
        this.dragStartY = event.clientY;
        this.dragStartScrollTop = this.scrollHost.scrollTop;
        this.dragMaxTravel = this.maxViewportTravel;
        this.viewport.classList.add("dragging");
        this.viewport.setPointerCapture(event.pointerId);
    }

    private onViewportPointerMove(event: PointerEvent): void {
        if (!this.dragging) {
            return;
        }

        const maxScroll = this.scrollHost.scrollHeight - this.scrollHost.clientHeight;
        if (maxScroll <= 0 || this.dragMaxTravel <= 0) {
            return;
        }

        const deltaY = event.clientY - this.dragStartY;
        this.scrollHost.scrollTop = this.dragStartScrollTop + deltaY * (maxScroll / this.dragMaxTravel);
        this.updateViewport();
    }

    private endDrag(): void {
        if (!this.dragging) {
            return;
        }

        this.dragging = false;
        this.viewport.classList.remove("dragging");
    }

    private onWheel(event: WheelEvent): void {
        event.preventDefault();

        let delta = event.deltaY;
        if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
            delta *= wheelLineHeight;
        } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
            delta *= this.scrollHost.clientHeight;
        }

        this.scrollHost.scrollTop += delta;
        this.updateViewport();
    }

    private scrollTo(target: HTMLElement): void {
        const hostRect = this.scrollHost.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const top = this.scrollHost.scrollTop + targetRect.top - hostRect.top;
        this.scrollHost.scrollTo({ top: Math.max(0, top - 8), behavior: "smooth" });
    }

    private createPreview(layout: IRRDLayoutResult): SVGSVGElement {
        const metrics = RailroadMinimap.computePreviewMetrics(layout.width, layout.height, minimapPreviewWidth,
            minimapMaxPreviewHeight);
        const svg = document.createElementNS(svgNamespace, "svg");
        svg.setAttribute("class", "rrdMinimapPreview");
        svg.setAttribute("width", minimapPreviewWidth.toString());
        svg.setAttribute("height", metrics.height.toString());
        svg.setAttribute("viewBox", `0 0 ${minimapPreviewWidth} ${metrics.height}`);
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");

        const group = document.createElementNS(svgNamespace, "g");
        group.setAttribute("transform", `translate(${metrics.offsetX} ${metrics.offsetY}) scale(${metrics.scale})`);
        for (const primitive of layout.primitives) {
            this.appendPreviewPrimitive(group, primitive);
        }

        svg.appendChild(group);

        return svg;
    }

    private appendPreviewPrimitive(parent: Element, primitive: IRRDPrimitive): void {
        switch (primitive.type) {
            case "path": {
                const path = document.createElementNS(svgNamespace, "path");
                path.setAttribute("d", primitive.d);
                parent.appendChild(path);

                break;
            }

            case "rect": {
                const rect = document.createElementNS(svgNamespace, "rect");
                rect.setAttribute("x", primitive.x.toString());
                rect.setAttribute("y", primitive.y.toString());
                rect.setAttribute("width", primitive.width.toString());
                rect.setAttribute("height", primitive.height.toString());
                if (primitive.rx !== undefined) {
                    rect.setAttribute("rx", primitive.rx.toString());
                    rect.setAttribute("ry", (primitive.ry ?? primitive.rx).toString());
                }

                parent.appendChild(rect);

                break;
            }

            case "group": {
                const group = document.createElementNS(svgNamespace, "g");
                if (primitive.className) {
                    group.setAttribute("class", primitive.className);
                }

                for (const child of primitive.children) {
                    this.appendPreviewPrimitive(group, child);
                }

                parent.appendChild(group);

                break;
            }

            case "text": {
                // Text is intentionally omitted to keep previews light; the entry tooltip identifies the rule.
                break;
            }
        }
    }
}
