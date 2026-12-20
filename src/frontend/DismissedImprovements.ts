/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { Uri } from "vscode";
import type { ExtensionContext } from "vscode";

import type { IImprovement } from "../language-service/api/index.js";
import { FrontendUtils } from "./FrontendUtils.js";

/** Stores improvements that the user dismissed for a grammar in the workspace state. */
export class DismissedImprovements {
    private static readonly storagePrefix = "antlr4.improvements.dismissed.";

    public constructor(private readonly context: ExtensionContext) { }

    private static storageKey(uri: Uri): string {
        return DismissedImprovements.storagePrefix + FrontendUtils.hashForPath(uri.fsPath);
    }

    private static read(context: ExtensionContext, uri: Uri): Set<string> {
        const stored = context.workspaceState.get<unknown>(DismissedImprovements.storageKey(uri));
        const result = new Set<string>();
        if (Array.isArray(stored)) {
            for (const value of stored) {
                if (typeof value === "string") {
                    result.add(value);
                }
            }
        }

        return result;
    }

    /**
     * Filters out the improvements the user dismissed for the given grammar.
     *
     * @param uri The grammar URI.
     * @param improvements The improvements to filter.
     *
     * @returns The improvements that are not dismissed.
     */
    public filter(uri: Uri, improvements: IImprovement[]): IImprovement[] {
        const dismissed = DismissedImprovements.read(this.context, uri);
        if (dismissed.size === 0) {
            return improvements;
        }

        return improvements.filter((improvement) => {
            return !dismissed.has(improvement.id);
        });
    }

    /**
     * Remembers an improvement as dismissed for the given grammar.
     *
     * @param uri The grammar URI.
     * @param improvement The improvement to dismiss.
     */
    public dismiss(uri: Uri, improvement: IImprovement): void {
        const dismissed = DismissedImprovements.read(this.context, uri);
        if (!dismissed.has(improvement.id)) {
            dismissed.add(improvement.id);
            void this.context.workspaceState.update(DismissedImprovements.storageKey(uri), [...dismissed]);
        }
    }

    /**
     * Clears all dismissed improvements of the given grammar.
     *
     * @param uri The grammar URI.
     */
    public reset(uri: Uri): void {
        void this.context.workspaceState.update(DismissedImprovements.storageKey(uri), undefined);
    }
}
