/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "node:path";

import type { Grammar, Issue } from "@antlr-ng/antlr-ng";
import { defineConfig, IssueCode, IssueSeverity, Tool } from "@antlr-ng/antlr-ng";

import type { ICancellationToken, IDiagnostic } from "../api/types.js";
import { DiagnosticSeverity } from "../api/types.js";
import type { IGrammarModel } from "./GrammarModel.js";
import { GrammarModelBuilder } from "./GrammarModelBuilder.js";
import { NodeFileSystem } from "./NodeFileSystem.js";
import { defaultTargetLanguageNames, isDefaultTargetLanguage } from "./target-generators.js";

/** Input for an antlr-ng analysis run. */
export interface IAntlrNgAnalysisRequest {
    /** The folder used to resolve relative grammar file names in issues. */
    baseDir: string;

    /** The grammar files to analyze. Dependencies (imports, token vocabularies) are resolved by antlr-ng. */
    grammarFiles: string[];

    /** The directory used to resolve imported grammars and token vocabularies. */
    libDir: string;

    /** In-memory content for grammar files, keyed by their file name. */
    sourceOverrides: Map<string, string>;
}

/** Fast analysis phase: processed grammars and all reported issues without the derived model. */
export interface IGrammarDiagnosticsAnalysis {
    /** All processed grammars, including implicit lexer grammars and imports. */
    grammars: Grammar[];

    /** Issues reported by antlr-ng, in emission order. */
    issues: Issue[];

    /** Diagnostics grouped by normalized grammar file name. */
    diagnosticsByFile: Map<string, IDiagnostic[]>;

    /** Grammar models, present only after the deferred model phase completed. */
    models?: Map<string, IGrammarModel>;
}

/** Full result of an antlr-ng analysis run, independent of target code generation. */
export interface IGrammarAnalysis extends IGrammarDiagnosticsAnalysis {
    /** Grammar metadata and interpreter data keyed by normalized grammar file name. */
    models: Map<string, IGrammarModel>;
}

/** Runs antlr-ng grammar analysis in memory and maps the reported issues to language service diagnostics. */
export class AntlrNgAnalyzer {
    private static mapIssue(issue: Issue): IDiagnostic {
        const isWarning = issue.severity === IssueSeverity.Warning
            || issue.severity === IssueSeverity.WarningOneOff;
        const row = issue.line > 0 ? issue.line : 1;
        const column = issue.column >= 0 ? issue.column : 0;
        const endRow = issue.endLine ?? row;
        const message = issue.code === IssueCode.LeftRecursionCycles
            ? "The following sets of rules are mutually left-recursive"
            : issue.message;

        return {
            range: {
                start: {
                    line: row - 1,
                    character: column,
                },
                end: {
                    line: Math.max(endRow - 1, 0),
                    character: issue.endColumn ?? column + 1,
                },
            },
            severity: isWarning ? DiagnosticSeverity.Warning : DiagnosticSeverity.Error,
            message,
            source: "antlr-ng",
        };
    }

    private static resolveIssueFile(issue: Issue, baseDir: string, knownFiles: string[],
        fallbackFile: string): string {
        if (!issue.fileName) {
            return fallbackFile;
        }

        const normalized = issue.fileName.replaceAll("\\", "/");
        const resolved = path.resolve(baseDir, issue.fileName);
        const known = knownFiles.find((file) => {
            return AntlrNgAnalyzer.sameFile(file, resolved);
        });
        if (known) {
            return known;
        }

        // Imported or generated grammar files can be reported by their base name only.
        const byName = knownFiles.find((file) => {
            const candidate = file.replaceAll("\\", "/");

            return normalized === candidate || normalized.endsWith(`/${candidate}`)
                || candidate.endsWith(`/${normalized}`);
        });
        if (byName) {
            return byName;
        }

        return resolved;
    }

    private static sameFile(lhs: string, rhs: string): boolean {
        return path.normalize(lhs).replaceAll("\\", "/") === path.normalize(rhs).replaceAll("\\", "/");
    }

    private static addTargetLanguageDiagnostics(grammars: Grammar[], diagnosticsByFile: Map<string, IDiagnostic[]>,
        baseDir: string): void {
        const seen = new Set<string>();
        for (const grammar of grammars) {
            if (grammar.originalGrammar) {
                continue;
            }

            const language = grammar.getOptionString("language");
            if (!language || language.toLowerCase() === "none" || isDefaultTargetLanguage(language)) {
                continue;
            }

            const fileName = path.resolve(baseDir, grammar.fileName);
            const key = `${fileName}:${language}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);

            const token = grammar.ast.getOptionAST("language")?.token;
            const row = token && token.line > 0 ? token.line : 1;
            const column = token && token.column >= 0 ? token.column : 0;
            const available = defaultTargetLanguageNames().join(", ");
            const diagnostic: IDiagnostic = {
                range: {
                    start: { line: row - 1, character: column },
                    end: { line: row - 1, character: column + (token?.text?.length ?? language.length) },
                },
                severity: DiagnosticSeverity.Error,
                message: `No target generator is available for language "${language}". Target generators can be ` +
                    `installed separately if one exists for this language (default generators: ${available}).`,
                source: "antlr-ng",
            };

            let diagnostics = diagnosticsByFile.get(fileName);
            if (!diagnostics) {
                diagnostics = [];
                diagnosticsByFile.set(fileName, diagnostics);
            }
            diagnostics.push(diagnostic);
        }
    }

    /**
     * Runs the fast analysis phase: grammar processing and diagnostics, without building the derived grammar model.
     *
     * @param request The analysis input.
     * @param token An optional cancellation token, checked before and after the analysis run.
     *
     * @returns The processed grammars and diagnostics grouped by file.
     */
    public analyzeDiagnostics(request: IAntlrNgAnalysisRequest,
        token?: ICancellationToken): IGrammarDiagnosticsAnalysis {
        const empty: IGrammarDiagnosticsAnalysis = {
            grammars: [],
            issues: [],
            diagnosticsByFile: new Map<string, IDiagnostic[]>(),
        };

        if (token?.isCancellationRequested) {
            return empty;
        }

        const tool = new Tool(new NodeFileSystem(request.sourceOverrides));
        const configuration = defineConfig({
            grammarFiles: request.grammarFiles,
            lib: request.libDir,
        });
        const result = tool.analyze(configuration);

        if (token?.isCancellationRequested) {
            return empty;
        }

        const diagnosticsByFile = new Map<string, IDiagnostic[]>();
        const knownFiles = request.grammarFiles.map((fileName) => {
            return path.resolve(request.baseDir, fileName);
        });
        const fallbackFile = knownFiles[0] ?? path.resolve(request.baseDir);

        for (const issue of result.issues) {
            if (token?.isCancellationRequested) {
                break;
            }

            const fileName = AntlrNgAnalyzer.resolveIssueFile(issue, request.baseDir, knownFiles, fallbackFile);
            let diagnostics = diagnosticsByFile.get(fileName);
            if (!diagnostics) {
                diagnostics = [];
                diagnosticsByFile.set(fileName, diagnostics);
            }

            diagnostics.push(AntlrNgAnalyzer.mapIssue(issue));
        }

        if (!token?.isCancellationRequested) {
            AntlrNgAnalyzer.addTargetLanguageDiagnostics(result.grammars, diagnosticsByFile, request.baseDir);
        }

        return {
            grammars: result.grammars,
            issues: result.issues,
            diagnosticsByFile,
        };
    }

    /**
     * Builds the derived grammar model in the deferred analysis phase.
     *
     * @param analysis The result of the fast diagnostics phase.
     * @param baseDir The base folder for resolving relative grammar file names.
     * @param token An optional cancellation token, checked before building the model.
     *
     * @returns The grammar models keyed by normalized grammar file name.
     */
    public buildModels(analysis: IGrammarDiagnosticsAnalysis, baseDir: string,
        token?: ICancellationToken): Map<string, IGrammarModel> {
        if (token?.isCancellationRequested) {
            return new Map();
        }

        return GrammarModelBuilder.build(analysis.grammars, baseDir);
    }

    /**
     * Runs both analysis phases without generating target code or writing files.
     *
     * @param request The analysis input.
     * @param token An optional cancellation token, checked before and after the analysis run.
     *
     * @returns The complete analysis result with diagnostics and grammar models.
     */
    public analyze(request: IAntlrNgAnalysisRequest, token?: ICancellationToken): IGrammarAnalysis {
        const diagnostics = this.analyzeDiagnostics(request, token);
        const models = this.buildModels(diagnostics, request.baseDir, token);

        return { ...diagnostics, models };
    }
}
