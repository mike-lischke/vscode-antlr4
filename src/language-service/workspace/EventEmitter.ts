/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { EventListener, IDisposable, IEvent } from "../api/types.js";

/** A minimal event emitter, independent of VS Code and Node.js. */
export class EventEmitter<T> {
    public readonly event: IEvent<T>;

    private readonly listeners: Array<EventListener<T>> = [];

    public constructor() {
        this.event = (listener: EventListener<T>): IDisposable => {
            this.listeners.push(listener);

            return {
                dispose: () => {
                    const index = this.listeners.indexOf(listener);
                    if (index >= 0) {
                        this.listeners.splice(index, 1);
                    }
                },
            };
        };
    }

    public fire(event: T): void {
        for (const listener of [...this.listeners]) {
            listener(event);
        }
    }

    public dispose(): void {
        this.listeners.length = 0;
    }
}
