/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TreeDataProvider, TreeItem, EventEmitter, TextDocument, ProviderResult, Event } from "vscode";

import type { IAntlrLanguageService } from "../language-service/api/index.js";
import { FrontendUtils } from "./FrontendUtils.js";

export class AntlrTreeDataProvider<T extends TreeItem> implements TreeDataProvider<T> {
    protected currentUri: string | undefined;

    private changeEvent = new EventEmitter<void>();

    public constructor(protected service: IAntlrLanguageService) { }

    public get onDidChangeTreeData(): Event<void> {
        return this.changeEvent.event;
    }

    public refresh(document: TextDocument | undefined): void {
        if (document && FrontendUtils.isGrammarFile(document)) {
            this.currentUri = document.uri.toString();
        } else {
            this.currentUri = undefined;
        }
        this.changeEvent.fire();
    }

    public getTreeItem(element: T): TreeItem {
        return element;
    }

    public getChildren(_element?: T): ProviderResult<T[]> {
        return undefined;
    }
}
