/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { PassThrough } from "node:stream";

import { afterEach, describe, expect, it, vi } from "vitest";

import { LspConnection } from "../../src/language-service/lsp/LspConnection.js";
import { LspError } from "../../src/language-service/lsp/LspError.js";
import type { LspResponseMessage } from "../../src/language-service/lsp/LspTypes.js";

const encodeMessage = (message: unknown): Buffer => {
    const body = Buffer.from(JSON.stringify(message), "utf8");

    return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "ascii"), body]);
};

const readMessages = (output: PassThrough): unknown[] => {
    const messages: unknown[] = [];
    let buffer: Buffer = Buffer.alloc(0);
    output.on("data", (chunk: Buffer | string) => {
        const data = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
        buffer = buffer.length === 0 ? data : Buffer.concat([buffer, data]);

        while (buffer.length > 0) {
            const headerEnd = buffer.indexOf("\r\n\r\n");
            if (headerEnd < 0) {
                return;
            }

            const header = buffer.subarray(0, headerEnd).toString("ascii");
            const match = /Content-Length:\s*(\d+)/i.exec(header);
            if (!match) {
                return;
            }

            const bodyStart = headerEnd + 4;
            const messageEnd = bodyStart + Number.parseInt(match[1], 10);
            if (buffer.length < messageEnd) {
                return;
            }

            messages.push(JSON.parse(buffer.subarray(bodyStart, messageEnd).toString("utf8")));
            buffer = buffer.subarray(messageEnd);
        }
    });

    return messages;
};

const waitForMessages = async (messages: unknown[], count: number): Promise<void> => {
    await vi.waitFor(() => {
        expect(messages).toHaveLength(count);
    });
};

describe("LspConnection", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {
        // Tests assert the reported message where needed.
    });

    afterEach(() => {
        errorSpy.mockClear();
    });

    it("Dispatches chunked requests and notifications in order", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);
        const notifications: unknown[] = [];

        connection.onNotification("test/note", (params) => {
            notifications.push(params);
        });
        connection.onRequest("test/sum", (params, token) => {
            return { params, cancelled: token.isCancellationRequested };
        });
        connection.listen();

        const request = encodeMessage({
            jsonrpc: "2.0",
            id: 1,
            method: "test/sum",
            params: { a: 2, b: 3 },
        });
        const notification = encodeMessage({
            jsonrpc: "2.0",
            method: "test/note",
            params: { value: 7 },
        });
        const combined = Buffer.concat([request, notification]);
        input.write(combined.subarray(0, 11));
        input.write(combined.subarray(11));

        await waitForMessages(messages, 1);

        expect(messages[0]).toEqual({
            jsonrpc: "2.0",
            id: 1,
            result: { params: { a: 2, b: 3 }, cancelled: false },
        });
        expect(notifications).toEqual([{ value: 7 }]);

        connection.sendNotification("test/empty");
        await waitForMessages(messages, 2);
        expect(messages[1]).toEqual({ jsonrpc: "2.0", method: "test/empty" });

        connection.dispose();
    });

    it("Accepts string chunks and ignores response messages", async () => {
        const input = new PassThrough();
        input.setEncoding("utf8");
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);

        connection.onRequest("test/ping", () => {
            return "pong";
        });
        connection.listen();

        input.write(encodeMessage({ jsonrpc: "2.0", id: 99, result: null }).toString("utf8"));
        input.write(encodeMessage({ jsonrpc: "2.0", id: 2, method: "test/ping" }).toString("utf8"));

        await waitForMessages(messages, 1);
        expect(messages[0]).toEqual({ jsonrpc: "2.0", id: 2, result: "pong" });

        connection.dispose();
    });

    it("Returns a null result for handlers without a return value", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);

        connection.onRequest("test/noop", () => {
            return undefined;
        });
        connection.listen();
        input.write(encodeMessage({ jsonrpc: "2.0", id: 3, method: "test/noop" }));

        await waitForMessages(messages, 1);
        expect(messages[0]).toEqual({ jsonrpc: "2.0", id: 3, result: null });

        connection.dispose();
    });

    it("Returns JSON-RPC errors for missing methods and handler failures", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);

        connection.onRequest("error/lsp", () => {
            throw new LspError(-32602, "Invalid test params");
        });
        connection.onRequest("error/internal", () => {
            throw new Error("Handler exploded");
        });
        connection.listen();

        const payload = Buffer.concat([
            encodeMessage({ jsonrpc: "2.0", id: 1, method: "missing/method" }),
            encodeMessage({ jsonrpc: "2.0", id: 2, method: "error/lsp" }),
            encodeMessage({ jsonrpc: "2.0", id: 3, method: "error/internal" }),
        ]);
        input.write(payload);

        await waitForMessages(messages, 3);
        const byId = new Map<number | string | null, LspResponseMessage>();
        for (const message of messages) {
            const response = message as LspResponseMessage;
            byId.set(response.id, response);
        }

        expect(byId.get(1)?.error).toEqual({ code: -32601, message: "Method not found: missing/method" });
        expect(byId.get(2)?.error).toEqual({ code: -32602, message: "Invalid test params" });
        expect(byId.get(3)?.error).toEqual({ code: -32603, message: "Handler exploded" });

        connection.dispose();
    });

    it("Cancels pending requests and ignores invalid cancellation notifications", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);

        connection.onRequest("test/wait", (_params, token) => {
            return new Promise<string>((resolve) => {
                token.onCancellationRequested(() => {
                    resolve("cancelled");
                });
            });
        });
        connection.listen();

        input.write(encodeMessage({ jsonrpc: "2.0", id: 10, method: "test/wait" }));
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        input.write(encodeMessage({ jsonrpc: "2.0", method: "$/cancelRequest", params: { id: 10 } }));
        input.write(encodeMessage({ jsonrpc: "2.0", method: "$/cancelRequest", params: null }));
        input.write(encodeMessage({ jsonrpc: "2.0", method: "$/cancelRequest", params: { id: "unknown" } }));
        input.write(encodeMessage({ jsonrpc: "2.0", method: "$/cancelRequest", params: { id: { invalid: true } } }));

        await waitForMessages(messages, 1);
        expect(messages[0]).toEqual({ jsonrpc: "2.0", id: 10, result: "cancelled" });

        connection.dispose();
    });

    it("Logs notification failures and recovers from malformed input", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);

        connection.onNotification("notify/bad", () => {
            throw new Error("notification failed");
        });
        connection.onRequest("test/ping", () => {
            return "pong";
        });
        connection.listen();

        input.write(encodeMessage({ jsonrpc: "2.0", method: "notify/bad" }));
        await vi.waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("notification failed"));
        });

        input.write(Buffer.from("Malformed-Header\r\nContent-Length: nope\r\n\r\n"));
        input.write(Buffer.from("X-Test: 1\r\n\r\n"));
        input.write(Buffer.from("X-Test: 1\r\nContent-Length: 2\r\n\r\n{}"));
        input.write(encodeMessage({ jsonrpc: "2.0", method: 42 }));
        input.write(encodeMessage({ jsonrpc: "2.0", method: "unknown/notification" }));
        input.write(Buffer.from("Content-Length: 8\r\n\r\n{invalid"));
        await vi.waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("JSON"));
        });

        const ping = encodeMessage({ jsonrpc: "2.0", id: 5, method: "test/ping" });
        input.write(ping.subarray(0, ping.length - 1));
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        input.write(ping.subarray(ping.length - 1));
        await waitForMessages(messages, 1);
        expect(messages[0]).toEqual({ jsonrpc: "2.0", id: 5, result: "pong" });

        connection.dispose();
    });

    it("Stops reading after stream errors, end events and disposal", async () => {
        const input = new PassThrough();
        const output = new PassThrough();
        const messages = readMessages(output);
        const connection = new LspConnection(input, output);

        connection.onRequest("test/wait", (_params, token) => {
            return new Promise<string>((resolve) => {
                token.onCancellationRequested(() => {
                    resolve("cancelled");
                });
            });
        });
        connection.listen();
        input.write(encodeMessage({ jsonrpc: "2.0", id: 6, method: "test/wait" }));
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        connection.dispose();
        connection.dispose();
        connection.listen();
        input.write(encodeMessage({ jsonrpc: "2.0", id: 7, method: "test/wait" }));
        expect(messages).toHaveLength(0);

        const errorInput = new PassThrough();
        const errorOutput = new PassThrough();
        const errorConnection = new LspConnection(errorInput, errorOutput);
        errorConnection.listen();
        errorInput.emit("error", new Error("stream failure"));
        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("stream failure"));
        expect(errorInput.listenerCount("data")).toBe(0);

        const endInput = new PassThrough();
        const endOutput = new PassThrough();
        const endConnection = new LspConnection(endInput, endOutput);
        endConnection.listen();
        endInput.emit("end");
        expect(endInput.listenerCount("data")).toBe(0);
    });
});
