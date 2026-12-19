/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { ParseTreeRenderer } from "../../src/webview-scripts/ParseTreeRenderer.js";

describe("ParseTreeRenderer", () => {
    it("Fits the complete tree bounds into the viewport", () => {
        const transform = ParseTreeRenderer.computeTransform(800, 600, {
            minX: -100,
            minY: 0,
            maxX: 300,
            maxY: 2000,
        }, 0.75);

        expect(transform.k).toBeCloseTo(0.26);
        expect(transform.y + 0 * transform.k).toBeGreaterThanOrEqual(40);
        expect(transform.y + 2000 * transform.k).toBeLessThanOrEqual(560);
        expect(transform.x + -100 * transform.k).toBeGreaterThanOrEqual(40);
        expect(transform.x + 300 * transform.k).toBeLessThanOrEqual(760);
    });

    it("Caps the scale for small trees and centers them", () => {
        const transform = ParseTreeRenderer.computeTransform(800, 600, {
            minX: 0,
            minY: 0,
            maxX: 100,
            maxY: 100,
        }, 0.75);

        expect(transform.k).toBe(0.75);
        expect(transform.x).toBeCloseTo((800 - 75) / 2);
        expect(transform.y).toBeCloseTo((600 - 75) / 2);
    });
});
