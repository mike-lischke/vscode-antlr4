/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { railroadNodeHeight } from "../../src/webview-scripts/RailroadDiagramLayout.js";
import {
    computeInitialDiagramTransform, computeInlineDiagramLayout,
} from "../../src/webview-scripts/RailroadDiagramRenderer.js";

const minimumScale = 14 / railroadNodeHeight;

describe("Railroad Diagram Renderer", () => {
    it("keeps small diagrams at their natural size and centers them", () => {
        expect(computeInitialDiagramTransform(1200, 800, 300, 100)).toEqual({
            x: 450,
            y: 350,
            k: 1,
        });
    });

    it("keeps nodes at the minimum size for wide diagrams", () => {
        const transform = computeInitialDiagramTransform(1200, 800, 4000, 500);
        expect(transform.k).toBeCloseTo(minimumScale);
        expect(transform.x).toBe(0);
        expect(transform.y).toBeCloseTo(2650 / 11);
    });

    it("keeps nodes at the minimum size for tall diagrams", () => {
        const transform = computeInitialDiagramTransform(1200, 800, 400, 2000);
        expect(transform.k).toBeCloseTo(minimumScale);
        expect(transform.x).toBeCloseTo(5200 / 11);
        expect(transform.y).toBe(0);
    });

    it("keeps nodes at the minimum size in a smaller viewport", () => {
        const transform = computeInitialDiagramTransform(500, 400, 1000, 500);
        expect(transform.k).toBeCloseTo(minimumScale);
        expect(transform.x).toBe(0);
        expect(transform.y).toBeCloseTo(450 / 11);
    });

    it("allocates at least the minimum height for small inline diagrams", () => {
        expect(computeInlineDiagramLayout(1000, 300, 100)).toEqual({
            height: 160,
            transform: {
                x: 350,
                y: 30,
                k: 1,
            },
        });
    });

    it("grows inline diagram hosts when nodes would become too small", () => {
        const layout = computeInlineDiagramLayout(1000, 2000, 500);
        expect(layout.height).toBeCloseTo(4028 / 11);
        expect(layout.transform.x).toBe(0);
        expect(layout.transform.y).toBe(24);
        expect(layout.transform.k).toBeCloseTo(minimumScale);
    });
});
