/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TextDocument, Position, CancellationToken, Hover, HoverProvider as IHoverProvider, Uri } from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";

import { symbolDescriptionFromEnum } from "./Symbol.js";

import * as path from "path";

export class HoverProvider implements IHoverProvider {
    public constructor(private service: IAntlrLanguageService) { }

    public async provideHover(document: TextDocument, position: Position,
        _token: CancellationToken): Promise<Hover | undefined> {
        const info = await this.service.getSymbolAtPosition(document.uri.toString(), position);
        if (!info) {
            return undefined;
        }

        const description = symbolDescriptionFromEnum(info.kind);

        return new Hover([
            "**" + description + "**\ndefined in: " + path.basename(Uri.parse(info.uri).fsPath),
            { language: "antlr", value: (info.definition ? info.definition.text : "") },
        ]);
    }
}
