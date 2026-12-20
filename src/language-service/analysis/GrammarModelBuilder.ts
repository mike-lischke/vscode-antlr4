/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "node:path";

import type { Grammar, Rule } from "@antlr-ng/antlr-ng";
import { GrammarAST } from "@antlr-ng/antlr-ng";

import { GrammarType, SymbolKind } from "../api/types.js";
import type {
    IDefinition, ILeftRecursionPredicate, IRange, IRuleInfo, ITokenInfo, IVocabularyInfo,
} from "../api/types.js";
import { grammarTokens } from "../syntax/GrammarSyntaxParser.js";
import type { IActionModel, IGrammarModel, IInterpreterDataModel } from "./GrammarModel.js";

/** Converts antlr-ng grammar objects from an analysis run into grammar models. */
export class GrammarModelBuilder {
    /**
     * @param grammars All grammars returned by an antlr-ng analysis run.
     * @param baseDir The base folder for resolving relative grammar file names.
     *
     * @returns The grammar models keyed by normalized grammar file name.
     */
    public static build(grammars: Grammar[], baseDir: string): Map<string, IGrammarModel> {
        const models = new Map<string, IGrammarModel>();
        const mainGrammars = GrammarModelBuilder.mainGrammars(grammars, baseDir);
        const byName = new Map<string, Grammar>();
        for (const grammar of mainGrammars.values()) {
            byName.set(grammar.name, grammar);
        }

        for (const [fileName, grammar] of mainGrammars) {
            const parserGrammar = grammar.isLexer() ? undefined : grammar;
            const lexerGrammar = GrammarModelBuilder.lexerGrammar(grammar, byName);
            const ownLexer = lexerGrammar !== undefined
                && (lexerGrammar === grammar || lexerGrammar === grammar.implicitLexer)
                ? lexerGrammar
                : undefined;
            const lexerData = lexerGrammar ? GrammarModelBuilder.interpreterData(lexerGrammar) : undefined;
            const parserData = parserGrammar ? GrammarModelBuilder.interpreterData(parserGrammar) : undefined;
            let vocabulary: IVocabularyInfo | undefined;
            if (ownLexer) {
                vocabulary = {
                    literalNames: ownLexer.getTokenLiteralNames(),
                    symbolicNames: ownLexer.getTokenSymbolicNames(),
                    maxTokenType: ownLexer.getMaxTokenType(),
                };
            }

            const model: IGrammarModel = {
                fileName,
                type: GrammarModelBuilder.grammarType(grammar),
                name: grammar.name,
                imports: GrammarModelBuilder.imports(grammar),
                dependencyFiles: GrammarModelBuilder.dependencyFiles(grammar, lexerGrammar, baseDir),
                rules: GrammarModelBuilder.rules(parserGrammar, ownLexer),
                tokens: GrammarModelBuilder.tokens(ownLexer, vocabulary),
                channels: [...(ownLexer ? lexerData?.data.channels ?? [] : [])],
                modes: [...(ownLexer ? lexerData?.data.modes ?? [] : [])],
                actions: GrammarModelBuilder.actions(parserGrammar, ownLexer, grammar),
                leftRecursionPredicates: GrammarModelBuilder.leftRecursionPredicates(parserGrammar),
                unreferencedRules: GrammarModelBuilder.unreferencedRules(parserGrammar, ownLexer, grammar),
            };

            if (vocabulary) {
                model.vocabulary = vocabulary;
            }

            if (lexerData) {
                model.lexer = lexerData;
            }
            if (parserData) {
                model.parser = parserData;
            }

            models.set(fileName, model);
        }

        return models;
    }

    private static actions(parserGrammar: Grammar | undefined, lexerGrammar: Grammar | undefined,
        grammar: Grammar): IActionModel[] {
        const actions: IActionModel[] = [];

        const add = (kind: SymbolKind, name: string, ast: GrammarAST): void => {
            const token = ast.token;
            if (!token || token.line < 1) {
                return;
            }

            let description = ast.getText();
            if ((kind === SymbolKind.ParserAction || kind === SymbolKind.LexerAction)
                && /^\{\s*\}$/.test(description)) {
                // Empty action blocks have no code to show and no meaningful navigation target.
                return;
            }
            if (kind === SymbolKind.ParserPredicate || kind === SymbolKind.LexerPredicate) {
                if (description.endsWith("?")) {
                    description = description.substring(0, description.length - 1);
                }
            }

            const action: IActionModel = {
                kind,
                name,
                description,
            };
            const definition = GrammarModelBuilder.actionDefinition(ast, description);
            if (definition) {
                action.definition = definition;
            }
            actions.push(action);
        };

        for (const [name, ast] of grammar.namedActions) {
            add(SymbolKind.GlobalNamedAction, name, ast);
        }
        if (lexerGrammar && lexerGrammar !== grammar) {
            for (const [name, ast] of lexerGrammar.namedActions) {
                add(SymbolKind.GlobalNamedAction, name, ast);
            }
        }

        if (parserGrammar) {
            for (const rule of parserGrammar.rules.values()) {
                for (const ast of rule.namedActions.values()) {
                    add(SymbolKind.LocalNamedAction, rule.name, ast);
                }
                for (const ast of GrammarModelBuilder.blockActions(rule)) {
                    if (ast.astType === "PredAST") {
                        add(SymbolKind.ParserPredicate, "", ast);
                    } else {
                        add(SymbolKind.ParserAction, "", ast);
                    }
                }
            }
        }

        if (lexerGrammar) {
            for (const rule of lexerGrammar.rules.values()) {
                for (const ast of rule.namedActions.values()) {
                    add(SymbolKind.LocalNamedAction, rule.name, ast);
                }
                for (const ast of GrammarModelBuilder.blockActions(rule)) {
                    if (ast.astType === "PredAST") {
                        add(SymbolKind.LexerPredicate, "", ast);
                    } else {
                        add(SymbolKind.LexerAction, "", ast);
                    }
                }
            }
        }

        return actions;
    }

    private static leftRecursionPredicates(parserGrammar: Grammar | undefined): ILeftRecursionPredicate[] {
        const result: ILeftRecursionPredicate[] = [];
        if (!parserGrammar) {
            return result;
        }

        for (const rule of parserGrammar.rules.values()) {
            const candidate = rule as Rule & {
                recOpAlts?: Map<number, { altNum: number; originalAltAST?: GrammarAST; }>;
            };
            const opAlts = candidate.recOpAlts;
            if (!opAlts || opAlts.size === 0) {
                continue;
            }

            // Left-recursive rules are replaced with generated text in rule.actions. The generated precedence
            // predicates are the ones that do not come from a predicate written in the original rule block.
            const sourcePredicates = new Map<string, number>();
            for (const ast of GrammarModelBuilder.blockActions(rule)) {
                if (ast.astType === "PredAST") {
                    const text = ast.getText();
                    sourcePredicates.set(text, (sourcePredicates.get(text) ?? 0) + 1);
                }
            }

            const generatedPredicates: GrammarAST[] = [];
            for (const ast of rule.actions) {
                if (ast.astType !== "PredAST") {
                    continue;
                }

                const text = ast.getText();
                const count = sourcePredicates.get(text) ?? 0;
                if (count > 0) {
                    sourcePredicates.set(text, count - 1);
                } else {
                    generatedPredicates.push(ast);
                }
            }

            const numAlts = rule.getOriginalNumberOfAlts();
            const entries = [...opAlts.values()];
            const aligned = generatedPredicates.length === entries.length;
            entries.forEach((info, index) => {
                if (!info.originalAltAST) {
                    return;
                }

                const range = GrammarModelBuilder.alternativeRange(rule, info.originalAltAST);
                if (!range) {
                    return;
                }

                let predicate = aligned
                    ? generatedPredicates[index].getText()
                    : `{precpred(_ctx, ${numAlts - info.altNum + 1})}?`;
                if (predicate.startsWith("{") && predicate.endsWith("}?")) {
                    predicate = predicate.slice(1, -2);
                }

                result.push({ range, predicate });
            });
        }

        return result;
    }

    private static alternativeRange(rule: Rule, alt: GrammarAST): IRange | undefined {
        const tokenStream = rule.g.originalTokenStream;
        const startIndex = alt.getTokenStartIndex();
        const stopIndex = alt.getTokenStopIndex();
        if (startIndex < 0 || stopIndex < startIndex || stopIndex >= tokenStream.size) {
            return undefined;
        }

        const startToken = tokenStream.get(startIndex);
        const stopToken = tokenStream.get(stopIndex);
        if (startToken.line < 1 || stopToken.line < 1) {
            return undefined;
        }

        return {
            start: {
                line: startToken.line - 1,
                character: Math.max(startToken.column, 0),
            },
            end: {
                line: stopToken.line - 1,
                character: Math.max(stopToken.column, 0) + (stopToken.text?.length ?? 0),
            },
        };
    }

    private static blockActions(rule: Rule): GrammarAST[] {
        const result: GrammarAST[] = [];
        const block = GrammarModelBuilder.ruleBlock(rule);
        if (block) {
            GrammarModelBuilder.collectActions(block, result);
        }

        return result;
    }

    private static collectActions(node: GrammarAST, result: GrammarAST[]): void {
        if (node.astType === "ActionAST" || node.astType === "PredAST") {
            result.push(node);
        }

        for (const child of node.children) {
            if (child instanceof GrammarAST) {
                GrammarModelBuilder.collectActions(child, result);
            }
        }
    }

    /**
     * Returns the AST of a rule as it was written in the grammar. antlr-ng replaces left-recursive rules with a
     * transformed rule whose action and predicate tokens point into generated text, not into the grammar file.
     *
     * @param rule The rule to get the source AST for.
     *
     * @returns The original rule AST.
     */
    private static originalRuleAST(rule: Rule): GrammarAST {
        const candidate = rule as Rule & { getOriginalAST?: () => GrammarAST; };
        if (typeof candidate.getOriginalAST === "function") {
            return candidate.getOriginalAST();
        }

        return rule.ast;
    }

    private static ruleBlock(rule: Rule): GrammarAST | undefined {
        const ast = GrammarModelBuilder.originalRuleAST(rule);
        for (const child of ast.children) {
            if (child instanceof GrammarAST && child.getType() === grammarTokens.BLOCK) {
                return child;
            }
        }

        return undefined;
    }

    private static actionDefinition(ast: GrammarAST, text: string): IDefinition | undefined {
        const token = ast.token;
        if (!token || token.line < 1) {
            return undefined;
        }

        const lines = text.split("\n");
        const startLine = token.line - 1;
        const startCharacter = Math.max(token.column, 0);
        const lastLine = lines[lines.length - 1];
        const endCharacter = lines.length === 1
            ? startCharacter + Array.from(lines[0]).length
            : Array.from(lastLine).length;

        return {
            text,
            range: {
                start: { line: startLine, character: startCharacter },
                end: { line: startLine + lines.length - 1, character: endCharacter },
            },
        };
    }

    private static dependencyFiles(grammar: Grammar, lexerGrammar: Grammar | undefined,
        baseDir: string): string[] {
        const files = new Set<string>();
        const add = (candidate: Grammar): void => {
            files.add(path.resolve(baseDir, candidate.fileName));
        };

        for (const imported of grammar.getAllImportedGrammars()) {
            add(imported);
        }

        if (lexerGrammar && lexerGrammar !== grammar && lexerGrammar !== grammar.implicitLexer) {
            add(lexerGrammar);
        }

        return [...files];
    }

    private static grammarType(grammar: Grammar): GrammarType {
        if (grammar.isCombined()) {
            return GrammarType.Combined;
        }
        if (grammar.isLexer()) {
            return GrammarType.Lexer;
        }
        if (grammar.isParser()) {
            return GrammarType.Parser;
        }

        return GrammarType.Unknown;
    }

    private static imports(grammar: Grammar): string[] {
        const imports = new Set<string>();
        for (const imported of grammar.getImportedGrammars()) {
            imports.add(imported.name);
        }

        const tokenVocab = grammar.getOptionString("tokenVocab");
        if (tokenVocab) {
            imports.add(tokenVocab);
        }

        return [...imports];
    }

    private static interpreterData(grammar: Grammar): IInterpreterDataModel | undefined {
        if (!grammar.atn) {
            return undefined;
        }

        try {
            const data = grammar.createInterpreterData();
            const predicates = GrammarModelBuilder.predicates(grammar);

            return {
                data,
                predicates: predicates.texts,
            };
        } catch {
            return undefined;
        }
    }

    private static lexerGrammar(grammar: Grammar, byName: Map<string, Grammar>): Grammar | undefined {
        if (grammar.isLexer()) {
            return grammar;
        }
        if (grammar.isCombined()) {
            return grammar.implicitLexer;
        }

        for (const imported of grammar.getAllImportedGrammars()) {
            if (imported.isLexer()) {
                return imported;
            }
            if (imported.isCombined() && imported.implicitLexer) {
                return imported.implicitLexer;
            }
        }

        const tokenVocab = grammar.getOptionString("tokenVocab");
        if (tokenVocab) {
            const vocabName = path.basename(tokenVocab.replaceAll("\\", "/"));
            const candidate = byName.get(vocabName);
            if (candidate?.isLexer()) {
                return candidate;
            }
            if (candidate?.isCombined()) {
                return candidate.implicitLexer;
            }
        }

        return undefined;
    }

    private static mainGrammars(grammars: Grammar[], baseDir: string): Map<string, Grammar> {
        const result = new Map<string, Grammar>();
        for (const grammar of grammars) {
            // Implicit lexer grammars share the file name of their combined grammar.
            if (grammar.originalGrammar) {
                continue;
            }

            const fileName = path.resolve(baseDir, grammar.fileName);
            if (!result.has(fileName)) {
                result.set(fileName, grammar);
            }
        }

        return result;
    }

    private static predicates(grammar: Grammar): { entries: GrammarAST[]; texts: string[]; } {
        const sorted = [...grammar.sempreds.entries()].sort((lhs, rhs) => {
            return lhs[1] - rhs[1];
        });

        let maxIndex = -1;
        for (const [, index] of sorted) {
            maxIndex = Math.max(maxIndex, index);
        }

        const entries = new Array<GrammarAST>(maxIndex + 1).fill(new GrammarAST(0));
        const texts = new Array<string>(maxIndex + 1).fill("");
        for (const [predicate, index] of sorted) {
            entries[index] = predicate;

            let text = predicate.getText();
            if (text.endsWith("?")) {
                text = text.substring(0, text.length - 1);
            }
            texts[index] = text;
        }

        return { entries, texts };
    }

    private static rules(parserGrammar: Grammar | undefined, lexerGrammar: Grammar | undefined): IRuleInfo[] {
        const rules: IRuleInfo[] = [];
        if (parserGrammar) {
            const parserRules = [...parserGrammar.rules.values()].sort((lhs, rhs) => {
                return lhs.index - rhs.index;
            });
            for (const rule of parserRules) {
                const info: IRuleInfo = {
                    name: rule.name,
                    kind: SymbolKind.ParserRule,
                    index: rule.index,
                };
                const definition = GrammarModelBuilder.ruleDefinition(rule);
                if (definition) {
                    info.definition = definition;
                }
                rules.push(info);
            }
        }

        if (lexerGrammar) {
            const lexerRules = [...lexerGrammar.rules.values()].sort((lhs, rhs) => {
                return lhs.index - rhs.index;
            });
            for (const rule of lexerRules) {
                const fragment = rule.isFragment();
                const info: IRuleInfo = {
                    name: rule.name,
                    kind: fragment ? SymbolKind.FragmentLexerToken : SymbolKind.LexerRule,
                    index: rule.index,
                };
                if (fragment) {
                    info.fragment = true;
                }
                if (rule.mode !== undefined) {
                    info.mode = rule.mode;
                }
                const definition = GrammarModelBuilder.ruleDefinition(rule);
                if (definition) {
                    info.definition = definition;
                }
                rules.push(info);
            }
        }

        return rules;
    }

    private static tokens(lexerGrammar: Grammar | undefined, vocabulary: IVocabularyInfo | undefined): ITokenInfo[] {
        if (!vocabulary) {
            return [];
        }

        const tokens: ITokenInfo[] = [];
        for (let i = 0; i <= vocabulary.maxTokenType; ++i) {
            const symbolic = vocabulary.symbolicNames[i] ?? null;
            const literal = vocabulary.literalNames[i] ?? null;
            if (!symbolic && !literal) {
                continue;
            }

            const tokenName = symbolic ?? literal ?? String(i);
            const token: ITokenInfo = { name: tokenName, type: i };
            if (literal) {
                token.literal = literal;
            }

            if (symbolic) {
                const rule = lexerGrammar?.rules.get(symbolic);
                if (rule) {
                    const definition = GrammarModelBuilder.ruleDefinition(rule);
                    if (definition) {
                        token.definition = definition;
                    }
                }
            }

            tokens.push(token);
        }

        return tokens;
    }

    private static ruleDefinition(rule: Rule): IDefinition | undefined {
        const nameNode = rule.ast.children[0] as GrammarAST | undefined;
        const nameTokenIndex = nameNode?.token?.tokenIndex;
        if (nameTokenIndex === undefined || nameTokenIndex < 0) {
            return undefined;
        }

        const tokenStream = rule.g.originalTokenStream;
        let startIndex = nameTokenIndex;
        for (const modifier of rule.modifiers ?? []) {
            const modifierIndex = modifier.token?.tokenIndex;
            if (modifierIndex !== undefined && modifierIndex >= 0) {
                startIndex = Math.min(startIndex, modifierIndex);
            }
        }

        if (startIndex >= tokenStream.size) {
            return undefined;
        }

        const startToken = tokenStream.get(startIndex);
        if (startToken.line < 1) {
            return undefined;
        }

        let endIndex = nameTokenIndex;
        for (let i = nameTokenIndex + 1; i < tokenStream.size; ++i) {
            if (tokenStream.get(i).text === ";") {
                endIndex = i;

                break;
            }
        }

        const endToken = tokenStream.get(endIndex);
        let text = "";
        for (let i = startIndex; i <= endIndex; ++i) {
            text += tokenStream.get(i).text ?? "";
        }

        return {
            text,
            range: {
                start: {
                    line: startToken.line - 1,
                    character: Math.max(startToken.column, 0),
                },
                end: {
                    line: endToken.line - 1,
                    character: Math.max(endToken.column, 0) + (endToken.text?.length ?? 0),
                },
            },
        };
    }

    private static unreferencedRules(parserGrammar: Grammar | undefined, lexerGrammar: Grammar | undefined,
        grammar: Grammar): string[] {
        const referenced = new Set<string>();
        const collect = (candidate: Grammar | undefined): void => {
            if (!candidate) {
                return;
            }
            for (const rule of candidate.rules.values()) {
                for (let i = 1; i < rule.alt.length; ++i) {
                    const alt = rule.alt[i];
                    for (const name of alt.ruleRefs.keys()) {
                        referenced.add(name);
                    }
                    for (const name of alt.tokenRefs.keys()) {
                        referenced.add(name);
                    }
                }
            }
        };

        collect(parserGrammar);
        collect(lexerGrammar);
        for (const imported of grammar.getAllImportedGrammars()) {
            collect(imported);
        }

        const result: string[] = [];
        const seen = new Set<string>();
        const add = (candidate: Grammar | undefined): void => {
            if (!candidate) {
                return;
            }
            for (const rule of candidate.rules.values()) {
                if (!referenced.has(rule.name) && !seen.has(rule.name)) {
                    seen.add(rule.name);
                    result.push(rule.name);
                }
            }
        };

        add(parserGrammar);
        add(lexerGrammar);

        return result;
    }
}
