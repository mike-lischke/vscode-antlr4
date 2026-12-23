/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

// Types for use in webview modules.

import type { SimulationNodeDatum } from "d3";

import type { IPrecedenceOperator, PrecedenceOperatorArity } from "../language-service/api/types.js";

export type { IPrecedenceOperator, PrecedenceOperatorArity };

export type IWebviewMessage = Record<string, unknown>;

/** Describes the structure of the object returned by `acquireVsCodeApi()`. */
export interface IVSCode {
    postMessage(message: IWebviewMessage): void;
    getState<T>(): T;
    setState(state: unknown): void;
}

/**
 * A range within a text. Just like the range object in vscode the end position is not included in the range.
 * Hence when start and end position are equal the range is empty.
 */

export interface ILexicalRange {
    start: { column: number; row: number; };
    end: { column: number; row: number; };
}

/** The definition of a single symbol (range and content it is made of). */
export interface IDefinition {
    text: string;
    range: ILexicalRange;
}

/**
 * Contains a number of values for a lexer token. Used when constructing a token list and parse trees in the debugger.
 */
export interface ILexerToken {
    [key: string]: string | number | boolean | object;

    text: string;
    type: number;
    name: string;
    literalName: string;
    implicit: boolean;
    line: number;
    offset: number; // Offset in the line.
    channel: number;
    tokenIndex: number;
    startIndex: number;
    stopIndex: number;
}

/**
 * Describes the a range in an input stream (character indexes in a char stream or token indexes in a token stream).
 * Indexes can be < 0 if there's no input representation for a tree node (e.g. when it did not match anything).
 */
export interface IIndexRange {
    startIndex: number;
    stopIndex: number;
    length: number;
}

/** The layout mode of the parse tree view. */
export enum ParseTreeLayoutMode {
    Clustered,
    Unclustered,
}

/**
 * This interface is a duplicate of the same named interface in src/types.ts. We need the duplication
 * because it's used both, in the extension code and in the webview code.
 */
export interface IParseTreeNode {
    type: "rule" | "terminal" | "error";
    id: number; // A unique id for D3.js.

    ruleIndex?: number; // Only valid for the rule node type.
    name: string;
    start?: ILexerToken; // ditto
    stop?: ILexerToken; // ditto
    range?: IIndexRange; // ditto

    symbol?: ILexerToken; // Only valid for non-rule nodes.
    implicit?: boolean; // Only valid for terminal nodes: displays an implicit literal token.
    error?: string; // Only valid for error nodes: the message reported by the interpreter.

    children: IParseTreeNode[]; // Available for all node types, but empty for non-rule types.
}

export interface IATNGraphRendererData {
    filePath: string;
    ruleName?: string;
    maxLabelCount: number;
    graphData?: IATNGraphData;
    initialScale: number;
    initialTranslation: { x?: number; y?: number; };
    edgeLanes?: Record<string, number>;
}

export interface IATNGraphUpdateMessageData {
    command: "updateATNTreeData";
    ruleIndex?: number;
    graphData: IATNGraphRendererData;
}

export interface IATNStateSaveMessage extends IWebviewMessage {
    command: "saveATNState";
    nodes: IATNGraphLayoutNode[];
    filePath: string;
    rule: string;
    transform: d3.ZoomTransform;
    edgeLanes?: Record<string, number>;
}

export interface IATNNode {
    id: number; // A unique number (positive for state numbers, negative for rule nodes)
    name: string;

    // We use the INVALID_TYPE in this field to denote a rule node.
    type: number;
}

export interface IATNLink {
    source: number;
    target: number;
    type: number;
    labels: Array<{ content: string; class?: string; }>;
}

/**
 * Contains the link + node values which describe the ATN graph for a single rule.
 */
export interface IATNGraphData {
    nodes: IATNNode[];
    links: IATNLink[];
}

export interface IATNGraphLayoutNode extends SimulationNodeDatum, IATNNode {
    width?: number;
}

export interface ISentenceGenerationRule {
    name: string;
    kind: "parser" | "lexer";
}

/** The per-grammar parser generation settings edited in the parser generation view. */
export interface IParserGenerationSettings {
    outputDir: string;
    importDir: string;
    package: string;
    language: string;
    listeners: boolean;
    visitors: boolean;
}

/** The state the parser generation view renders. */
export interface IParserGenerationState {
    filePath: string;
    grammarName: string;
    settings: IParserGenerationSettings;
    languages: string[];
    generating: boolean;
}

/** The state the precedence assistant view renders. */
export interface IPrecedenceAssistantState {
    filePath: string;
    grammarName: string;
    ruleName: string;
    primary: string;
    operators: IPrecedenceOperator[];
    directlyLeftRecursive: boolean;
    reason?: string;
    preview?: string;
    previewReason?: string;
}

/** The rule data edited in the precedence assistant. */
export interface IPrecedenceAssistantEditorState {
    ruleName: string;
    primary: string;
    operators: IPrecedenceOperator[];
}

export type RRDDiagramAlignment = "left" | "center";

export type {
    IRRDChoiceNode, IRRDContainerNode, IRRDDiagramNode, IRRDLoopNode, IRRDNode, IRRDTextNode,
} from "../language-service/api/rrd-types.js";

/* eslint-disable @typescript-eslint/naming-convention */

// Temporary definitions for the ATN state types, because the current definition in antlr4ng requires an import of that
// package which is not possible in the webview module.
export const ATNStateType = {
    INVALID_TYPE: 0,
    BASIC: 1,
    RULE_START: 2,
    BLOCK_START: 3,
    PLUS_BLOCK_START: 4,
    STAR_BLOCK_START: 5,
    TOKEN_START: 6,
    RULE_STOP: 7,
    BLOCK_END: 8,
    STAR_LOOP_BACK: 9,
    STAR_LOOP_ENTRY: 10,
    PLUS_LOOP_BACK: 11,
    LOOP_END: 12,
} as const;
