/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IVSCode } from "./types.js";

declare const acquireVsCodeApi: () => IVSCode;

export const vscode = acquireVsCodeApi();

/** These values directly correspond to the settings section names containing a "saveDir" entry. */
export type GraphType = "rrd" | "atn" | "parse-tree";

export class GraphExport {
    /**
     * Triggers the SVG export for a single graph (the first one found).
     *
     * @param type The type of the graph.
     * @param name A name for that graph.
     * @param svgElement An optional prepared SVG element to export instead of the first graph found.
     */
    public exportToSVG(type: GraphType, name: string, svgElement?: SVGSVGElement): void {
        // Saving the SVG is delegated to the extension to allow asking the user for a target file.
        const candidates = document.querySelectorAll<SVGSVGElement>("svg");
        const svg = svgElement ?? document.querySelector<SVGSVGElement>("svg.graphSvg")
            ?? (candidates.length > 0 ? candidates[0] : null);
        if (!svg) {
            return;
        }

        const args = {
            command: "saveSVG",
            name,
            type,
            svg: svg.outerHTML,
        };

        vscode.postMessage(args);
    }

    /**
     * Triggers the SVG export all graphs in the current document.
     *
     * @param type The type of the graph.
     */
    public exportToSVGFiles(type: GraphType): void {
        const container = document.querySelectorAll("#container")[0];
        const entries = container.querySelectorAll<HTMLElement>(".rrdEntry");

        const data: Record<string, string> = {};
        entries.forEach((element) => {
            const name = element.querySelector("h3")?.textContent;
            const svg = element.querySelector("svg.graphSvg");
            if (name && svg && element.style.display !== "none") {
                data[name] = svg.outerHTML;
            }
        });

        vscode.postMessage({
            command: "saveSVGList",
            type,
            data,
        });
    }

    /**
     * Triggers the HTML export for a graph.
     *
     * @param type The type of the graph.
     * @param name A name for that graph.
     */
    public exportToHTML(type: GraphType, name: string): void {
        // When exporting the HTML content we have to remove our scripts (e.g. to avoid running image
        // generation again which happened already in vscode) and other internal elements.
        // Additionally we have to make all style sheet references relative.
        // That requires a deep copy of the entire DOM to avoid messing with the webview display.
        try {
            const workDocument = document.cloneNode(true) as Document;
            workDocument.querySelectorAll("script").forEach((e) => {
                e.parentNode?.removeChild(e);
            });

            workDocument.querySelectorAll(".header").forEach((e) => {
                e.parentNode?.removeChild(e);
            });

            workDocument.querySelectorAll(".rrdResetButton").forEach((e) => {
                e.parentNode?.removeChild(e);
            });

            workDocument.querySelectorAll(".rrdMinimapViewport").forEach((e) => {
                e.parentNode?.removeChild(e);
            });

            // The exported page has no viewport rectangle, so the minimap shows its entries from the top and
            // can be scrolled independently.
            workDocument.querySelectorAll<HTMLElement>(".rrdMinimapContent").forEach((e) => {
                e.style.transform = "";
            });

            workDocument.querySelectorAll("link").forEach((e) => {
                e.href = e.href.replace(/^.*[\\/]/, "");
            });

            // Exported pages use local stylesheet copies and fragment links, so the webview base URL must not
            // leak into them. The class also compensates for the removed graph header.
            workDocument.querySelectorAll("base").forEach((e) => {
                e.parentNode?.removeChild(e);
            });
            workDocument.body.classList.add("graphExport");

            const html = workDocument.querySelectorAll("html")[0];
            const args = { command: "saveHTML", name, type, html: html.outerHTML };

            vscode.postMessage(args);
        } catch (error) {
            vscode.postMessage({ command: "alert", text: "JS Error: " + String(error) });
        }
    }
}
