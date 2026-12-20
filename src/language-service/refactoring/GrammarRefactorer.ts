/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    ICodeAction, ICodeActionContext, IImprovement, IPosition, IPrecedenceTable, IRange, IRefactoringRequest,
    IRefactoringResult,
} from "../api/types.js";
import { GrammarSyntaxParser } from "../syntax/GrammarSyntaxParser.js";
import { ExtractRuleRefactoring } from "./ExtractRuleRefactoring.js";
import { GrammarCompositionRefactoring } from "./GrammarCompositionRefactoring.js";
import { InlineRuleRefactoring } from "./InlineRuleRefactoring.js";
import { LeftFactorRefactoring } from "./LeftFactorRefactoring.js";
import { LeftRecursionRefactoring } from "./LeftRecursionRefactoring.js";
import { PrecedenceTableRefactoring } from "./PrecedenceTableRefactoring.js";
import type { IRefactoringContext, IRefactoringFileLoader } from "./RefactoringTypes.js";

/** Options that influence how refactorings treat rule definitions. */
export interface IRefactoringOptions {
    /** Keep the rule definition when inlining all references (for example when other grammars depend on it). */
    keepRule?: boolean;

    /** Loader for grammar files accessed by operations that span multiple grammars. */
    fileLoader?: IRefactoringFileLoader;
}

/** Entry point for grammar refactorings: computes code actions and applies refactoring requests. */
export class GrammarRefactorer {
    private static readonly contextCache = new Map<string, {
        text: string;
        context: IRefactoringContext;
    }>();
    private static readonly contextCacheLimit = 8;
    /**
     * Computes all code actions that are applicable at the given range.
     *
     * @param uri The document URI.
     * @param text The document text.
     * @param range The selected range or cursor position.
     * @param context Additional code action context.
     * @param options Refactoring options.
     *
     * @returns The applicable code actions, including disabled ones with a refusal reason.
     */
    public static getCodeActions(uri: string, text: string, range: IRange, context?: ICodeActionContext,
        options?: IRefactoringOptions): ICodeAction[] {
        const refactoringContext = GrammarRefactorer.createContext(uri, text);
        if (!refactoringContext) {
            return [];
        }

        const isEmpty = range.start.line === range.end.line
            && range.start.character === range.end.character;

        const actions = isEmpty
            ? [
                ...InlineRuleRefactoring.analyze(refactoringContext, range.start, options),
                ...LeftFactorRefactoring.analyze(refactoringContext, range.start),
                ...LeftRecursionRefactoring.analyze(refactoringContext, range.start),
            ]
            : ExtractRuleRefactoring.analyze(refactoringContext, range);

        return actions.filter((action) => {
            return GrammarRefactorer.matchesOnly(action.kind, context?.only);
        });
    }

    /**
     * Applies a refactoring request and returns the resulting workspace edit.
     *
     * @param uri The document URI.
     * @param text The document text.
     * @param request The refactoring request.
     * @param options Refactoring options.
     *
     * @returns The workspace edit or the reason why the refactoring was refused.
     */
    public static applyRequest(uri: string, text: string, request: IRefactoringRequest,
        options?: IRefactoringOptions): IRefactoringResult {
        const refactoringContext = GrammarRefactorer.createContext(uri, text);
        if (!refactoringContext) {
            return { reason: "The grammar could not be parsed." };
        }

        switch (request.kind) {
            case "extractRule": {
                return ExtractRuleRefactoring.apply(refactoringContext, request);
            }

            case "inlineRule": {
                const inlineRequest = options?.keepRule !== undefined && request.keepRule === undefined
                    ? { ...request, keepRule: options.keepRule }
                    : request;

                return InlineRuleRefactoring.apply(refactoringContext, inlineRequest);
            }

            case "leftFactor": {
                return LeftFactorRefactoring.apply(refactoringContext, request);
            }

            case "toLeftRecursion":
            case "toPrecedenceCascade":
            case "toEbnfLoops":
            case "rightRecursionToLoops": {
                return LeftRecursionRefactoring.apply(refactoringContext, request);
            }

            case "precedenceTable": {
                return PrecedenceTableRefactoring.apply(refactoringContext, request);
            }

            case "splitGrammar": {
                return GrammarCompositionRefactoring.applySplit(refactoringContext, request, options?.fileLoader);
            }

            case "combineGrammar": {
                return GrammarCompositionRefactoring.applyCombine(refactoringContext, request, options?.fileLoader);
            }

            case "inlineImports": {
                return GrammarCompositionRefactoring.applyInlineImports(refactoringContext, options?.fileLoader);
            }

            case "extractRulesToGrammar": {
                return GrammarCompositionRefactoring.applyExtractRules(refactoringContext, request,
                    options?.fileLoader);
            }
        }
    }

    /**
     * Returns the precedence table of the parser rule at the given position.
     *
     * @param uri The document URI.
     * @param text The document text.
     * @param position The cursor position.
     *
     * @returns The precedence table, if a parser rule is at the position.
     */
    public static getPrecedenceTable(uri: string, text: string, position: IPosition):
        IPrecedenceTable | undefined {
        const refactoringContext = GrammarRefactorer.createContext(uri, text);
        if (!refactoringContext) {
            return undefined;
        }

        return PrecedenceTableRefactoring.getTable(refactoringContext, position);
    }

    /**
     * Collects the grammar improvements of a document. Improvements are structural changes anchored at a block or
     * rule; they are separate from style refactorings such as extract or inline.
     *
     * @param uri The document URI.
     * @param text The document text.
     *
     * @returns The improvements found in the document.
     */
    public static getImprovements(uri: string, text: string): IImprovement[] {
        const refactoringContext = GrammarRefactorer.createContext(uri, text);
        if (!refactoringContext) {
            return [];
        }

        return [
            ...LeftFactorRefactoring.improvements(refactoringContext),
            ...LeftRecursionRefactoring.improvements(refactoringContext),
        ];
    }

    private static createContext(uri: string, text: string): IRefactoringContext | undefined {
        const cached = GrammarRefactorer.contextCache.get(uri);
        if (cached?.text === text) {
            GrammarRefactorer.contextCache.delete(uri);
            GrammarRefactorer.contextCache.set(uri, cached);

            return cached.context;
        }

        try {
            const syntax = new GrammarSyntaxParser();
            syntax.setText(text);
            const context: IRefactoringContext = { uri, text, syntax, tree: syntax.parse() };
            GrammarRefactorer.contextCache.delete(uri);
            GrammarRefactorer.contextCache.set(uri, { text, context });
            if (GrammarRefactorer.contextCache.size > GrammarRefactorer.contextCacheLimit) {
                const oldest = GrammarRefactorer.contextCache.keys().next().value;
                if (oldest !== undefined) {
                    GrammarRefactorer.contextCache.delete(oldest);
                }
            }

            return context;
        } catch {
            GrammarRefactorer.contextCache.delete(uri);

            return undefined;
        }
    }

    private static matchesOnly(kind: string, only?: string[]): boolean {
        if (!only || only.length === 0) {
            return true;
        }

        return only.some((entry) => {
            return kind === entry || kind.startsWith(`${entry}.`);
        });
    }
}
