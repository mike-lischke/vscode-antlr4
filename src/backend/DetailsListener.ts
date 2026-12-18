/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

// Need explicit any and any-spread for constructor functions.
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unsafe-argument */

import { BaseSymbol, BlockSymbol, LiteralSymbol, SymbolConstructor, VariableSymbol } from "antlr4-c3";
import { ParserRuleContext, TerminalNode, type ParseTree } from "antlr4ng";

import { grammarRules, grammarTokens } from "../language-service/syntax/GrammarSyntaxParser.js";

import { BackendUtils } from "./BackendUtils.js";
import {
    ContextSymbolTable,
} from "./ContextSymbolTable.js";
import { LexerPredicateSymbol } from "./parser-symbols/LexerPredicateSymbol.js";
import { ParserPredicateSymbol } from "./parser-symbols/ParserPredicateSymbol.js";
import { LexerActionSymbol } from "./parser-symbols/LexerActionSymbol.js";
import { ParserActionSymbol } from "./parser-symbols/ParserActionSymbol.js";
import { FinallyActionSymbol } from "./parser-symbols/FinallyActionSymbol.js";
import { ExceptionActionSymbol } from "./parser-symbols/ExceptionActionSymbol.js";
import { LocalNamedActionSymbol } from "./parser-symbols/LocalNamedActionSymbol.js";
import { GlobalNamedActionSymbol } from "./parser-symbols/GlobalNamedActionSymbol.js";
import { LexerCommandSymbol } from "./parser-symbols/LexerCommandSymbol.js";
import { OperatorSymbol } from "./parser-symbols/OperatorSymbol.js";
import { ArgumentSymbol } from "./parser-symbols/ArgumentSymbol.js";
import { OptionsSymbol } from "./parser-symbols/OptionsSymbol.js";
import { EbnfSuffixSymbol } from "./parser-symbols/EbnfSuffixSymbol.js";
import { AlternativeSymbol } from "./parser-symbols/AlternativeSymbol.js";
import { RuleReferenceSymbol } from "./parser-symbols/RuleReferenceSymbol.js";
import { RuleSymbol } from "./parser-symbols/RuleSymbol.js";
import { TokenChannelSymbol } from "./parser-symbols/TokenChannelSymbol.js";
import { LexerModeSymbol } from "./parser-symbols/LexerModeSymbol.js";
import { TokenReferenceSymbol } from "./parser-symbols/TokenReferenceSymbol.js";
import { TokenSymbol } from "./parser-symbols/TokenSymbol.js";
import { FragmentTokenSymbol } from "./parser-symbols/FragmentTokenSymbol.js";
import { VirtualTokenSymbol } from "./parser-symbols/VirtualTokenSymbol.js";
import { ImportSymbol } from "./parser-symbols/ImportSymbol.js";
import { OptionSymbol } from "./parser-symbols/OptionSymbol.js";

import { definitionForContext } from "./helpers.js";

export class DetailsListener {
    private symbolStack: BaseSymbol[] = [];

    public constructor(private symbolTable: ContextSymbolTable, private imports: string[]) {
    }

    private static unquote(input: string, quoteChar?: string): string {
        const quote = quoteChar ?? '"';
        if (input.startsWith(quote) && input.endsWith(quote)) {
            return input.slice(1, input.length - 1);
        }

        return input;
    }

    /**
     * Walks the given parse tree and collects all grammar symbols.
     *
     * @param tree The grammar syntax tree.
     */
    public process(tree: ParserRuleContext): void {
        this.visitContext(tree);
    }

    private visitContext(context: ParserRuleContext): void {
        this.enterRule(context);

        for (const child of context.children) {
            if (child instanceof TerminalNode) {
                this.visitTerminal(child);
            } else if (child instanceof ParserRuleContext) {
                this.visitContext(child);
            }
        }

        this.exitRule(context);
    }

    private enterRule(context: ParserRuleContext): void {
        switch (context.ruleIndex) {
            case grammarRules.RULE_parserRuleSpec: {
                const name = BackendUtils.terminalNode(context, grammarTokens.RULE_REF);
                if (name) {
                    this.pushNewSymbol(RuleSymbol, context, name.getText());
                }
                break;
            }

            case grammarRules.RULE_ruleBlock:
            case grammarRules.RULE_lexerRuleBlock:
            case grammarRules.RULE_block: {
                this.pushNewSymbol(BlockSymbol, context, "");
                break;
            }

            case grammarRules.RULE_lexerRuleSpec: {
                const name = BackendUtils.terminalNode(context, grammarTokens.TOKEN_REF);
                if (name) {
                    if (BackendUtils.terminalNode(context, grammarTokens.FRAGMENT)) {
                        this.pushNewSymbol(FragmentTokenSymbol, context, name.getText());
                    } else {
                        this.pushNewSymbol(TokenSymbol, context, name.getText());
                    }
                }
                break;
            }

            case grammarRules.RULE_alternative:
            case grammarRules.RULE_lexerAlt: {
                this.pushNewSymbol(AlternativeSymbol, context, "");
                break;
            }

            case grammarRules.RULE_optionsSpec: {
                this.pushNewSymbol(OptionsSymbol, context, "options");
                break;
            }

            case grammarRules.RULE_lexerCommand: {
                const nameContext = BackendUtils.childContext(context, grammarRules.RULE_lexerCommandName);
                this.pushNewSymbol(LexerCommandSymbol, context, nameContext?.getText() ?? "");
                break;
            }

            default: {
                break;
            }
        }
    }

    private exitRule(context: ParserRuleContext): void {
        switch (context.ruleIndex) {
            case grammarRules.RULE_parserRuleSpec:
            case grammarRules.RULE_lexerRuleSpec:
            case grammarRules.RULE_ruleBlock:
            case grammarRules.RULE_lexerRuleBlock:
            case grammarRules.RULE_block:
            case grammarRules.RULE_alternative:
            case grammarRules.RULE_lexerAlt:
            case grammarRules.RULE_optionsSpec: {
                this.popSymbol();
                break;
            }

            case grammarRules.RULE_tokensSpec: {
                this.collectIdentifiers(context, VirtualTokenSymbol);
                break;
            }

            case grammarRules.RULE_channelsSpec: {
                this.collectIdentifiers(context, TokenChannelSymbol);
                break;
            }

            case grammarRules.RULE_terminalDef: {
                const token = BackendUtils.terminalNode(context, grammarTokens.TOKEN_REF);
                if (token) {
                    this.addNewSymbol(TokenReferenceSymbol, context, token.getText());
                    this.symbolTable.incrementSymbolRefCount(token.getText());
                } else {
                    const literal = BackendUtils.terminalNode(context, grammarTokens.STRING_LITERAL);
                    if (literal) {
                        const refName = DetailsListener.unquote(literal.getText(), "'");
                        this.addNewSymbol(LiteralSymbol, literal, refName, refName);
                    }
                }
                break;
            }

            case grammarRules.RULE_ruleref: {
                const token = BackendUtils.terminalNode(context, grammarTokens.RULE_REF);
                if (token) {
                    this.addNewSymbol(RuleReferenceSymbol, context, token.getText());
                    this.symbolTable.incrementSymbolRefCount(token.getText());
                }
                break;
            }

            case grammarRules.RULE_setElement: {
                const token = BackendUtils.terminalNode(context, grammarTokens.TOKEN_REF);
                if (token) {
                    this.symbolTable.incrementSymbolRefCount(token.getText());
                }
                break;
            }

            case grammarRules.RULE_modeSpec: {
                const identifier = BackendUtils.childContext(context, grammarRules.RULE_identifier);
                if (identifier) {
                    this.addNewSymbol(LexerModeSymbol, context, identifier.getText());
                }
                break;
            }

            case grammarRules.RULE_delegateGrammar: {
                const identifiers = BackendUtils.childContexts(context, grammarRules.RULE_identifier);
                if (identifiers.length > 0) {
                    const last = identifiers[identifiers.length - 1];
                    const name = definitionForContext(last, false)!.text;
                    this.addNewSymbol(ImportSymbol, last, name);
                    this.imports.push(name);
                }
                break;
            }

            case grammarRules.RULE_option: {
                const identifier = BackendUtils.childContext(context, grammarRules.RULE_identifier);
                const valueContext = BackendUtils.childContext(context, grammarRules.RULE_optionValue);
                if (identifier && valueContext && valueContext.getChildCount() > 0) {
                    const option = identifier.getText();
                    const value = valueContext.getText();
                    if (option === "tokenVocab" && this.symbolTable.name !== value) {
                        const symbol = this.addNewSymbol(OptionSymbol, valueContext.getChild(0)!, option);
                        symbol.value = value;
                        this.imports.push(value);
                    }
                }
                break;
            }

            case grammarRules.RULE_actionBlock: {
                this.exitActionBlock(context);
                break;
            }

            case grammarRules.RULE_argActionBlock: {
                this.exitArgActionBlock(context);
                break;
            }

            case grammarRules.RULE_ebnfSuffix: {
                this.addNewSymbol(EbnfSuffixSymbol, context, context.getText());
                break;
            }

            case grammarRules.RULE_lexerCommand: {
                const expression = BackendUtils.childContext(context, grammarRules.RULE_lexerCommandExpr);
                const identifier = expression
                    ? BackendUtils.childContext(expression, grammarRules.RULE_identifier)
                    : undefined;
                if (identifier) {
                    this.symbolTable.incrementSymbolRefCount(identifier.getText());
                }
                this.popSymbol();
                break;
            }

            case grammarRules.RULE_labeledElement: {
                const identifier = BackendUtils.childContext(context, grammarRules.RULE_identifier);
                if (identifier) {
                    this.addNewSymbol(VariableSymbol, context, identifier.getText());
                }
                break;
            }

            default: {
                break;
            }
        }
    }

    private collectIdentifiers(context: ParserRuleContext,
        type: typeof VirtualTokenSymbol | typeof TokenChannelSymbol): void {
        const idList = BackendUtils.childContext(context, grammarRules.RULE_idList);
        if (!idList) {
            return;
        }

        for (const identifier of BackendUtils.childContexts(idList, grammarRules.RULE_identifier)) {
            this.addNewSymbol(type, context, identifier.getText());
        }
    }

    private get ruleName(): string {
        return this.symbolStack.length === 0 ? "" : this.symbolStack[0].name;
    }

    private exitActionBlock(context: ParserRuleContext): void {
        let run: ParseTree | null = context.parent;

        while (run) {
            if (!(run instanceof ParserRuleContext)) {
                run = run.parent;
                continue;
            }

            switch (run.ruleIndex) {
                case grammarRules.RULE_optionValue: {
                    return;
                }

                case grammarRules.RULE_action_: {
                    let prefix = "";

                    const actionScopeName = BackendUtils.childContext(run, grammarRules.RULE_actionScopeName);
                    if (actionScopeName) {
                        prefix = actionScopeName.getText() + "::";
                    }

                    const identifier = BackendUtils.childContext(run, grammarRules.RULE_identifier);
                    if (identifier) {
                        const symbol = this.addNewSymbol(GlobalNamedActionSymbol, context,
                            prefix + identifier.getText());
                        this.symbolTable.defineNamedAction(symbol);
                    }

                    return;
                }

                case grammarRules.RULE_exceptionHandler: {
                    this.addNewSymbol(ExceptionActionSymbol, context);

                    return;
                }

                case grammarRules.RULE_finallyClause: {
                    this.addNewSymbol(FinallyActionSymbol, context);

                    return;
                }

                case grammarRules.RULE_ruleAction: {
                    const symbol = this.addNewSymbol(LocalNamedActionSymbol, context, this.ruleName);
                    this.symbolTable.defineNamedAction(symbol);

                    return;
                }

                case grammarRules.RULE_lexerElement: {
                    if (BackendUtils.terminalNode(run, grammarTokens.QUESTION)) {
                        const symbol = this.addNewSymbol(LexerPredicateSymbol, context);
                        this.symbolTable.definePredicate(symbol);
                    } else {
                        const symbol = this.addNewSymbol(LexerActionSymbol, context);
                        this.symbolTable.defineLexerAction(symbol);
                    }

                    return;
                }

                case grammarRules.RULE_element: {
                    if (BackendUtils.terminalNode(run, grammarTokens.QUESTION)) {
                        const symbol = this.addNewSymbol(ParserPredicateSymbol, context);
                        this.symbolTable.definePredicate(symbol);
                    } else {
                        const symbol = this.addNewSymbol(ParserActionSymbol, context);
                        this.symbolTable.defineParserAction(symbol);
                    }

                    return;
                }

                default: {
                    run = run.parent;
                    break;
                }
            }
        }
    }

    private exitArgActionBlock(context: ParserRuleContext): void {
        if (this.symbolStack.length === 0) {
            return;
        }

        let run: ParseTree | null = context.parent;
        while (run && run !== this.symbolStack[0].context) {
            run = run.parent;
        }

        if (run instanceof ParserRuleContext) {
            switch (run.ruleIndex) {
                case grammarRules.RULE_exceptionHandler: {
                    this.addNewSymbol(ArgumentSymbol, context, "exceptionHandler");
                    break;
                }

                case grammarRules.RULE_finallyClause: {
                    this.addNewSymbol(ArgumentSymbol, context, "finallyClause");
                    break;
                }

                case grammarRules.RULE_ruleReturns: {
                    this.addNewSymbol(ArgumentSymbol, context, "ruleReturns");
                    break;
                }

                case grammarRules.RULE_localsSpec: {
                    this.addNewSymbol(ArgumentSymbol, context, "localsSpec");
                    break;
                }

                case grammarRules.RULE_ruleref: {
                    this.addNewSymbol(ArgumentSymbol, context, "ruleRef");
                    break;
                }

                case grammarRules.RULE_parserRuleSpec: {
                    this.addNewSymbol(ArgumentSymbol, context, "parserRuleSpec");
                    break;
                }

                default: {
                    break;
                }
            }
        }
    }

    private visitTerminal(node: TerminalNode): void {
        // Ignore individual terminals under certain circumstances.
        if (this.currentSymbol() instanceof LexerCommandSymbol) {
            return;
        }

        switch (node.symbol.type) {
            case grammarTokens.COLON:
            case grammarTokens.COLONCOLON:
            case grammarTokens.COMMA:
            case grammarTokens.SEMI:
            case grammarTokens.LPAREN:
            case grammarTokens.RPAREN:
            case grammarTokens.RBRACE:
            case grammarTokens.RARROW:
            case grammarTokens.LT:
            case grammarTokens.GT:
            case grammarTokens.ASSIGN:
            case grammarTokens.QUESTION:
            case grammarTokens.STAR:
            case grammarTokens.PLUS_ASSIGN:
            case grammarTokens.PLUS:
            case grammarTokens.OR:
            case grammarTokens.DOLLAR:
            case grammarTokens.RANGE:
            case grammarTokens.DOT:
            case grammarTokens.AT:
            case grammarTokens.POUND:
            case grammarTokens.NOT: {
                this.addNewSymbol(OperatorSymbol, node, node.getText());
                break;
            }

            default: {
                break;
            }
        }
    }

    private currentSymbol<T extends BaseSymbol>(): T | undefined {
        if (this.symbolStack.length === 0) {
            return undefined;
        }

        return this.symbolStack[this.symbolStack.length - 1] as T;
    }

    /**
     * Adds a new symbol to the current symbol TOS.
     *
     * @param type The type of the symbol to add.
     * @param context The symbol's parse tree, to allow locating it.
     * @param args The actual arguments for the new symbol.
     *
     * @returns The new symbol.
     */
    private addNewSymbol<T extends BaseSymbol>(type: new (...args: any[]) => T, context: ParseTree,
        ...args: any[]): T {
        const symbol = this.symbolTable.addNewSymbolOfType(type, this.currentSymbol(), ...args);
        symbol.context = context;

        return symbol;
    }

    /**
     * Creates a new symbol and starts a new scope with it on the symbol stack.
     *
     * @param type The type of the symbol to add.
     * @param context The symbol's parse tree, to allow locating it.
     * @param args The actual arguments for the new symbol.
     *
     * @returns The new scoped symbol.
     */
    private pushNewSymbol<T extends BaseSymbol, Args extends unknown[]>(type: SymbolConstructor<T, Args>,
        context: ParseTree, ...args: Args): BaseSymbol {
        const symbol = this.symbolTable.addNewSymbolOfType<T, Args>(type, this.currentSymbol(), ...args);
        symbol.context = context;
        this.symbolStack.push(symbol);

        return symbol;
    }

    private popSymbol(): BaseSymbol | undefined {
        return this.symbolStack.pop();
    }
}
