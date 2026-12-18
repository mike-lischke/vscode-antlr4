/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    TextDocument, Position, CancellationToken, Uri, WorkspaceEdit, RenameProvider as IRenameProvider,
} from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { toVSCodeRange } from "./frontend-utilities.js";

export class RenameProvider implements IRenameProvider {
    public constructor(private service: IAntlrLanguageService) { }

    public async provideRenameEdits(document: TextDocument, position: Position, newName: string,
        _token: CancellationToken): Promise<WorkspaceEdit | undefined> {
        const workspaceEdit = await this.service.getRenameEdits(document.uri.toString(), position, newName);
        if (!workspaceEdit) {
            return undefined;
        }

        const result = new WorkspaceEdit();
        for (const [uri, edits] of Object.entries(workspaceEdit.changes)) {
            for (const edit of edits) {
                result.replace(Uri.parse(uri), toVSCodeRange(edit.range), edit.newText);
            }
        }

        return result;
    }
}
