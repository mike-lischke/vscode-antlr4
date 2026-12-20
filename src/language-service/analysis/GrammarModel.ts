/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { ATN, Vocabulary } from "antlr4ng";
import type { IInterpreterData as IAntlrNgInterpreterData } from "@antlr-ng/antlr-ng";

import type {
    GrammarType, IDefinition, ILeftRecursionPredicate, IRuleInfo, ITokenInfo, IVocabularyInfo, SymbolKind,
} from "../api/types.js";

/** Interpreter data in the runtime form used by antlr4ng interpreters. */
export interface IInterpreterData {
    atn: ATN;
    vocabulary: Vocabulary;
    ruleNames: string[];
    channels: string[]; // Only valid for lexer grammars.
    modes: string[]; // ditto
}

/** Interpreter data of a grammar with the predicate texts indexed by their sempred index. */
export interface IInterpreterDataModel {
    data: IAntlrNgInterpreterData;
    predicates: string[];
}

/** An action or predicate found in the analyzed grammar. */
export interface IActionModel {
    kind: SymbolKind;
    name: string;
    description?: string;
    definition?: IDefinition;
}

/** Grammar metadata and interpreter data derived from an antlr-ng analysis run. */
export interface IGrammarModel {
    fileName: string;
    type: GrammarType;
    name: string;
    imports: string[];
    dependencyFiles: string[];
    rules: IRuleInfo[];
    tokens: ITokenInfo[];
    channels: string[];
    modes: string[];
    actions: IActionModel[];
    leftRecursionPredicates: ILeftRecursionPredicate[];
    vocabulary?: IVocabularyInfo;
    unreferencedRules: string[];
    lexer?: IInterpreterDataModel;
    parser?: IInterpreterDataModel;
}
