/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

export interface IRRDTextNode {
    kind: "terminal" | "nonTerminal" | "comment";
    text: string;
    cls?: string;
    /** The referenced grammar rule, when this node references a parser rule or lexer token rule. */
    ruleName?: string;
}

export interface IRRDContainerNode {
    kind: "sequence" | "stack";
    items: IRRDNode[];
}

export interface IRRDChoiceNode {
    kind: "choice";
    normal: number;
    items: IRRDNode[];
}

export interface IRRDLoopNode {
    kind: "optional" | "zeroOrMore" | "oneOrMore";
    item: IRRDNode;
}

export interface IRRDDiagramNode {
    kind: "diagram";
    complex: boolean;
    item: IRRDNode;
}

export type IRRDNode = IRRDTextNode | IRRDContainerNode | IRRDChoiceNode | IRRDLoopNode | IRRDDiagramNode;
