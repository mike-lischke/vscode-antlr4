/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import type { IRailroadMinimapAnchor } from "../../src/webview-scripts/RailroadMinimap.js";
import { RailroadMinimap } from "../../src/webview-scripts/RailroadMinimap.js";

const fittingAnchors: IRailroadMinimapAnchor[] = [
    { mainTop: 0, mainBottom: 1000, overviewTop: 0, overviewBottom: 400 },
];

const scrollingAnchors: IRailroadMinimapAnchor[] = [
    { mainTop: 0, mainBottom: 16000, overviewTop: 0, overviewBottom: 800 },
];

const longListAnchors: IRailroadMinimapAnchor[] = [
    { mainTop: 0, mainBottom: 100000, overviewTop: 0, overviewBottom: 1000 },
];

const unevenAnchors: IRailroadMinimapAnchor[] = [
    { mainTop: 0, mainBottom: 1000, overviewTop: 0, overviewBottom: 100 },
    { mainTop: 1020, mainBottom: 1120, overviewTop: 102, overviewBottom: 202 },
];

describe("Railroad Minimap", () => {
    it("fits wide diagrams into the preview width", () => {
        expect(RailroadMinimap.computePreviewMetrics(1000, 200, 168, 56)).toEqual({
            scale: 0.16,
            width: 160,
            height: 40,
            offsetX: 4,
            offsetY: 4,
        });
    });

    it("fits tall diagrams into the maximum preview height", () => {
        const metrics = RailroadMinimap.computePreviewMetrics(200, 500, 168, 56);
        expect(metrics.scale).toBeCloseTo(0.096);
        expect(metrics.width).toBeCloseTo(19.2);
        expect(metrics.height).toBe(56);
        expect(metrics.offsetX).toBeCloseTo(74.4);
        expect(metrics.offsetY).toBe(4);
    });

    it("keeps very small diagrams at their natural scale", () => {
        expect(RailroadMinimap.computePreviewMetrics(100, 20, 168, 56)).toEqual({
            scale: 1,
            width: 100,
            height: 28,
            offsetX: 34,
            offsetY: 4,
        });
    });

    it("maps scroll positions through the rule entries", () => {
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 0)).toBe(0);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 500)).toBe(50);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 1000)).toBe(100);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 1010)).toBe(101);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 1070)).toBe(152);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 1130)).toBe(202);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, 2000)).toBe(202);
        expect(RailroadMinimap.mapScrollToOverview(unevenAnchors, 1140, 202, -50)).toBe(0);
    });

    it("positions the viewport rectangle over the visible overview content", () => {
        expect(RailroadMinimap.computeViewportMetrics(fittingAnchors, 1000, 500, 0, 400, 800)).toEqual({
            top: 0,
            height: 200,
            scrollOffset: 0,
            maxTravel: 200,
        });
        expect(RailroadMinimap.computeViewportMetrics(fittingAnchors, 1000, 500, 250, 400, 800)).toEqual({
            top: 100,
            height: 200,
            scrollOffset: 0,
            maxTravel: 200,
        });
        expect(RailroadMinimap.computeViewportMetrics(fittingAnchors, 1000, 500, 500, 400, 800)).toEqual({
            top: 200,
            height: 200,
            scrollOffset: 0,
            maxTravel: 200,
        });
        expect(RailroadMinimap.computeViewportMetrics(unevenAnchors, 1140, 570, 500, 202, 800)).toEqual({
            top: 50,
            height: 101,
            scrollOffset: 0,
            maxTravel: 101,
        });
    });

    it("keeps the viewport rectangle size constant while scrolling", () => {
        const start = RailroadMinimap.computeViewportMetrics(unevenAnchors, 1140, 570, 0, 202, 800);
        const middle = RailroadMinimap.computeViewportMetrics(unevenAnchors, 1140, 570, 250, 202, 800);
        const end = RailroadMinimap.computeViewportMetrics(unevenAnchors, 1140, 570, 570, 202, 800);

        expect(start).toEqual({ top: 0, height: 101, scrollOffset: 0, maxTravel: 101 });
        expect(middle.height).toBe(101);
        expect(middle.top).toBeCloseTo(25);
        expect(middle.scrollOffset).toBe(0);
        expect(middle.maxTravel).toBe(101);
        expect(end.height).toBe(101);
        expect(end.top).toBeCloseTo(57);
        expect(end.scrollOffset).toBe(0);
        expect(end.maxTravel).toBe(101);
    });

    it("scrolls the overview content in sync with the diagram list", () => {
        expect(RailroadMinimap.computeViewportMetrics(scrollingAnchors, 16000, 1000, 0, 800, 400)).toEqual({
            top: 0,
            height: 50,
            scrollOffset: 0,
            maxTravel: 350,
        });
        expect(RailroadMinimap.computeViewportMetrics(scrollingAnchors, 16000, 1000, 7500, 800, 400)).toEqual({
            top: 175,
            height: 50,
            scrollOffset: 200,
            maxTravel: 350,
        });
        expect(RailroadMinimap.computeViewportMetrics(scrollingAnchors, 16000, 1000, 15000, 800, 400)).toEqual({
            top: 350,
            height: 50,
            scrollOffset: 400,
            maxTravel: 350,
        });
    });

    it("keeps a minimum viewport height for very long lists", () => {
        expect(RailroadMinimap.computeViewportMetrics(longListAnchors, 100000, 500, 0, 1000, 400)).toEqual({
            top: 0,
            height: 24,
            scrollOffset: 0,
            maxTravel: 376,
        });

        const middle = RailroadMinimap.computeViewportMetrics(longListAnchors, 100000, 500, 49750, 1000, 400);
        expect(middle.height).toBe(24);
        expect(middle.top).toBeCloseTo(188);
        expect(middle.scrollOffset).toBeCloseTo(309.5);
        expect(middle.maxTravel).toBe(376);

        expect(RailroadMinimap.computeViewportMetrics(longListAnchors, 100000, 500, 99500, 1000, 400)).toEqual({
            top: 376,
            height: 24,
            scrollOffset: 600,
            maxTravel: 376,
        });
    });

    it("returns an empty viewport when the overview is not laid out", () => {
        expect(RailroadMinimap.computeViewportMetrics([], 1000, 500, 250, 400, 800)).toEqual({
            top: 0,
            height: 0,
            scrollOffset: 0,
            maxTravel: 0,
        });
        expect(RailroadMinimap.computeViewportMetrics(fittingAnchors, 1000, 500, 250, 0, 800)).toEqual({
            top: 0,
            height: 0,
            scrollOffset: 0,
            maxTravel: 0,
        });
    });
});
