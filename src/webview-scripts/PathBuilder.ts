/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IRRDPathPrimitive } from "./RailroadDiagramLayout.js";

export const arcRadius = 10;

type RRDArcSweep = "ne" | "es" | "sw" | "wn" | "nw" | "ws" | "en" | "se";

export class PathBuilder {
    private data: string;

    public constructor(x: number, y: number) {
        this.data = `M${x} ${y}`;
    }

    public m(x: number, y: number): this {
        this.data += `m${x} ${y}`;

        return this;
    }

    public h(value: number): this {
        this.data += `h${value}`;

        return this;
    }

    public v(value: number): this {
        this.data += `v${value}`;

        return this;
    }

    public right(value: number): this {
        return this.h(Math.max(0, value));
    }

    public left(value: number): this {
        return this.h(-Math.max(0, value));
    }

    public down(value: number): this {
        return this.v(Math.max(0, value));
    }

    public up(value: number): this {
        return this.v(-Math.max(0, value));
    }

    public arc(sweep: RRDArcSweep): this {
        let x = arcRadius;
        let y = arcRadius;
        if (sweep.startsWith("e") || sweep.endsWith("w")) {
            x = -x;
        }

        if (sweep.startsWith("s") || sweep.endsWith("n")) {
            y = -y;
        }

        const clockwise = sweep === "ne" || sweep === "es" || sweep === "sw" || sweep === "wn";

        this.data += `a${arcRadius} ${arcRadius} 0 0 ${clockwise ? 1 : 0} ${x} ${y}`;

        return this;
    }

    public toPrimitive(): IRRDPathPrimitive {
        return { type: "path", d: this.data };
    }
}
