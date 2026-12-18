/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    TextDocument, Position, Location, CancellationToken, Uri, ReferenceProvider as IReferenceProvider,
    ReferenceContext,
} from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { toVSCodeRange } from "./frontend-utilities.js";

export class ReferenceProvider implements IReferenceProvider {
    public constructor(private service: IAntlrLanguageService) { }

    public async provideReferences(document: TextDocument, position: Position, _context: ReferenceContext,
        _token: CancellationToken): Promise<Location[]> {
        const references = await this.service.getReferences(document.uri.toString(), position);

        return references.map((reference) => {
            return new Location(Uri.parse(reference.uri), toVSCodeRange(reference.range));
        });
    }
}
