/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    workspace, CodeLensProvider as ICodeLensProvider, TextDocument, CancellationToken, CodeLens, EventEmitter, Event,
} from "vscode";
import { SymbolKind } from "../language-service/api/index.js";
import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { SymbolCodeLens } from "./SymbolCodeLens.js";
import { toVSCodeRange } from "./frontend-utilities.js";

export class CodeLensProvider implements ICodeLensProvider {
    private changeEvent = new EventEmitter<void>();

    public constructor(private service: IAntlrLanguageService) { }

    public get onDidChangeCodeLenses(): Event<void> {
        return this.changeEvent.event;
    }

    public refresh(): void {
        this.changeEvent.fire();
    }

    public async provideCodeLenses(document: TextDocument,
        _token: CancellationToken): Promise<CodeLens[] | null> {
        if (workspace.getConfiguration("antlr4.referencesCodeLens").enabled !== true) {
            return null;
        }

        const uri = document.uri.toString();
        const symbols = await this.service.getDocumentSymbols(uri);
        const lenses: CodeLens[] = [];
        for (const symbol of symbols) {
            if (!symbol.definition) {
                continue;
            }

            switch (symbol.kind) {
                case SymbolKind.FragmentLexerToken:
                case SymbolKind.LexerRule:
                case SymbolKind.LexerMode:
                case SymbolKind.ParserRule: {
                    const lens = new SymbolCodeLens(symbol, toVSCodeRange(symbol.definition.range), uri);
                    lenses.push(lens);

                    break;
                }

                default:
            }
        }

        return lenses;
    }

    public async resolveCodeLens(codeLens: CodeLens, _token: CancellationToken): Promise<CodeLens> {
        if (!(codeLens instanceof SymbolCodeLens)) {
            return codeLens;
        }

        const refs = await this.service.getReferenceCount(codeLens.documentUri, codeLens.symbol.name);
        codeLens.command = {
            title: (refs === 1) ? "1 reference" : `${refs} references`,
            command: "",
            arguments: undefined,
        };

        return codeLens;
    }
}
