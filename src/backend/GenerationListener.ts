/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";

import { IssueCode, IssueSeverity, ToolListener } from "@antlr-ng/antlr-ng";
import type { ErrorManager, Issue } from "@antlr-ng/antlr-ng";

import { DiagnosticType, IDiagnosticEntry } from "../types.js";
import type { SourceContext } from "./SourceContext.js";

/**
 * Receives issues from an antlr-ng generation run and converts them into the diagnostics of the participating
 * grammar contexts. Issues without a grammar file are collected separately, because they usually indicate a tool
 * failure (e.g. an internal error) rather than a grammar problem.
 */
export class GenerationListener extends ToolListener {
    public readonly toolErrors: string[] = [];

    private contexts: Set<SourceContext>;
    private baseDir: string;

    public constructor(contexts: Set<SourceContext>, errorManager: ErrorManager, baseDir: string) {
        super(errorManager);
        this.contexts = contexts;
        this.baseDir = baseDir;

        contexts.forEach((context) => {
            context.diagnostics.length = 0;
        });
    }

    public override info(_msg: string): void {
        // The extension reports progress through its own UI and does not forward antlr-ng info messages.
    }

    public override error(issue: Issue): void {
        this.addIssue(issue);
    }

    public override warning(issue: Issue): void {
        this.addIssue(issue);
    }

    public addIssue(issue: Issue): void {
        if (!issue.fileName) {
            this.toolErrors.push(issue.message);

            return;
        }

        const context = this.findContext(issue.fileName);
        if (!context) {
            return;
        }

        const isWarning = issue.severity === IssueSeverity.Warning
            || issue.severity === IssueSeverity.WarningOneOff;
        const row = issue.line > 0 ? issue.line : 1;
        const column = issue.column >= 0 ? issue.column : 0;
        const message = issue.code === IssueCode.LeftRecursionCycles
            ? "The following sets of rules are mutually left-recursive"
            : issue.message;
        const diagnostic: IDiagnosticEntry = {
            type: isWarning ? DiagnosticType.Warning : DiagnosticType.Error,
            message,
            range: {
                start: {
                    row,
                    column,
                },
                end: {
                    row: issue.endLine ?? row,
                    column: issue.endColumn ?? column + 1,
                },
            },
        };

        context.diagnostics.push(diagnostic);
    }

    private findContext(fileName: string): SourceContext | undefined {
        const target = this.resolvePath(fileName);
        for (const context of this.contexts) {
            if (this.resolvePath(context.fileName) === target) {
                return context;
            }
        }

        // Imported or generated grammar files can be reported by their base name only.
        const normalized = fileName.replaceAll("\\", "/");
        for (const context of this.contexts) {
            const candidate = context.fileName.replaceAll("\\", "/");
            if (normalized === candidate || normalized.endsWith(`/${candidate}`)
                || candidate.endsWith(`/${normalized}`)) {
                return context;
            }
        }

        return undefined;
    }

    private resolvePath(fileName: string): string {
        return path.resolve(this.baseDir, fileName).replaceAll("\\", "/");
    }
}
