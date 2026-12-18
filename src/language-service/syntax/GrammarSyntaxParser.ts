/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { grammarSyntax } from "@antlr-ng/antlr-ng";
import {
    ATNDeserializer, BailErrorStrategy, CharStream, CommonTokenStream, DefaultErrorStrategy, ParseCancellationException,
    ParserInterpreter, PredictionMode, Vocabulary,
} from "antlr4ng";
import type { ParserRuleContext } from "antlr4ng";

import { GrammarSyntaxLexer } from "./GrammarSyntaxLexer.js";

export const grammarTokens = grammarSyntax.lexer.tokens;
export const grammarRules = grammarSyntax.parser.tokens;

const parserSyntax = grammarSyntax.parser;
const grammarSpecRuleIndex = parserSyntax.ruleNames.indexOf("grammarSpec");

/** Parses the antlr-ng grammar language using the serialized syntax data exposed by antlr-ng. */
export class GrammarSyntaxParser {
    private static readonly parserVocabulary = new Vocabulary(parserSyntax.literalNames, parserSyntax.symbolicNames);
    private static readonly parserATN = new ATNDeserializer().deserialize(parserSyntax.serializedATN);

    private readonly lexerInterpreter: GrammarSyntaxLexer;
    private readonly tokenStream: CommonTokenStream;
    private readonly parserInterpreter: ParserInterpreter;
    private tree: ParserRuleContext | undefined;

    public constructor() {
        this.lexerInterpreter = new GrammarSyntaxLexer(CharStream.fromString(""));
        this.lexerInterpreter.removeErrorListeners();
        this.tokenStream = new CommonTokenStream(this.lexerInterpreter);
        this.parserInterpreter = new ParserInterpreter("ANTLRv4Parser.g4", GrammarSyntaxParser.parserVocabulary,
            parserSyntax.ruleNames, GrammarSyntaxParser.parserATN, this.tokenStream);
        this.parserInterpreter.buildParseTrees = true;
        this.parserInterpreter.removeErrorListeners();
    }

    public get parser(): ParserInterpreter {
        return this.parserInterpreter;
    }

    public get tokens(): CommonTokenStream {
        return this.tokenStream;
    }

    public get syntaxTree(): ParserRuleContext | undefined {
        return this.tree;
    }

    public setText(source: string): void {
        this.lexerInterpreter.inputStream = CharStream.fromString(source);
    }

    public parse(): ParserRuleContext {
        this.lexerInterpreter.reset();
        this.tokenStream.setTokenSource(this.lexerInterpreter);

        this.parserInterpreter.reset();
        this.parserInterpreter.errorHandler = new BailErrorStrategy();
        this.parserInterpreter.interpreter.predictionMode = PredictionMode.SLL;

        this.tree = undefined;

        try {
            this.tree = this.parserInterpreter.parse(grammarSpecRuleIndex);
        } catch (e) {
            if (e instanceof ParseCancellationException) {
                this.lexerInterpreter.reset();
                this.tokenStream.setTokenSource(this.lexerInterpreter);
                this.parserInterpreter.reset();
                this.parserInterpreter.errorHandler = new DefaultErrorStrategy();
                this.parserInterpreter.interpreter.predictionMode = PredictionMode.LL;
                this.tree = this.parserInterpreter.parse(grammarSpecRuleIndex);
            } else {
                throw e;
            }
        }

        return this.tree;
    }
}
