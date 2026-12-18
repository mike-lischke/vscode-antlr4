/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { LexerInterpreter } from "antlr4ng";
import type { CharStream, ParserRuleContext } from "antlr4ng";

import type { PredicateFunction } from "../api/types.js";
import type { IInterpreterData } from "./GrammarModel.js";

export class PredicateLexerInterpreter extends LexerInterpreter {
    private predicates: string[];

    public constructor(grammarFileName: string, lexerData: IInterpreterData, input: CharStream, predicates: string[],
        private runPredicate: PredicateFunction | undefined) {
        super(grammarFileName, lexerData.vocabulary, lexerData.ruleNames, lexerData.channels, lexerData.modes,
            lexerData.atn, input);
        this.predicates = [...predicates];
    }

    public override sempred(_localctx: ParserRuleContext | null, _ruleIndex: number, predIndex: number): boolean {
        if (this.runPredicate && predIndex < this.predicates.length) {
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

        return true;
    }

    public override action(_localctx: ParserRuleContext | null, _ruleIndex: number, _actionIndex: number): void {
        // not used yet
    }
}
