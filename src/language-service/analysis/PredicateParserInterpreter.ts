/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParserInterpreter } from "antlr4ng";
import type { ParserRuleContext, TokenStream } from "antlr4ng";

import type { PredicateFunction } from "../api/types.js";
import type { IInterpreterData } from "./GrammarModel.js";

export class PredicateParserInterpreter extends ParserInterpreter {
    private predicates: string[];

    public constructor(grammarFileName: string, parserData: IInterpreterData, input: TokenStream, predicates: string[],
        private runPredicate: PredicateFunction | undefined) {
        super(grammarFileName, parserData.vocabulary, parserData.ruleNames, parserData.atn, input);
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
