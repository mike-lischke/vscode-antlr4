/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import {
    computeInitialDiagramTransform, computeInlineDiagramLayout,
} from "../../src/webview-scripts/RailroadDiagramRenderer.js";

describe("Railroad Diagram Renderer", () => {
    it("keeps small diagrams at their natural size and centers them", () => {
        expect(computeInitialDiagramTransform(1200, 800, 300, 100)).toEqual({
            x: 450,
            y: 350,
            k: 1,
        });
    });

    it("caps wide diagrams at the maximum initial width", () => {
        expect(computeInitialDiagramTransform(1200, 800, 4000, 500)).toEqual({
            x: 100,
            y: 337.5,
            k: 0.25,
        });
    });

    it("caps tall diagrams at the maximum initial height", () => {
        expect(computeInitialDiagramTransform(1200, 800, 400, 2000)).toEqual({
            x: 530,
            y: 50,
            k: 0.35,
        });
    });

    it("fits into a smaller viewport with padding", () => {
        expect(computeInitialDiagramTransform(500, 400, 1000, 500)).toEqual({
            x: 40,
            y: 95,
            k: 0.42,
        });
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

    it("sizes inline diagram hosts from the diagram dimensions", () => {
        expect(computeInlineDiagramLayout(1000, 2000, 500)).toEqual({
            height: 298,
            transform: {
                x: 0,
                y: 24,
                k: 0.5,
            },
        });
    });
});
