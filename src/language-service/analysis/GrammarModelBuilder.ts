/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "node:path";

import type { Grammar, Rule } from "@antlr-ng/antlr-ng";
import { GrammarAST } from "@antlr-ng/antlr-ng";

import { GrammarType, SymbolKind } from "../api/types.js";
import type { IDefinition, IRuleInfo, ITokenInfo, IVocabularyInfo } from "../api/types.js";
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
                for (const ast of rule.actions) {
                    if (ast.astType !== "PredAST") {
                        add(SymbolKind.ParserAction, "", ast);
                    }
                }
            }

            const predicates = GrammarModelBuilder.predicates(parserGrammar);
            for (const predicate of predicates.entries) {
                add(SymbolKind.ParserPredicate, "", predicate);
            }
        }

        if (lexerGrammar) {
            for (const rule of lexerGrammar.rules.values()) {
                for (const ast of rule.namedActions.values()) {
                    add(SymbolKind.LocalNamedAction, rule.name, ast);
                }
                for (const ast of rule.actions) {
                    if (ast.astType !== "PredAST") {
                        add(SymbolKind.LexerAction, "", ast);
                    }
                }
            }

            const predicates = GrammarModelBuilder.predicates(lexerGrammar);
            for (const predicate of predicates.entries) {
                add(SymbolKind.LexerPredicate, "", predicate);
            }
        }

        return actions;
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
