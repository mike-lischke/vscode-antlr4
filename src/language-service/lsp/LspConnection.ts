/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { Readable, Writable } from "node:stream";

import { CancellationToken } from "../workspace/CancellationToken.js";
import { LspError } from "./LspError.js";
import type {
    ILspMessageConnection, LspId, LspNotificationHandler, LspNotificationMessage, LspRequestHandler,
    LspResponseMessage,
} from "./LspTypes.js";

/** JSON-RPC connection over Node.js streams using the LSP base protocol. */
export class LspConnection implements ILspMessageConnection {
    private readonly requestHandlers = new Map<string, LspRequestHandler>();
    private readonly notificationHandlers = new Map<string, LspNotificationHandler>();
    private readonly pendingTokens = new Map<LspId, CancellationToken>();
    private readonly dataHandler: (chunk: Buffer | string) => void;
    private readonly endHandler: () => void;
    private readonly errorHandler: (error: Error) => void;

    private buffer: Buffer = Buffer.alloc(0);
    private disposed = false;

    public constructor(private readonly input: Readable, private readonly output: Writable) {
        this.dataHandler = (chunk: Buffer | string): void => {
            const data = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
            this.buffer = this.buffer.length === 0 ? data : Buffer.concat([this.buffer, data]);
            this.processMessages();
        };
        this.endHandler = (): void => {
            this.dispose();
        };
        this.errorHandler = (error: Error): void => {
            this.reportError(error);
            this.dispose();
        };
    }

    private static contentLength(header: string): number {
        for (const line of header.split("\r\n")) {
            const colon = line.indexOf(":");
            if (colon < 0) {
                continue;
            }

            const name = line.substring(0, colon).trim().toLowerCase();
            if (name === "content-length") {
                const value = Number.parseInt(line.substring(colon + 1).trim(), 10);

                return Number.isNaN(value) ? -1 : value;
            }
        }

        return -1;
    }

    public onRequest(method: string, handler: LspRequestHandler): void {
        this.requestHandlers.set(method, handler);
    }

    public onNotification(method: string, handler: LspNotificationHandler): void {
        this.notificationHandlers.set(method, handler);
    }

    public sendNotification(method: string, params?: unknown): void {
        const notification: LspNotificationMessage = { jsonrpc: "2.0", method };
        if (params !== undefined) {
            notification.params = params;
        }

        this.writeMessage(notification);
    }

    public listen(): void {
        if (this.disposed) {
            return;
        }

        this.input.on("data", this.dataHandler);
        this.input.on("end", this.endHandler);
        this.input.on("error", this.errorHandler);
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.input.removeListener("data", this.dataHandler);
        this.input.removeListener("end", this.endHandler);
        this.input.removeListener("error", this.errorHandler);

        for (const token of this.pendingTokens.values()) {
            token.cancel();
        }
        this.pendingTokens.clear();
    }

    private handleMessage(value: unknown): void {
        if (typeof value !== "object" || value === null || !("method" in value)) {
            return;
        }

        const method = value.method;
        if (typeof method !== "string") {
            return;
        }

        const id = "id" in value ? value.id : undefined;
        const params = "params" in value ? value.params : undefined;
        if (typeof id === "number" || typeof id === "string") {
            this.handleRequest(id, method, params);
        } else {
            this.handleNotification(method, params);
        }
    }

    private handleRequest(id: LspId, method: string, params: unknown): void {
        const handler = this.requestHandlers.get(method);
        if (!handler) {
            this.sendError(id, -32601, `Method not found: ${method}`);

            return;
        }

        const token = new CancellationToken();
        this.pendingTokens.set(id, token);
        void Promise.resolve().then(() => {
            return handler(params, token);
        }).then((result) => {
            this.sendResult(id, result);
        }, (error: unknown) => {
            this.sendErrorFor(id, error);
        }).finally(() => {
            this.pendingTokens.delete(id);
        });
    }

    private handleNotification(method: string, params: unknown): void {
        if (method === "$/cancelRequest") {
            this.cancelRequest(params);

            return;
        }

        const handler = this.notificationHandlers.get(method);
        if (!handler) {
            return;
        }

        void Promise.resolve().then(() => {
            return handler(params);
        }).catch((error: unknown) => {
            this.reportError(error);
        });
    }

    private cancelRequest(params: unknown): void {
        if (typeof params !== "object" || params === null || !("id" in params)) {
            return;
        }

        const id = params.id;
        if (typeof id === "number" || typeof id === "string") {
            this.pendingTokens.get(id)?.cancel();
        }
    }

    private sendResult(id: LspId, result: unknown): void {
        const response: LspResponseMessage = {
            jsonrpc: "2.0",
            id,
            result: result === undefined ? null : result,
        };
        this.writeMessage(response);
    }

    private sendErrorFor(id: LspId, error: unknown): void {
        if (error instanceof LspError) {
            this.sendError(id, error.code, error.message);
        } else if (error instanceof Error) {
            this.sendError(id, -32603, error.message);
        } else {
            this.sendError(id, -32603, String(error));
        }
    }

    private sendError(id: LspId, code: number, message: string): void {
        const response: LspResponseMessage = {
            jsonrpc: "2.0",
            id,
            error: { code, message },
        };
        this.writeMessage(response);
    }

    private writeMessage(message: LspNotificationMessage | LspResponseMessage): void {
        if (this.disposed) {
            return;
        }

        const body = Buffer.from(JSON.stringify(message), "utf8");
        const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "ascii");
        this.output.write(Buffer.concat([header, body]));
    }

    private processMessages(): void {
        while (this.buffer.length > 0) {
            const headerEnd = this.buffer.indexOf("\r\n\r\n");
            if (headerEnd < 0) {
                return;
            }

            const header = this.buffer.subarray(0, headerEnd).toString("ascii");
            const contentLength = LspConnection.contentLength(header);
            if (contentLength < 0) {
                this.buffer = Buffer.alloc(0);

                return;
            }

            const bodyStart = headerEnd + 4;
            const messageEnd = bodyStart + contentLength;
            if (this.buffer.length < messageEnd) {
                return;
            }

            const body = this.buffer.subarray(bodyStart, messageEnd).toString("utf8");
            this.buffer = this.buffer.subarray(messageEnd);
            try {
                this.handleMessage(JSON.parse(body) as unknown);
            } catch (error: unknown) {
                this.reportError(error);
            }
        }
    }

    private reportError(error: unknown): void {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`antlr-ng language server: ${message}`);
    }
}
