/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { describe, expect, it } from "vitest";

import { Semaphore } from "../../src/frontend/Semaphore.js";

describe("Semaphore", () => {
    it("Resolves false when a wait times out", async () => {
        const semaphore = new Semaphore<boolean>();

        await expect(semaphore.wait(10)).resolves.toBe(false);
    });

    it("Resolves true when notified", async () => {
        const semaphore = new Semaphore<boolean>();
        const waiting = semaphore.wait(1000);

        semaphore.notify();

        await expect(waiting).resolves.toBe(true);
    });

    it("Passes notified values to waiters", async () => {
        const semaphore = new Semaphore<string>();
        const waiting = semaphore.wait();

        semaphore.notify("result");

        await expect(waiting).resolves.toBe("result");
    });

    it("Resolves immediately after the semaphore is done", async () => {
        const semaphore = new Semaphore<boolean>();

        semaphore.notifyAll();

        await expect(semaphore.wait()).resolves.toBe(true);
    });
});
