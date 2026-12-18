/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

/** A JSON-RPC error produced by the LSP adapter. */
export class LspError extends Error {
    public readonly code: number;

    public constructor(code: number, message: string) {
        super(message);
        this.name = "LspError";
        this.code = code;
    }
}
