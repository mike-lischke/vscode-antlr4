/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */
import {
    TextDocument, CancellationToken, Location, Uri, SymbolInformation, DocumentSymbolProvider,
} from "vscode";

import { SymbolKind } from "../language-service/api/index.js";
import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { toVSCodeRange } from "./frontend-utilities.js";
import { symbolDescriptionFromEnum, translateSymbolKind } from "./Symbol.js";

export class AntlrSymbolProvider implements DocumentSymbolProvider {
    public constructor(private service: IAntlrLanguageService) { }

    public async provideDocumentSymbols(document: TextDocument,
        _cancel: CancellationToken): Promise<SymbolInformation[]> {
        const symbols = await this.service.getDocumentSymbols(document.uri.toString());
        const symbolsList: SymbolInformation[] = [];
        for (const symbol of symbols) {
            if (!symbol.definition) {
                continue;
            }

            const range = toVSCodeRange(symbol.definition.range);
            const location = new Location(Uri.parse(symbol.uri), range);

            let description = symbolDescriptionFromEnum(symbol.kind);
            const kind = translateSymbolKind(symbol.kind);
            const totalTextLength = symbol.name.length + description.length + 1;
            if (symbol.kind === SymbolKind.LexerMode && totalTextLength < 80) {
                // Add a marker to show parts which belong to a particular lexer mode.
                // Not 100% perfect (i.e. right aligned, as symbol and description use different fonts),
                // but good enough.
                const markerWidth = 80 - totalTextLength;
                description += " " + "-".repeat(markerWidth);
            }
            const info = new SymbolInformation(symbol.name, kind, description, location);
            symbolsList.push(info);
        }

        return symbolsList;
    }
}
