/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    ITextDocumentContentChange, ITextDocumentItem, IVersionedTextDocumentIdentifier,
} from "../api/types.js";
import { applyTextChange } from "./ls-utilities.js";

/** Keeps track of the documents known to the language service. */
export class DocumentStore {
    private readonly documents = new Map<string, ITextDocumentItem>();

    public open(document: ITextDocumentItem): void {
        this.documents.set(document.uri, { ...document });
    }

    public get(uri: string): ITextDocumentItem | undefined {
        return this.documents.get(uri);
    }

    public has(uri: string): boolean {
        return this.documents.has(uri);
    }

    public all(): ITextDocumentItem[] {
        return [...this.documents.values()];
    }

    /**
     * Applies content changes to an open document and updates its version.
     *
     * @param document The document identifier with the new version.
     * @param changes The changes to apply, in order.
     *
     * @returns The updated document.
     */
    public change(document: IVersionedTextDocumentIdentifier,
        changes: ITextDocumentContentChange[]): ITextDocumentItem {
        const existing = this.documents.get(document.uri);
        if (!existing) {
            throw new Error(`Document is not open: ${document.uri}`);
        }

        let text = existing.text;
        for (const change of changes) {
            text = applyTextChange(text, change);
        }

        const updated: ITextDocumentItem = {
            ...existing,
            version: document.version,
            text,
        };
        this.documents.set(document.uri, updated);

        return updated;
    }

    public close(uri: string): void {
        this.documents.delete(uri);
    }

    public clear(): void {
        this.documents.clear();
    }
}
