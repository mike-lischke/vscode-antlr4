/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    DocumentRangeFormattingEditProvider, TextDocument, FormattingOptions, CancellationToken, TextEdit, Range,
    workspace,
} from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { toVSCodeRange } from "./frontend-utilities.js";

export class AntlrFormattingProvider implements DocumentRangeFormattingEditProvider {
    public constructor(private service: IAntlrLanguageService) { }

    public async provideDocumentRangeFormattingEdits(document: TextDocument, range: Range,
        _options: FormattingOptions, _token: CancellationToken): Promise<TextEdit[]> {
        const formatOptions = workspace.getConfiguration("antlr4.format");
        const edits = await this.service.formatDocument(document.uri.toString(),
            Object.assign({}, formatOptions), {
                start: { line: range.start.line, character: range.start.character },
                end: { line: range.end.line, character: range.end.character },
            });

        return edits.map((edit) => {
            return TextEdit.replace(toVSCodeRange(edit.range), edit.newText);
        });
    }
}
