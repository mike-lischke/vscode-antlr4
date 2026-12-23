/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { defineConfig, GrammarAST, GrammarASTWithOptions, Tool } from "@antlr-ng/antlr-ng";
import type { Grammar, Rule } from "@antlr-ng/antlr-ng";
import { ParserRuleContext, TerminalNode } from "antlr4ng";

import { GrammarSyntaxParser, grammarRules, grammarTokens } from "../language-service/syntax/GrammarSyntaxParser.js";
import { AntlrNgFileSystem } from "./AntlrNgFileSystem.js";
import { BackendUtils } from "./BackendUtils.js";
import { GrammarDebugModel } from "./GrammarDebugModel.js";
import type { IGrammarDebugRange } from "./GrammarDebugModel.js";
import type { SourceContext } from "./SourceContext.js";

interface IFragment {
    entries: number[];
    exits: number[];
}

interface IDebugToken {
    line: number;
    column: number;
    start: number;
    stop: number;
    text?: string;
}

interface IAlternativeList {
    alternatives: ParserRuleContext[];
}

/** Builds the railroad-diagram-like debugger graph from the loaded grammar contexts and an antlr-ng analysis. */
export class GrammarDebugModelBuilder {
    /**
     * Builds a debug model for the given grammar contexts. The first context is the main grammar, all others are
     * its dependencies.
     *
     * @param contexts The loaded grammar contexts (main grammar first).
     *
     * @returns The debug model, or undefined when the grammar cannot be analyzed.
     */
    public static build(contexts: SourceContext[]): GrammarDebugModel | undefined {
        if (contexts.length === 0) {
            return undefined;
        }

        const mainFile = path.resolve(contexts[0].fileName);
        const overrides = new Map<string, string>();
        const syntaxTrees = new Map<string, ParserRuleContext>();
        for (const context of contexts) {
            const resolved = path.resolve(context.fileName);
            overrides.set(resolved, context.sourceText);

            const parser = new GrammarSyntaxParser();
            parser.setText(context.sourceText);
            try {
                syntaxTrees.set(context.fileName, parser.parse());
            } catch {
                // Ignore grammars that cannot be parsed. They don't contribute debug rules.
            }
        }

        const grammarFiles = new Set<string>();
        for (const context of contexts) {
            grammarFiles.add(path.resolve(context.fileName));
        }
        for (const context of contexts) {
            const tree = syntaxTrees.get(context.fileName);
            if (!tree) {
                continue;
            }

            for (const vocabName of GrammarDebugModelBuilder.tokenVocabNames(tree)) {
                const vocabFile = GrammarDebugModelBuilder.findTokenVocabFile(vocabName, context.fileName, contexts);
                if (vocabFile) {
                    grammarFiles.add(vocabFile);
                }
            }
        }

        let parserGrammar: Grammar | undefined;
        try {
            const tool = new Tool(new AntlrNgFileSystem(overrides));
            const result = tool.analyze(defineConfig({
                grammarFiles: [...grammarFiles],
                lib: path.dirname(mainFile),
            }));
            parserGrammar = result.grammars.find((grammar) => {
                return !grammar.isLexer() && grammar.rules.size > 0
                    && path.resolve(grammar.fileName) === mainFile;
            }) ?? result.grammars.find((grammar) => {
                return !grammar.isLexer() && grammar.rules.size > 0;
            });
        } catch {
            return undefined;
        }

        if (!parserGrammar) {
            return undefined;
        }

        const model = new GrammarDebugModel();
        const statesByLocation = GrammarDebugModelBuilder.collectStateLocations(parserGrammar);
        const ruleIndices = new Map<string, number>();
        for (const [name, rule] of parserGrammar.rules) {
            ruleIndices.set(name, rule.index);
        }

        const builtRules = new Set<number>();
        for (const context of contexts) {
            const tree = syntaxTrees.get(context.fileName);
            if (!tree) {
                continue;
            }

            for (const ruleContext of GrammarDebugModelBuilder.parserRuleSpecs(tree)) {
                const nameToken = GrammarDebugModelBuilder.directTerminal(ruleContext, grammarTokens.RULE_REF);
                if (!nameToken) {
                    continue;
                }

                const ruleName = nameToken.getText();
                const ruleIndex = ruleIndices.get(ruleName);
                if (ruleIndex === undefined || builtRules.has(ruleIndex)) {
                    continue;
                }

                const rule = parserGrammar.rules.get(ruleName);
                if (!rule) {
                    continue;
                }

                const startStateNumber = parserGrammar.atn?.ruleToStartState[ruleIndex]?.stateNumber;
                const stopStateNumber = parserGrammar.atn?.ruleToStopState[ruleIndex]?.stateNumber;
                GrammarDebugModelBuilder.buildRule(model, rule, ruleIndex, ruleContext, context.fileName,
                    statesByLocation, ruleIndices, startStateNumber, stopStateNumber);
                builtRules.add(ruleIndex);
            }
        }

        return model;
    }

    private static buildRule(model: GrammarDebugModel, rule: Rule, ruleIndex: number,
        ruleContext: ParserRuleContext, source: string,
        statesByLocation: Map<string, number[]>, ruleIndices: Map<string, number>,
        startStateNumber: number | undefined, stopStateNumber: number | undefined): void {
        const ruleName = rule.name;
        const nameToken = GrammarDebugModelBuilder.directTerminal(ruleContext, grammarTokens.RULE_REF)!.symbol;
        const semicolonToken = GrammarDebugModelBuilder.directTerminal(ruleContext, grammarTokens.SEMI)?.symbol;
        if (!semicolonToken) {
            return;
        }

        const startNodeId = model.createNode(ruleIndex, ruleName, "ruleStart", ruleName, source,
            GrammarDebugModelBuilder.tokenRange(nameToken));
        const endNodeId = model.createNode(ruleIndex, ruleName, "ruleEnd", ";", source,
            GrammarDebugModelBuilder.tokenRange(semicolonToken));

        const statesForTokens = (tokens: IDebugToken[]): number[] => {
            const result: number[] = [];
            for (const token of tokens) {
                const states = statesByLocation.get(GrammarDebugModelBuilder.locationKey(source, token.line,
                    token.column));
                if (states) {
                    for (const state of states) {
                        if (!result.includes(state)) {
                            result.push(state);
                        }
                    }
                }
            }

            return result;
        };

        const addStateMapping = (nodeId: number, tokens: IDebugToken[]): void => {
            for (const state of statesForTokens(tokens)) {
                model.addStateNode(state, nodeId);
            }
        };

        const connect = (froms: number[], tos: number[]): void => {
            for (const from of froms) {
                for (const to of tos) {
                    model.addEdge(from, to);
                }
            }
        };

        const contextTokens = (context: ParserRuleContext): IDebugToken[] => {
            const result: IDebugToken[] = [];
            const collect = (node: ParserRuleContext | TerminalNode): void => {
                if (node instanceof TerminalNode) {
                    result.push(node.symbol);
                } else {
                    for (const child of node.children) {
                        if (child instanceof ParserRuleContext || child instanceof TerminalNode) {
                            collect(child);
                        }
                    }
                }
            };
            collect(context);

            return result;
        };

        const buildAtom = (atom: ParserRuleContext): IFragment | undefined => {
            const terminalDef = BackendUtils.childContext(atom, grammarRules.RULE_terminalDef);
            if (terminalDef) {
                const tokenNode = GrammarDebugModelBuilder.directTerminal(terminalDef, grammarTokens.TOKEN_REF)
                    ?? GrammarDebugModelBuilder.directTerminal(terminalDef, grammarTokens.STRING_LITERAL);
                if (!tokenNode) {
                    return undefined;
                }

                const token = tokenNode.symbol;
                const nodeId = model.createNode(ruleIndex, ruleName, "terminal", tokenNode.getText(), source,
                    GrammarDebugModelBuilder.tokenRange(token));
                addStateMapping(nodeId, [token]);

                return { entries: [nodeId], exits: [nodeId] };
            }

            const ruleref = BackendUtils.childContext(atom, grammarRules.RULE_ruleref);
            if (ruleref) {
                const tokenNode = GrammarDebugModelBuilder.directTerminal(ruleref, grammarTokens.RULE_REF);
                if (!tokenNode) {
                    return undefined;
                }

                const token = tokenNode.symbol;
                const targetRuleIndex = ruleIndices.get(tokenNode.getText());
                const nodeId = model.createNode(ruleIndex, ruleName, "nonTerminal", tokenNode.getText(), source,
                    GrammarDebugModelBuilder.tokenRange(token), targetRuleIndex);
                addStateMapping(nodeId, [token]);

                return { entries: [nodeId], exits: [nodeId] };
            }

            const notSet = BackendUtils.childContext(atom, grammarRules.RULE_notSet);
            if (notSet) {
                if (!notSet.start) {
                    return undefined;
                }

                const tokens = contextTokens(notSet);
                const firstToken = notSet.start;
                const lastToken = notSet.stop ?? firstToken;
                const nodeId = model.createNode(ruleIndex, ruleName, "terminal", notSet.getText(), source,
                    GrammarDebugModelBuilder.range(firstToken, lastToken));
                addStateMapping(nodeId, tokens);

                return { entries: [nodeId], exits: [nodeId] };
            }

            const wildcard = BackendUtils.childContext(atom, grammarRules.RULE_wildcard);
            if (wildcard) {
                const dotToken = GrammarDebugModelBuilder.directTerminal(wildcard, grammarTokens.DOT)?.symbol
                    ?? wildcard.start;
                if (!dotToken) {
                    return undefined;
                }

                const nodeId = model.createNode(ruleIndex, ruleName, "terminal", ".", source,
                    GrammarDebugModelBuilder.tokenRange(dotToken));
                addStateMapping(nodeId, [dotToken]);

                return { entries: [nodeId], exits: [nodeId] };
            }

            return undefined;
        };

        const altListOf = (context: ParserRuleContext): IAlternativeList => {
            const alternatives: ParserRuleContext[] = [];

            for (const child of context.children) {
                if (child instanceof ParserRuleContext) {
                    if (child.ruleIndex === grammarRules.RULE_labeledAlt) {
                        const alternative = BackendUtils.childContext(child, grammarRules.RULE_alternative);
                        if (alternative) {
                            alternatives.push(alternative);
                        }
                    } else if (child.ruleIndex === grammarRules.RULE_alternative) {
                        alternatives.push(child);
                    }
                }
            }

            return { alternatives };
        };

        // Builds a block (parenthesized alternative list) and its shared closing parenthesis node.
        const buildBlock = (block: ParserRuleContext): IFragment | undefined => {
            const altList = BackendUtils.childContext(block, grammarRules.RULE_altList);
            const closeToken = GrammarDebugModelBuilder.directTerminal(block, grammarTokens.RPAREN)?.symbol;
            if (!altList || !closeToken) {
                return undefined;
            }

            const endNodeId = model.createNode(ruleIndex, ruleName, "altEnd", ")", source,
                GrammarDebugModelBuilder.tokenRange(closeToken));
            const list = altListOf(altList);
            const entries: number[] = [];

            for (const alternative of list.alternatives) {
                const elements = buildElements(alternative);
                const branchEntries = elements.entries.length > 0 ? elements.entries : [endNodeId];

                if (elements.exits.length > 0) {
                    connect(elements.exits, [endNodeId]);
                }
                entries.push(...branchEntries);
            }

            return { entries, exits: [endNodeId] };
        };

        const buildElement = (element: ParserRuleContext): IFragment | undefined => {
            const labeled = BackendUtils.childContext(element, grammarRules.RULE_labeledElement);
            const ebnf = BackendUtils.childContext(element, grammarRules.RULE_ebnf);
            let blockContext: ParserRuleContext | undefined;
            let fragment: IFragment | undefined;

            if (labeled) {
                const atom = BackendUtils.childContext(labeled, grammarRules.RULE_atom);
                const block = BackendUtils.childContext(labeled, grammarRules.RULE_block);
                if (atom) {
                    fragment = buildAtom(atom);
                } else if (block) {
                    blockContext = block;
                    fragment = buildBlock(block);
                }
            } else {
                const atom = BackendUtils.childContext(element, grammarRules.RULE_atom);
                const block = BackendUtils.childContext(element, grammarRules.RULE_block);
                if (atom) {
                    fragment = buildAtom(atom);
                } else if (ebnf) {
                    const ebnfBlock = BackendUtils.childContext(ebnf, grammarRules.RULE_block);
                    if (ebnfBlock) {
                        blockContext = ebnfBlock;
                        fragment = buildBlock(ebnfBlock);
                    }
                } else if (block) {
                    blockContext = block;
                    fragment = buildBlock(block);
                }
            }

            if (!fragment) {
                return undefined;
            }

            let suffix = BackendUtils.childContext(element, grammarRules.RULE_ebnfSuffix)?.getText();
            if (ebnf && !suffix) {
                const blockSuffix = BackendUtils.childContext(ebnf, grammarRules.RULE_blockSuffix);
                if (blockSuffix) {
                    suffix = BackendUtils.childContext(blockSuffix, grammarRules.RULE_ebnfSuffix)?.getText();
                }
            }

            if (suffix === "*" || suffix === "+") {
                connect(fragment.exits, fragment.entries);
            }

            if (blockContext && (suffix === "?" || suffix === "*")) {
                const openToken = GrammarDebugModelBuilder.directTerminal(blockContext, grammarTokens.LPAREN)?.symbol;
                if (openToken) {
                    const startNodeId = model.createNode(ruleIndex, ruleName, "blockStart", "(", source,
                        GrammarDebugModelBuilder.tokenRange(openToken));
                    fragment = {
                        entries: [...fragment.entries, startNodeId],
                        exits: [...fragment.exits, startNodeId],
                    };
                }
            }

            return fragment;
        };

        const buildElements = (alternative: ParserRuleContext): IFragment => {
            let entries: number[] = [];
            let exits: number[] = [];

            for (const element of BackendUtils.childContexts(alternative, grammarRules.RULE_element)) {
                const fragment = buildElement(element);
                if (!fragment || fragment.entries.length === 0) {
                    continue;
                }

                if (entries.length === 0) {
                    entries = fragment.entries;
                } else {
                    connect(exits, fragment.entries);
                }
                exits = fragment.exits;
            }

            return { entries, exits };
        };

        const isLeftRecursiveAlternative = (alternative: ParserRuleContext): boolean => {
            for (const element of BackendUtils.childContexts(alternative, grammarRules.RULE_element)) {
                const labeled = BackendUtils.childContext(element, grammarRules.RULE_labeledElement);
                const container = labeled ?? element;
                const atom = BackendUtils.childContext(container, grammarRules.RULE_atom);
                if (!atom) {
                    continue;
                }

                const ruleref = BackendUtils.childContext(atom, grammarRules.RULE_ruleref);
                if (!ruleref) {
                    return false;
                }

                return GrammarDebugModelBuilder.directTerminal(ruleref, grammarTokens.RULE_REF)?.getText() === ruleName;
            }

            return false;
        };

        const ruleBlock = BackendUtils.childContext(ruleContext, grammarRules.RULE_ruleBlock);
        const ruleAltList = ruleBlock ? BackendUtils.childContext(ruleBlock, grammarRules.RULE_ruleAltList) : undefined;
        if (ruleAltList) {
            const list = altListOf(ruleAltList);
            const ruleEntries: number[] = [];
            const alternatives: Array<{ entries: number[]; exits: number[]; recursive: boolean; }> = [];

            for (const alternative of list.alternatives) {
                const elements = buildElements(alternative);
                const branchEntries = elements.entries.length > 0 ? elements.entries : [endNodeId];

                if (elements.exits.length > 0) {
                    connect(elements.exits, [endNodeId]);
                }
                ruleEntries.push(...branchEntries);
                alternatives.push({
                    entries: branchEntries,
                    exits: elements.exits,
                    recursive: isLeftRecursiveAlternative(alternative),
                });
            }

            const recursiveEntries = alternatives.filter((entry) => {
                return entry.recursive;
            }).flatMap((entry) => {
                return entry.entries;
            });
            if (recursiveEntries.length > 0) {
                for (const entry of alternatives) {
                    connect(entry.exits, recursiveEntries);
                }
            }

            connect([startNodeId], ruleEntries);
        } else {
            connect([startNodeId], [endNodeId]);
        }

        model.registerRule({
            name: ruleName,
            index: ruleIndex,
            source,
            startNodeId,
            endNodeId,
        });

        if (startStateNumber !== undefined) {
            model.addStateNode(startStateNumber, startNodeId);
        }
        if (stopStateNumber !== undefined) {
            model.addStateNode(stopStateNumber, endNodeId);
        }
    }

    private static collectStateLocations(grammar: Grammar): Map<string, number[]> {
        const result = new Map<string, number[]>();
        const addLocation = (fileName: string, token: IDebugToken, stateNumber: number): void => {
            if (token.line < 1 || GrammarDebugModelBuilder.isSyntheticToken(token.text)) {
                return;
            }

            const key = GrammarDebugModelBuilder.locationKey(fileName, token.line, token.column);
            const states = result.get(key);
            if (states) {
                if (!states.includes(stateNumber)) {
                    states.push(stateNumber);
                }
            } else {
                result.set(key, [stateNumber]);
            }
        };

        const originalToken = (node: GrammarAST, sourceGrammar: Grammar): IDebugToken | undefined => {
            if (node instanceof GrammarASTWithOptions) {
                const option = node.getOptionString("tokenIndex");
                if (option !== undefined) {
                    const index = Number.parseInt(option, 10);
                    if (!Number.isNaN(index)) {
                        return sourceGrammar.originalTokenStream.get(index);
                    }
                }
            }

            return node.token;
        };

        const collectSetTokens = (node: GrammarAST, sourceGrammar: Grammar): IDebugToken[] => {
            const token = originalToken(node, sourceGrammar);
            if (token && !GrammarDebugModelBuilder.isSyntheticToken(token.text)) {
                return [token];
            }

            const tokens: IDebugToken[] = [];
            for (const child of node.children) {
                if (child instanceof GrammarAST) {
                    tokens.push(...collectSetTokens(child, sourceGrammar));
                }
            }

            return tokens;
        };

        const walk = (node: GrammarAST, sourceGrammar: Grammar, fileName: string): void => {
            const stateNumber = node.atnState?.stateNumber;
            const type = node.getType();
            const text = node.getText();

            if (node.astType === "ActionAST" || node.astType === "PredAST") {
                return;
            }

            if (type === grammarTokens.SET || text === "SET" || text.startsWith("~")) {
                if (stateNumber !== undefined) {
                    for (const token of collectSetTokens(node, sourceGrammar)) {
                        addLocation(fileName, token, stateNumber);
                    }
                }

                return;
            }

            if (stateNumber !== undefined && node.astType !== "RuleAST" && node.astType !== "BlockAST"
                && node.astType !== "AltAST" && text !== "BLOCK" && text !== "ALT" && text !== "RULE"
                && text !== "?" && text !== "*" && text !== "+") {
                const token = originalToken(node, sourceGrammar);
                if (token) {
                    addLocation(fileName, token, stateNumber);
                }
            }

            for (const child of node.children) {
                if (child instanceof GrammarAST) {
                    walk(child, sourceGrammar, fileName);
                }
            }
        };

        for (const rule of grammar.rules.values()) {
            const sourceGrammar = rule.ast.g;
            walk(rule.ast, sourceGrammar, sourceGrammar.fileName || grammar.fileName);
        }

        return result;
    }

    private static tokenVocabNames(tree: ParserRuleContext): string[] {
        const result: string[] = [];
        const walk = (node: ParserRuleContext): void => {
            if (node.ruleIndex === grammarRules.RULE_option) {
                const identifier = BackendUtils.childContext(node, grammarRules.RULE_identifier);
                const value = BackendUtils.childContext(node, grammarRules.RULE_optionValue);
                if (identifier?.getText() === "tokenVocab" && value) {
                    let name = value.getText();
                    const quote = name.charAt(0);
                    if (name.length >= 2 && (quote === "'" || quote === "\"") && name.endsWith(quote)) {
                        name = name.slice(1, -1);
                    }
                    result.push(name);
                }
            }

            for (const child of node.children) {
                if (child instanceof ParserRuleContext) {
                    walk(child);
                }
            }
        };
        walk(tree);

        return result;
    }

    private static findTokenVocabFile(vocabName: string, grammarFile: string,
        contexts: SourceContext[]): string | undefined {
        for (const context of contexts) {
            const candidate = path.resolve(context.fileName);
            if (path.basename(candidate, path.extname(candidate)) === vocabName) {
                return candidate;
            }
        }

        const directories = new Set<string>([path.dirname(path.resolve(grammarFile))]);
        for (const context of contexts) {
            directories.add(path.dirname(path.resolve(context.fileName)));
        }

        for (const directory of directories) {
            for (const extension of [".g4", ".g"]) {
                const candidate = path.resolve(directory, vocabName + extension);
                if (fs.existsSync(candidate)) {
                    return candidate;
                }
            }
        }

        return undefined;
    }

    private static parserRuleSpecs(tree: ParserRuleContext): ParserRuleContext[] {
        const result: ParserRuleContext[] = [];
        const walk = (node: ParserRuleContext): void => {
            if (node.ruleIndex === grammarRules.RULE_parserRuleSpec) {
                result.push(node);
            }
            for (const child of node.children) {
                if (child instanceof ParserRuleContext) {
                    walk(child);
                }
            }
        };
        walk(tree);

        return result;
    }

    private static directTerminal(context: ParserRuleContext, tokenType: number): TerminalNode | undefined {
        for (const child of context.children) {
            if (child instanceof TerminalNode && child.symbol.type === tokenType) {
                return child;
            }
        }

        return undefined;
    }

    private static locationKey(fileName: string, line: number, column: number): string {
        return `${path.resolve(fileName)}:${line}:${column}`;
    }

    private static isSyntheticToken(text: string | undefined): boolean {
        return text === undefined || text === "BLOCK" || text === "ALT" || text === "RULE" || text === "SET";
    }

    private static tokenRange(token: IDebugToken): IGrammarDebugRange {
        const length = token.stop >= token.start ? token.stop - token.start + 1 : token.text?.length ?? 0;

        return {
            row: token.line,
            column: token.column,
            endRow: token.line,
            endColumn: token.column + length,
        };
    }

    private static range(start: IDebugToken, stop: IDebugToken): IGrammarDebugRange {
        const length = stop.stop >= stop.start ? stop.stop - stop.start + 1 : stop.text?.length ?? 1;

        return {
            row: start.line,
            column: start.column,
            endRow: stop.line,
            endColumn: stop.line === start.line ? start.column + length : stop.column + length,
        };
    }
}
