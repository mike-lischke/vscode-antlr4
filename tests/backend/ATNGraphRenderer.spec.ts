/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { applyPushDrag, createPushDragState } from "../../src/webview-scripts/ATNGraphRenderer.js";
import type { IATNGraphLayoutNode } from "../../src/webview-scripts/types.js";
import { ATNStateType } from "../../src/webview-scripts/types.js";

const makeLayoutNode = (id: number, x: number, y: number): IATNGraphLayoutNode => {
    return { id, name: String(id), type: ATNStateType.BASIC, x, y };
};

describe("ATN Graph Renderer", () => {
    it("pushes nodes to the right and keeps them in place while dragging back left", () => {
        const anchor = makeLayoutNode(0, 100, 40);
        const leftNode = makeLayoutNode(1, 0, 40);
        const sameColumnNode = makeLayoutNode(2, 100, 100);
        const nearRightNode = makeLayoutNode(3, 200, 40);
        const farRightNode = makeLayoutNode(4, 340, 80);
        const nodes = [anchor, leftNode, sameColumnNode, nearRightNode, farRightNode];

        const state = createPushDragState(nodes, anchor);
        expect(anchor.x).toBe(100);
        expect(applyPushDrag(state, 240)).toBe(true);
        expect(anchor.x).toBe(100);
        expect(leftNode.x).toBe(0);
        expect(sameColumnNode.x).toBe(100);
        expect(nearRightNode.x).toBe(340);
        expect(farRightNode.x).toBe(480);
        expect(nearRightNode.fx).toBe(340);
        expect(nearRightNode.fy).toBe(40);

        expect(applyPushDrag(state, 180)).toBe(false);
        expect(nearRightNode.x).toBe(340);
        expect(farRightNode.x).toBe(480);

        expect(applyPushDrag(state, 300)).toBe(true);
        expect(nearRightNode.x).toBe(400);
        expect(farRightNode.x).toBe(540);
    });

    it("captures the current positions when push dragging is activated mid-drag", () => {
        const anchor = makeLayoutNode(0, 180, 40);
        const rightNode = makeLayoutNode(1, 300, 80);
        const state = createPushDragState([anchor, rightNode], anchor);

        expect(applyPushDrag(state, 260)).toBe(true);
        expect(rightNode.x).toBe(380);
        expect(rightNode.fy).toBe(80);
    });

    it("does not move nodes to the right when the anchor is dragged left", () => {
        const anchor = makeLayoutNode(0, 100, 40);
        const rightNode = makeLayoutNode(1, 200, 40);
        const state = createPushDragState([anchor, rightNode], anchor);

        expect(applyPushDrag(state, 60)).toBe(false);
        expect(rightNode.x).toBe(200);
        expect(rightNode.fx).toBeUndefined();
    });
});
