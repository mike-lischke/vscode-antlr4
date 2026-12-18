/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { ICancellationToken, IDisposable } from "../api/types.js";

/** A cancellation token which can be cancelled by its owner and observed by async or cooperative work. */
export class CancellationToken implements ICancellationToken {
    private cancellationRequested = false;
    private readonly listeners: Array<() => void> = [];

    public get isCancellationRequested(): boolean {
        return this.cancellationRequested;
    }

    public onCancellationRequested(listener: () => void): IDisposable {
        if (this.cancellationRequested) {
            listener();

            return { dispose: (): void => { /* Nothing to remove. */ } };
        }

        this.listeners.push(listener);

        return {
            dispose: (): void => {
                const index = this.listeners.indexOf(listener);
                if (index >= 0) {
                    this.listeners.splice(index, 1);
                }
            },
        };
    }

    public cancel(): void {
        if (this.cancellationRequested) {
            return;
        }

        this.cancellationRequested = true;
        for (const listener of [...this.listeners]) {
            listener();
        }
        this.listeners.length = 0;
    }
}
