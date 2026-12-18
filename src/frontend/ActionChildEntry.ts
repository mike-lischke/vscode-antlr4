/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";

import { TreeItem, TreeItemCollapsibleState, Command, Uri } from "vscode";

import { CodeActionType, IRange } from "../language-service/api/index.js";
import { IRangeHolder } from "./FrontendUtils.js";
import { ActionsRootEntry } from "./ActionsRootEntry.js";

export class ActionChildEntry extends TreeItem implements IRangeHolder {

    private static imageBaseNames = new Map<CodeActionType, string>([
        [CodeActionType.GlobalNamed, "named-action"],
        [CodeActionType.LocalNamed, "named-action"],
        [CodeActionType.ParserAction, "parser-action"],
        [CodeActionType.LexerAction, "parser-action"],
        [CodeActionType.ParserPredicate, "predicate"],
        [CodeActionType.LexerPredicate, "predicate"],
    ]);

    public override contextValue = "action";

    public constructor(
        public readonly parent: ActionsRootEntry,
        label: string,
        type: CodeActionType,
        public readonly range?: IRange,
        command?: Command) {

        super(label, TreeItemCollapsibleState.None);
        this.command = command;

        const baseName = ActionChildEntry.imageBaseNames.get(type);
        if (baseName) {
            this.contextValue = baseName;
            this.iconPath = {
                light: Uri.file(path.join(import.meta.dirname, "..", "misc", baseName + "-light.svg")),
                dark: Uri.file(path.join(import.meta.dirname, "..", "misc", baseName + "-dark.svg")),
            };
        }
    }
}
