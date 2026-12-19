/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IRRDDiagramNode, IVSCode, RRDDiagramAlignment } from "./types.js";
import type { IRRDLayoutResult, IRRDPrimitive } from "./RailroadDiagramLayout.js";
import { RailroadDiagramLayout, railroadNodeHeight } from "./RailroadDiagramLayout.js";

const svgNamespace = "http://www.w3.org/2000/svg";
const initialDiagramPadding = 40;
const fullListDiagramPadding = 24;
const minFullListDiagramHeight = 160;
const minimumInitialNodeSize = 14;
const minimumInitialScale = minimumInitialNodeSize / railroadNodeHeight;

export const maxInitialDiagramWidth = 1000;
export const maxInitialDiagramHeight = 700;

export interface IRRDDiagramTransform {
    x: number;
    y: number;
    k: number;
}

export interface IRRDRenderOptions {
    viewport?: boolean;
    stateKey?: string;
}

export interface IRRDRenderedDiagram {
    svg: SVGSVGElement;
    layout: IRRDLayoutResult;
    reset(): void;
}

interface IRRDSavedDiagram extends IRRDDiagramTransform {
    diagramWidth: number;
    diagramHeight: number;
    hostWidth: number;
}

interface IRRDRendererState {
    version: number;
    diagrams: Record<string, IRRDSavedDiagram>;
}

interface ILoadedRendererState {
    version?: number;
    diagrams?: Record<string, IRRDSavedDiagram>;
}

const rendererStateVersion = 2;

/**
 * Computes the initial zoom transform for a viewport-sized railroad diagram.
 *
 * @param viewWidth The available viewport width.
 * @param viewHeight The available viewport height.
 * @param diagramWidth The natural diagram width.
 * @param diagramHeight The natural diagram height.
 *
 * @returns The initial transform, centered where the diagram fits and clamped to the origin otherwise.
 */
export const computeInitialDiagramTransform = (viewWidth: number, viewHeight: number, diagramWidth: number,
    diagramHeight: number): IRRDDiagramTransform => {
    const availableWidth = Math.max(1, viewWidth - initialDiagramPadding * 2);
    const availableHeight = Math.max(1, viewHeight - initialDiagramPadding * 2);
    const scale = Math.max(
        minimumInitialScale,
        Math.min(
            1,
            maxInitialDiagramWidth / diagramWidth,
            maxInitialDiagramHeight / diagramHeight,
            availableWidth / diagramWidth,
            availableHeight / diagramHeight,
        ),
    );

    return {
        x: Math.max(0, (viewWidth - diagramWidth * scale) / 2),
        y: Math.max(0, (viewHeight - diagramHeight * scale) / 2),
        k: scale,
    };
};

export interface IRRDInlineDiagramLayout {
    height: number;
    transform: IRRDDiagramTransform;
}

/**
 * Computes the host height and initial transform for a diagram displayed in the full diagram list.
 *
 * @param hostWidth The available host width.
 * @param diagramWidth The natural diagram width.
 * @param diagramHeight The natural diagram height.
 *
 * @returns The required host height and initial transform.
 */
export const computeInlineDiagramLayout = (hostWidth: number, diagramWidth: number,
    diagramHeight: number): IRRDInlineDiagramLayout => {
    const scale = Math.max(
        minimumInitialScale,
        Math.min(
            1,
            maxInitialDiagramWidth / diagramWidth,
            maxInitialDiagramHeight / diagramHeight,
            hostWidth / diagramWidth,
        ),
    );
    const displayHeight = diagramHeight * scale;
    const height = Math.max(minFullListDiagramHeight, displayHeight + fullListDiagramPadding * 2);

    return {
        height,
        transform: {
            x: Math.max(0, (hostWidth - diagramWidth * scale) / 2),
            y: (height - displayHeight) / 2,
            k: scale,
        },
    };
};

export class RailroadDiagramRenderer {

    private state: IRRDRendererState;

    public constructor(private vscode: IVSCode) {
        const state = this.vscode.getState<ILoadedRendererState | undefined>();
        this.state = state?.version === rendererStateVersion && state.diagrams
            ? { version: rendererStateVersion, diagrams: state.diagrams }
            : { version: rendererStateVersion, diagrams: {} };
    }

    public render(container: HTMLElement, diagram: IRRDDiagramNode, alignment: RRDDiagramAlignment,
        options: IRRDRenderOptions = {}): IRRDRenderedDiagram {
        const layout = RailroadDiagramLayout.layoutRailroadDiagram(diagram, alignment);
        const viewport = options.viewport === true;
        let viewWidth = Math.max(1, container.clientWidth || (viewport ? window.innerWidth : maxInitialDiagramWidth));
        const savedState = options.stateKey ? this.state.diagrams[options.stateKey] : undefined;
        const savedTransform = savedState
            && Math.abs(savedState.diagramWidth - layout.width) <= 0.5
            && Math.abs(savedState.diagramHeight - layout.height) <= 0.5
            && Math.abs(savedState.hostWidth - viewWidth) <= 0.5
            ? savedState
            : undefined;

        let viewHeight = viewport
            ? Math.max(1, container.clientHeight || window.innerHeight)
            : 0;
        let initialPosition: IRRDDiagramTransform;
        if (viewport) {
            initialPosition = savedTransform
                ?? computeInitialDiagramTransform(viewWidth, viewHeight, layout.width, layout.height);
        } else {
            if (savedTransform) {
                viewHeight = Math.max(minFullListDiagramHeight,
                    layout.height * savedTransform.k + fullListDiagramPadding * 2);
                initialPosition = savedTransform;
            } else {
                const inlineLayout = computeInlineDiagramLayout(viewWidth, layout.width, layout.height);
                viewHeight = inlineLayout.height;
                initialPosition = inlineLayout.transform;
            }

            container.style.height = `${viewHeight}px`;
        }

        const svg = document.createElementNS(svgNamespace, "svg");
        svg.setAttribute("class", "railroad-diagram graphSvg");
        svg.setAttribute("xmlns", svgNamespace);
        svg.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
        svg.setAttribute("width", viewWidth.toString());
        svg.setAttribute("height", viewHeight.toString());
        svg.setAttribute("viewBox", `0 0 ${viewWidth} ${viewHeight}`);

        const setViewportSize = (width: number, height: number): void => {
            viewWidth = width;
            viewHeight = height;
            svg.setAttribute("width", width.toString());
            svg.setAttribute("height", height.toString());
            svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        };

        const zoomGroup = document.createElementNS(svgNamespace, "g");
        const contentGroup = document.createElementNS(svgNamespace, "g");
        contentGroup.setAttribute("transform", "translate(.5 .5)");
        for (const primitive of layout.primitives) {
            this.appendPrimitive(contentGroup, primitive);
        }

        zoomGroup.appendChild(contentGroup);
        svg.appendChild(zoomGroup);
        container.appendChild(svg);

        const initialTransform = d3.zoomIdentity.translate(initialPosition.x, initialPosition.y)
            .scale(initialPosition.k);
        const zoomLayer = d3.select<SVGGElement, unknown>(zoomGroup);
        let initializing = true;
        const minScale = Math.max(0.001, Math.min(0.15, initialTransform.k * 0.5));
        const zoom = d3.zoom<SVGSVGElement, unknown>()
            .scaleExtent([minScale, 3]);
        if (!viewport) {
            // In the diagram list, a plain mouse wheel must scroll the list; zooming an inline diagram requires
            // holding a modifier key.
            zoom.filter((event: Event) => {
                if (event instanceof WheelEvent) {
                    return event.ctrlKey || event.metaKey;
                }

                return !(event instanceof MouseEvent) || event.button === 0;
            });
        }

        zoom.on("zoom", (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
            zoomLayer.attr("transform", event.transform.toString());
            if (!initializing) {
                if (!viewport) {
                    const height = Math.max(minFullListDiagramHeight,
                        layout.height * event.transform.k + fullListDiagramPadding * 2);
                    if (Math.abs(height - viewHeight) > 0.5) {
                        container.style.height = `${height}px`;
                        setViewportSize(viewWidth, height);
                    }
                }

                if (options.stateKey) {
                    this.state.diagrams[options.stateKey] = {
                        x: event.transform.x,
                        y: event.transform.y,
                        k: event.transform.k,
                        diagramWidth: layout.width,
                        diagramHeight: layout.height,
                        hostWidth: viewWidth,
                    };
                    this.vscode.setState(this.state);
                }
            }
        });

        const selection = d3.select<SVGSVGElement, unknown>(svg)
            .call(zoom)
            .on("dblclick.zoom", null);
        zoom.transform(selection, initialTransform);
        initializing = false;

        const reset = (): void => {
            initializing = true;
            if (options.stateKey) {
                Reflect.deleteProperty(this.state.diagrams, options.stateKey);
                this.vscode.setState(this.state);
            }

            let transform: IRRDDiagramTransform;
            if (viewport) {
                const width = Math.max(1, container.clientWidth || window.innerWidth);
                const height = Math.max(1, container.clientHeight || window.innerHeight);
                setViewportSize(width, height);
                transform = computeInitialDiagramTransform(width, height, layout.width, layout.height);
            } else {
                const width = Math.max(1, container.clientWidth || maxInitialDiagramWidth);
                const inlineLayout = computeInlineDiagramLayout(width, layout.width, layout.height);
                container.style.height = `${inlineLayout.height}px`;
                setViewportSize(width, inlineLayout.height);
                transform = inlineLayout.transform;
            }

            const minScale = Math.max(0.001, Math.min(0.15, transform.k * 0.5));
            zoom.scaleExtent([minScale, 3]);
            zoom.transform(selection, d3.zoomIdentity.translate(transform.x, transform.y).scale(transform.k));
            initializing = false;
        };

        return { svg, layout, reset };
    }

    private appendPrimitive(parent: Element, primitive: IRRDPrimitive): void {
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

            case "text": {
                const text = document.createElementNS(svgNamespace, "text");
                text.setAttribute("x", primitive.x.toString());
                text.setAttribute("y", primitive.y.toString());
                if (primitive.className) {
                    text.setAttribute("class", primitive.className);
                }

                text.textContent = primitive.text;
                parent.appendChild(text);

                break;
            }

            case "group": {
                const group = document.createElementNS(svgNamespace, "g");
                if (primitive.className) {
                    group.setAttribute("class", primitive.className);
                }

                for (const child of primitive.children) {
                    this.appendPrimitive(group, child);
                }

                parent.appendChild(group);

                break;
            }
        }
    }
}
