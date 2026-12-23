/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";
import {
    OverviewRulerLane, Position, Range, Selection, TextEditorRevealType, Uri, window, workspace,
} from "vscode";
import type {
    DecorationOptions, Disposable, TextDocumentChangeEvent, TextEditor, TextEditorDecorationType,
} from "vscode";

import type { IImprovement, IRange } from "../language-service/api/index.js";
import { toVSCodeRange } from "./frontend-utilities.js";

/**
 * Marks a range navigated to from one of the extension views with a bar in the gutter, places the cursor roughly in
 * the middle of the block and keeps the marker until the user navigates again from an extension view, the improvement
 * disappears or text in the range is edited.
 */
export class NavigationHighlighter implements Disposable {
    private readonly decorationType: TextEditorDecorationType;
    private readonly changeListener: Disposable;
    private readonly closeListener: Disposable;
    private editor: TextEditor | undefined;
    private range: IRange | undefined;
    private improvementMarker = false;
    private navigationId = 0;
    private disposed = false;

    public constructor() {
        this.decorationType = window.createTextEditorDecorationType({
            gutterIconPath: Uri.file(path.join(import.meta.dirname, "..", "misc", "navigation-marker.svg")),
            gutterIconSize: "contain",
            overviewRulerColor: "rgba(255, 179, 0, 0.8)",
            overviewRulerLane: OverviewRulerLane.Left,
        });
        this.changeListener = workspace.onDidChangeTextDocument((event) => {
            this.onDocumentChanged(event);
        });
        this.closeListener = workspace.onDidCloseTextDocument((document) => {
            if (document === this.editor?.document) {
                this.clear();
            }
        });
    }

    private static rangesOverlap(left: IRange, right: IRange): boolean {
        const leftStartsBeforeRightEnd = left.start.line < right.end.line
            || (left.start.line === right.end.line && left.start.character <= right.end.character);
        const rightStartsBeforeLeftEnd = right.start.line < left.end.line
            || (right.start.line === left.end.line && right.start.character <= left.end.character);

        return leftStartsBeforeRightEnd && rightStartsBeforeLeftEnd;
    }

    /**
     * The URI of the document whose improvement marker is active, if the marker belongs to an improvement.
     *
     * @returns The URI string or undefined when no improvement marker is active.
     */
    public get improvementMarkerUri(): string | undefined {
        if (!this.improvementMarker || !this.editor) {
            return undefined;
        }

        return this.editor.document.uri.toString();
    }

    /**
     * Marks the given range in the gutter, places the cursor roughly in the middle of the block and reveals it in the
     * editor.
     *
     * @param editor The editor to mark the range in.
     * @param range The range to mark.
     * @param improvement Whether the range was reached by navigating to an improvement.
     */
    public async highlight(editor: TextEditor, range: IRange, improvement = false): Promise<void> {
        if (this.disposed) {
            return;
        }

        this.clear();
        const navigationId = this.navigationId;

        const vscodeRange = toVSCodeRange(range);
        const middleLine = Math.floor((vscodeRange.start.line + vscodeRange.end.line) / 2);
        const middleCharacter = vscodeRange.start.line === vscodeRange.end.line
            ? Math.floor((vscodeRange.start.character + vscodeRange.end.character) / 2)
            : Math.floor(editor.document.lineAt(middleLine).text.length / 2);
        const cursorPosition = new Position(middleLine, middleCharacter);
        const cursorRange = new Range(cursorPosition, cursorPosition);

        // Focus the editor so the cursor is visible, otherwise the cursor stays hidden while a view has focus.
        const targetEditor = await window.showTextDocument(editor.document, {
            viewColumn: editor.viewColumn,
            selection: cursorRange,
            preserveFocus: false,
        });

        if (navigationId !== this.navigationId) {
            return;
        }

        targetEditor.selection = new Selection(cursorPosition, cursorPosition);
        targetEditor.revealRange(vscodeRange.isEmpty ? cursorRange : vscodeRange,
            TextEditorRevealType.InCenterIfOutsideViewport);
        this.editor = targetEditor;
        this.range = {
            start: { line: range.start.line, character: range.start.character },
            end: { line: range.end.line, character: range.end.character },
        };
        this.improvementMarker = improvement;
        this.render();
    }

    /**
     * Removes the marker if none of the given improvements affects the marked range anymore.
     *
     * @param improvements The current improvements of the marked document.
     */
    public clearIfImprovementMissing(improvements: IImprovement[]): void {
        const range = this.range;
        if (!range || !this.improvementMarker) {
            return;
        }

        const stillExists = improvements.some((improvement) => {
            return NavigationHighlighter.rangesOverlap(improvement.range, range);
        });
        if (!stillExists) {
            this.clear();
        }
    }

    /** Removes the current marker. */
    public clear(): void {
        this.navigationId++;
        if (this.editor) {
            this.editor.setDecorations(this.decorationType, []);
        }

        this.editor = undefined;
        this.range = undefined;
        this.improvementMarker = false;
    }

    public dispose(): void {
        this.disposed = true;
        this.clear();
        this.changeListener.dispose();
        this.closeListener.dispose();
        this.decorationType.dispose();
    }

    private onDocumentChanged(event: TextDocumentChangeEvent): void {
        if (!this.editor || !this.range || event.document !== this.editor.document) {
            return;
        }

        // Changes are reported against the document state before the edit, in reverse document order.
        const changes = [...event.contentChanges].sort((left, right) => {
            return right.range.start.compareTo(left.range.start);
        });

        const range = this.range;
        let startLine = range.start.line;
        let endLine = range.end.line;
        for (const change of changes) {
            if (change.range.end.line < startLine) {
                const addedLines = change.text.split("\n").length - 1;
                const removedLines = change.range.end.line - change.range.start.line;
                const delta = addedLines - removedLines;
                startLine += delta;
                endLine += delta;
            } else if (change.range.start.line > endLine) {
                continue;
            } else {
                this.clear();

                return;
            }
        }

        this.range = {
            start: { line: startLine, character: range.start.character },
            end: { line: endLine, character: range.end.character },
        };
        this.render();
    }

    private render(): void {
        if (!this.editor || !this.range) {
            return;
        }

        const lastLine = this.range.end.character === 0 && this.range.end.line > this.range.start.line
            ? this.range.end.line - 1
            : this.range.end.line;
        const decorations: DecorationOptions[] = [];
        for (let line = this.range.start.line; line <= lastLine && line < this.editor.document.lineCount; line++) {
            const lineLength = this.editor.document.lineAt(line).text.length;
            decorations.push({ range: new Range(line, 0, line, Math.max(lineLength, 1)) });
        }

        this.editor.setDecorations(this.decorationType, decorations);
    }
}
