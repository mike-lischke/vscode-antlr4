/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as vm from "node:vm";

import { ATNDeserializer, CharStream, CommonTokenStream, Vocabulary } from "antlr4ng";
import type { IInterpreterData } from "antlr4ng";

import type {
    IInterpreterDataSnapshot, ISentenceGenerationOptions, PredicateFunction,
} from "../api/types.js";
import { InterpreterErrorListener } from "./InterpreterErrorListener.js";
import { PredicateLexerInterpreter } from "./PredicateLexerInterpreter.js";
import { PredicateParserInterpreter } from "./PredicateParserInterpreter.js";
import { SentenceGenerator } from "./SentenceGenerator.js";

export class AnalysisInterpreter {
    /**
     * Lexes test input with the lexer interpreter data of an analysis snapshot.
     *
     * @param lexerSnapshot The lexer interpreter snapshot.
     * @param input The input to lex.
     * @param actionFile The file with predicate implementations.
     *
     * @returns The recognized token names and an error message, if any.
     */
    public static lexTestInput(lexerSnapshot: IInterpreterDataSnapshot | undefined, input: string,
        actionFile?: string): [string[], string] {
        const result: string[] = [];
        let error = "";

        if (!lexerSnapshot) {
            return [result, error];
        }

        const lexer = AnalysisInterpreter.toInterpreterData(lexerSnapshot);
        const predicateFunction = AnalysisInterpreter.loadPredicateFunction(actionFile);
        const stream = CharStream.fromString(input);
        const interpreter = new PredicateLexerInterpreter("<unnamed>", lexer, stream, lexerSnapshot.predicates,
            predicateFunction);
        interpreter.removeErrorListeners();
        interpreter.addErrorListener(new InterpreterErrorListener("Lexer", (message) => {
            error += message + "\n";
        }));

        const tokenStream = new CommonTokenStream(interpreter);
        tokenStream.fill();
        for (const token of tokenStream.getTokens()) {
            const name = interpreter.vocabulary.getSymbolicName(token.type) ?? "<unnamed>";
            result.push(name);
        }

        return [result, error];
    }

    /**
     * Parses test input with the interpreter data of an analysis snapshot.
     *
     * @param lexerSnapshot The lexer interpreter snapshot.
     * @param parserSnapshot The parser interpreter snapshot.
     * @param input The input to parse.
     * @param startRule The rule to start parsing with.
     * @param actionFile The file with predicate implementations.
     *
     * @returns A list of errors, if any.
     */
    public static parseTestInput(lexerSnapshot: IInterpreterDataSnapshot | undefined,
        parserSnapshot: IInterpreterDataSnapshot | undefined, input: string, startRule: string,
        actionFile?: string): string[] {
        const errors: string[] = [];

        if (!lexerSnapshot || !parserSnapshot) {
            return ["No interpreter data available"];
        }

        const lexer = AnalysisInterpreter.toInterpreterData(lexerSnapshot);
        const parser = AnalysisInterpreter.toInterpreterData(parserSnapshot);
        const predicateFunction = AnalysisInterpreter.loadPredicateFunction(actionFile);
        const report = (message: string): void => {
            errors.push(message);
        };

        const stream = CharStream.fromString(input);
        const lexerInterpreter = new PredicateLexerInterpreter("<unnamed>", lexer, stream, lexerSnapshot.predicates,
            predicateFunction);
        lexerInterpreter.removeErrorListeners();
        lexerInterpreter.addErrorListener(new InterpreterErrorListener("Lexer", report));
        const tokenStream = new CommonTokenStream(lexerInterpreter);

        const parserInterpreter = new PredicateParserInterpreter("<unnamed>", parser, tokenStream,
            parserSnapshot.predicates, predicateFunction);
        parserInterpreter.buildParseTrees = true;
        parserInterpreter.removeErrorListeners();
        parserInterpreter.addErrorListener(new InterpreterErrorListener("Parser", report));

        const startRuleIndex = parserInterpreter.getRuleIndex(startRule);
        parserInterpreter.parse(startRuleIndex);

        return errors;
    }

    /**
     * Generates sentences with the interpreter data of an analysis snapshot.
     *
     * @param lexerSnapshot The lexer interpreter snapshot.
     * @param parserSnapshot The parser interpreter snapshot.
     * @param rule The rule for which to generate sentences.
     * @param options The sentence generation options.
     *
     * @returns The generated sentences.
     */
    public static generateSentences(lexerSnapshot: IInterpreterDataSnapshot | undefined,
        parserSnapshot: IInterpreterDataSnapshot | undefined, rule: string,
        options: ISentenceGenerationOptions): string[] {
        if (!lexerSnapshot) {
            throw new Error("[No lexer data available]");
        }

        if (rule.length === 0) {
            throw new Error("[No rule specified]");
        }

        const lexer = AnalysisInterpreter.toInterpreterData(lexerSnapshot);
        const parser = parserSnapshot ? AnalysisInterpreter.toInterpreterData(parserSnapshot) : undefined;
        const firstChar = rule.charAt(0);
        const isLexerRule = firstChar === firstChar.toUpperCase();
        const data = isLexerRule ? lexer : parser;
        if (!data) {
            throw new Error("[No parser data available]");
        }

        const ruleIndex = data.ruleNames.indexOf(rule);
        if (ruleIndex < 0) {
            throw new Error(isLexerRule ? "[Virtual or undefined token]" : "[Undefined rule]");
        }

        const start = data.atn.ruleToStartState[ruleIndex]!;
        const generator = new SentenceGenerator(lexerSnapshot.predicates, parserSnapshot?.predicates ?? [], lexer,
            parser, options.actionFile);

        const result: string[] = [];
        const count = Math.max(options.count ?? 1, 1);
        for (let i = 0; i < count; ++i) {
            result.push(generator.generate(options, start, isLexerRule));
        }

        return result;
    }

    /**
     * Deserializes the runtime interpreter data from a snapshot.
     *
     * @param snapshot The interpreter data snapshot.
     *
     * @returns The runtime interpreter data.
     */
    public static toInterpreterData(snapshot: IInterpreterDataSnapshot): IInterpreterData {
        return {
            atn: new ATNDeserializer().deserialize(snapshot.serializedATN),
            vocabulary: new Vocabulary(snapshot.literalNames, snapshot.symbolicNames),
            ruleNames: [...snapshot.ruleNames],
            channels: [...snapshot.channels],
            modes: [...snapshot.modes],
        };
    }

    private static loadPredicateFunction(actionFile: string | undefined): PredicateFunction | undefined {
        if (!actionFile) {
            return undefined;
        }

        const code = fs.readFileSync(actionFile, { encoding: "utf-8" }) + `
        const runPredicate = (predicate) => eval(predicate);
        runPredicate;
        `;

        return vm.runInNewContext(code) as PredicateFunction;
    }
}
