/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { grammarSyntax } from "@antlr-ng/antlr-ng";
import {
    ATNDeserializer, CharStream, LexerInterpreter, Token, Vocabulary,
} from "antlr4ng";
import type { ParserRuleContext } from "antlr4ng";

const syntax = grammarSyntax.lexer;

/** Lexer interpreter for the antlr-ng grammar language, including the mode-stack actions of LexerAdaptor. */
export class GrammarSyntaxLexer extends LexerInterpreter {
    private static readonly PREQUEL_CONSTRUCT = -10;
    private static readonly OPTIONS_CONSTRUCT = -11;
    private static readonly beginArgumentRule = syntax.ruleNames.indexOf("BEGIN_ARGUMENT");
    private static readonly endArgumentRule = syntax.ruleNames.indexOf("END_ARGUMENT");

    private currentRuleType = Token.INVALID_TYPE;

    public constructor(input: CharStream) {
        super("ANTLRv4Lexer.g4", new Vocabulary(syntax.literalNames, syntax.symbolicNames),
            syntax.ruleNames, syntax.channels, syntax.modes,
            new ATNDeserializer().deserialize(syntax.serializedATN), input);
    }

    public override reset(): void {
        this.currentRuleType = Token.INVALID_TYPE;
        super.reset();
    }

    public override emit(): Token {
        if ((this.type === syntax.tokens.OPTIONS || this.type === syntax.tokens.TOKENS
            || this.type === syntax.tokens.CHANNELS)
            && this.currentRuleType === Token.INVALID_TYPE) {
            this.currentRuleType = GrammarSyntaxLexer.PREQUEL_CONSTRUCT;
        } else if (this.type === syntax.tokens.OPTIONS
            && this.currentRuleType === syntax.tokens.TOKEN_REF) {
            this.currentRuleType = GrammarSyntaxLexer.OPTIONS_CONSTRUCT;
        } else if (this.type === syntax.tokens.RBRACE
            && this.currentRuleType === GrammarSyntaxLexer.PREQUEL_CONSTRUCT) {
            this.currentRuleType = Token.INVALID_TYPE;
        } else if (this.type === syntax.tokens.RBRACE
            && this.currentRuleType === GrammarSyntaxLexer.OPTIONS_CONSTRUCT) {
            this.currentRuleType = syntax.tokens.TOKEN_REF;
        } else if (this.type === syntax.tokens.AT && this.currentRuleType === Token.INVALID_TYPE) {
            this.currentRuleType = syntax.tokens.AT;
        } else if (this.type === syntax.tokens.SEMI
            && this.currentRuleType === GrammarSyntaxLexer.OPTIONS_CONSTRUCT) {
            // ';' in options { .... }. Don't change anything.
        } else if (this.type === syntax.tokens.ACTION && this.currentRuleType === syntax.tokens.AT) {
            this.currentRuleType = Token.INVALID_TYPE;
        } else if (this.type === syntax.tokens.ID) {
            const firstChar = this.inputStream.getTextFromRange(this.tokenStartCharIndex,
                this.tokenStartCharIndex);
            const c = firstChar.charAt(0);
            if (c === c.toUpperCase()) {
                this.type = syntax.tokens.TOKEN_REF;
            } else {
                this.type = syntax.tokens.RULE_REF;
            }

            if (this.currentRuleType === Token.INVALID_TYPE) {
                this.currentRuleType = this.type;
            }
        } else if (this.type === syntax.tokens.SEMI) {
            this.currentRuleType = Token.INVALID_TYPE;
        }

        return super.emit();
    }

    public override action(_localctx: ParserRuleContext | null, ruleIndex: number, actionIndex: number): void {
        if (ruleIndex === GrammarSyntaxLexer.beginArgumentRule && actionIndex === 0) {
            this.handleBeginArgument();
        } else if (ruleIndex === GrammarSyntaxLexer.endArgumentRule && actionIndex === 1) {
            this.handleEndArgument();
        }
    }

    private handleBeginArgument(): void {
        if (this.currentRuleType === syntax.tokens.TOKEN_REF) {
            this.pushMode(syntax.tokens.LexerCharSet);
            this.more();
        } else {
            this.pushMode(syntax.tokens.Argument);
        }
    }

    private handleEndArgument(): void {
        this.popMode();
        if (this.modeStack.length > 0) {
            this.type = syntax.tokens.ARGUMENT_CONTENT;
        }
    }
}
