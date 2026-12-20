/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { ParserRuleContext } from "antlr4ng";

import type { GrammarSyntaxParser } from "../syntax/GrammarSyntaxParser.js";

/** Shared state of a parsed grammar document used by all refactoring operations. */
export interface IRefactoringContext {
    uri: string;
    text: string;
    syntax: GrammarSyntaxParser;
    tree: ParserRuleContext;
}

/** Access to grammar files needed by refactorings that read imports or create additional files. */
export interface IRefactoringFileLoader {
    /**
     * Reads the text of a grammar document.
     *
     * @param uri The document URI.
     *
     * @returns The document text, or undefined if the document is not available.
     */
    read(uri: string): string | undefined;

    /**
     * Checks if a grammar document or file exists.
     *
     * @param uri The document URI.
     *
     * @returns True if the document or file exists.
     */
    exists(uri: string): boolean;

    /**
     * Resolves a grammar document referenced by another grammar.
     *
     * @param importerUri The URI of the grammar containing the reference.
     * @param reference The referenced grammar name or file path.
     * @param isPath True when the reference is a quoted file path instead of a grammar name.
     *
     * @returns The URI of the resolved grammar, or undefined if it cannot be found.
     */
    resolveGrammar(importerUri: string, reference: string, isPath: boolean): string | undefined;
}

/** A text change expressed in character offsets. */
export interface IOffsetEdit {
    start: number;
    end: number;
    newText: string;
}

/** Derived information about a grammar element (parser `element` or lexer `lexerElement`). */
export interface IElementInfo {
    context: ParserRuleContext;
    start: number;
    end: number;
    text: string;
    key: string;
    label: string | undefined;
    hasAction: boolean;
    hasElementOptions: boolean;
    hasArguments: boolean;
    plainRuleReference: string | undefined;
}

/** An element of a factorable alternative. Elements can originate from an inlined rule body. */
export interface IFactorSegment {
    key: string;
    text: string;
    hasLabel: boolean;
    hasAction: boolean;
    hasElementOptions: boolean;
}

/** Describes a rule definition found in the grammar. */
export interface IRuleDefinition {
    name: string;
    nameTokenStart: number;
    nameTokenEnd: number;
    lexerRule: boolean;
    fragment: boolean;
    spec: ParserRuleContext;
    block: ParserRuleContext;
}

/** Classification of an alternative in a left-recursion analysis. */
export type LeftRecursionAltKind = "primary" | "prefix" | "infix" | "postfix" | "unsupported";

/** An element of a rule alternative with left-recursion details. */
export interface ILeftRecursionElement {
    info: IElementInfo;
    isSelfReference: boolean;
    referencesSelf: boolean;
    hasSuffix: boolean;
}

/** Analyzed alternative of a parser rule. */
export interface ILeftRecursionAlternative {
    context: ParserRuleContext;
    alternative: ParserRuleContext;
    elements: ILeftRecursionElement[];
    kind: LeftRecursionAltKind;
    altNum: number;
    precedence: number;
    label?: string;
    associativity: "left" | "right";
    operatorText?: string;
    text: string;
}

/** Analysis result for a parser rule with respect to left recursion. */
export interface ILeftRecursionRuleInfo {
    definition: IRuleDefinition;
    alternatives: ILeftRecursionAlternative[];
    directlyLeftRecursive: boolean;
    indirectlyLeftRecursive: boolean;
}

/** A non-left-recursive loop rule (`operand (op operand)*`) that can be converted to left recursion. */
export interface ILoopLevel {
    definition: IRuleDefinition;
    prefixText: string;
    prefixRule?: string;
    operatorTexts: string[];
    associativity: "left" | "right";
    label?: string;
}
