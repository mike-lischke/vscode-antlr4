/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { Range, Uri, WorkspaceEdit } from "vscode";

import type { IRange, IWorkspaceEdit } from "../language-service/api/types.js";

/**
 * Converts a language service range (0-based, end-exclusive) into a VS Code range.
 *
 * @param range The range to convert.
 *
 * @returns The VS Code range.
 */
export const toVSCodeRange = (range: IRange): Range => {
    return new Range(range.start.line, range.start.character, range.end.line, range.end.character);
};

/**
 * Converts a VS Code range into a language service range.
 *
 * @param range The range to convert.
 *
 * @returns The language service range.
 */
export const toServiceRange = (range: Range): IRange => {
    return {
        start: { line: range.start.line, character: range.start.character },
        end: { line: range.end.line, character: range.end.character },
    };
};

/**
 * Converts a language service workspace edit into a VS Code workspace edit.
 *
 * @param edit The workspace edit to convert.
 *
 * @returns The VS Code workspace edit.
 */
export const toVSCodeWorkspaceEdit = (edit: IWorkspaceEdit): WorkspaceEdit => {
    const result = new WorkspaceEdit();
    for (const [uri, edits] of Object.entries(edit.changes)) {
        for (const textEdit of edits) {
            result.replace(Uri.parse(uri), toVSCodeRange(textEdit.range), textEdit.newText);
        }
    }

    for (const [uri, text] of Object.entries(edit.creates ?? {})) {
        const target = Uri.parse(uri);
        result.createFile(target);
        if (text.length > 0) {
            result.replace(target, new Range(0, 0, 0, 0), text);
        }
    }

    for (const uri of edit.deletes ?? []) {
        result.deleteFile(Uri.parse(uri), { ignoreIfNotExists: true });
    }

    return result;
};
