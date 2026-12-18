/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { LexerInterpreter, ParserRuleContext, CharStream } from "antlr4ng";

import { IInterpreterData } from "./InterpreterDataReader.js";
import { LexerPredicateSymbol } from "./parser-symbols/LexerPredicateSymbol.js";
import { SourceContext } from "./SourceContext.js";
import { PredicateFunction } from "../types.js";

export class GrammarLexerInterpreter extends LexerInterpreter {
    private predicates: string[] = [];

    public constructor(
        private runPredicate: PredicateFunction | undefined,
        mainContext: SourceContext | undefined,
        grammarFileName: string,
        lexerData: IInterpreterData,
        input: CharStream,
        predicates?: string[]) {

        super(grammarFileName, lexerData.vocabulary, lexerData.ruleNames, lexerData.channels, lexerData.modes,
            lexerData.atn, input);

        if (predicates) {
            this.predicates = [...predicates];
        } else if (mainContext) {
            this.predicates = mainContext.symbolTable.getNestedSymbolsOfTypeSync(LexerPredicateSymbol).map(
                (symbol) => {
                    return symbol.context?.getText() ?? "";
                });
        }
    }

    public override sempred(_localctx: ParserRuleContext | null, ruleIndex: number, predIndex: number): boolean {
        if (this.runPredicate) {
            if (predIndex < this.predicates.length) {
                let predicate = this.predicates[predIndex];
                if (predicate.length > 2) {
                    predicate = predicate.substring(1, predicate.length - 1); // Remove outer curly braces.
                    try {
                        return this.runPredicate(predicate);
                    } catch (e) {
                        throw new Error(`There was an error while evaluating predicate "${predicate}". ` +
                            "Evaluation returned: " + String(e), { cause: e });
                    }
                }
            }
        }

        return true;
    }

    public override action(_localctx: ParserRuleContext | null, _ruleIndex: number, _actionIndex: number): void {
        // not used yet
    }
}
