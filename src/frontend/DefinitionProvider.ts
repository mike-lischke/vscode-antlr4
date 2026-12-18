/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    TextDocument, Position, CancellationToken, Location, Uri, DefinitionProvider as IDefinitionProvider,
} from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { toVSCodeRange } from "./frontend-utilities.js";

export class DefinitionProvider implements IDefinitionProvider {
    public constructor(private service: IAntlrLanguageService) { }

    public async provideDefinition(document: TextDocument, position: Position,
        _token: CancellationToken): Promise<Location | null> {
        const info = await this.service.getSymbolAtPosition(document.uri.toString(), position);
        if (!info?.definition) {
            // Empty for built-in entities.
            return null;
        }

        // VS code shows the text for the range given here on holding ctrl/cmd, which is rather
        // useless given that we show this info already in the hover provider. So, in order
        // to limit the amount of text we only pass on the smallest range which is possible.
        // Yet we need the correct start position to not break the goto-definition feature.
        return new Location(Uri.parse(info.uri), toVSCodeRange(info.definition.range));
    }
}
