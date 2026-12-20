/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    CancellationToken, CodeAction, CodeActionContext, CodeActionKind, CodeActionProvider as ICodeActionProvider,
    Range, TextDocument,
} from "vscode";

import type { IAntlrLanguageService, ICodeAction, ICodeActionContext } from "../language-service/api/index.js";
import { toServiceRange, toVSCodeWorkspaceEdit } from "./frontend-utilities.js";

/** Offers the grammar refactorings as code actions. */
export class CodeActionProvider implements ICodeActionProvider {
    public static readonly providedKinds: CodeActionKind[] = [
        CodeActionKind.Refactor,
        CodeActionKind.RefactorExtract,
        CodeActionKind.RefactorInline,
        CodeActionKind.RefactorRewrite,
    ];

    public constructor(private service: IAntlrLanguageService) { }

    private static mapAction(action: ICodeAction): CodeAction {
        const result = new CodeAction(action.title, CodeActionProvider.kindFor(action.kind));
        if (action.edit) {
            result.edit = toVSCodeWorkspaceEdit(action.edit);
        }

        if (action.command) {
            result.command = {
                title: action.command.title,
                command: action.command.command,
                arguments: action.command.arguments,
            };
        }

        if (action.isPreferred !== undefined) {
            result.isPreferred = action.isPreferred;
        }

        if (action.disabled) {
            result.disabled = { reason: action.disabled.reason };
        }

        return result;
    }

    private static kindFor(kind: string): CodeActionKind {
        switch (kind) {
            case CodeActionKind.Refactor.value: {
                return CodeActionKind.Refactor;
            }

            case CodeActionKind.RefactorExtract.value: {
                return CodeActionKind.RefactorExtract;
            }

            case CodeActionKind.RefactorInline.value: {
                return CodeActionKind.RefactorInline;
            }

            case CodeActionKind.RefactorRewrite.value: {
                return CodeActionKind.RefactorRewrite;
            }

            default: {
                return CodeActionKind.Empty;
            }
        }
    }

    public async provideCodeActions(document: TextDocument, range: Range, context: CodeActionContext,
        _token: CancellationToken): Promise<CodeAction[]> {
        const serviceContext: ICodeActionContext = {};
        if (context.only) {
            serviceContext.only = [context.only.value];
        }

        const actions = await this.service.getCodeActions(document.uri.toString(), toServiceRange(range),
            serviceContext);

        return actions.map((action) => {
            return CodeActionProvider.mapAction(action);
        });
    }
}
