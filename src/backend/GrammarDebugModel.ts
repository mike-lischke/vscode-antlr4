/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "node:path";

/** The kind of visual node the debugger marker can visit in a grammar rule. */
export type GrammarDebugNodeKind =
    "ruleStart" | "ruleEnd" | "terminal" | "nonTerminal" | "blockStart" | "altEnd";

/** A source range in a grammar file (1-based rows, 0-based columns). */
export interface IGrammarDebugRange {
    row: number;
    column: number;
    endRow: number;
    endColumn: number;
}

/** A single marker position in the railroad-diagram-like debug graph of a grammar. */
export interface IGrammarDebugNode {
    id: number;
    ruleIndex: number;
    ruleName: string;
    kind: GrammarDebugNodeKind;
    text: string;
    source: string;
    range: IGrammarDebugRange;
    targetRuleIndex?: number;
    next: number[];
}

/** The debug graph and ATN state mapping of one parser rule. */
export interface IGrammarDebugRule {
    name: string;
    index: number;
    source: string;
    startNodeId: number;
    endNodeId: number;
}

/** Graph of grammar-level debug nodes, used to move the debugger marker one node at a time. */
export class GrammarDebugModel {
    private readonly nodes = new Map<number, IGrammarDebugNode>();
    private readonly rules = new Map<number, IGrammarDebugRule>();
    private readonly stateNodes = new Map<number, number[]>();
    private nextNodeId = 0;

    private static normalizePath(value: string): string {
        const resolved = path.normalize(path.resolve(value)).normalize("NFC");

        return process.platform === "win32" ? resolved.toLowerCase() : resolved;
    }

    public createNode(ruleIndex: number, ruleName: string, kind: GrammarDebugNodeKind, text: string,
        source: string, range: IGrammarDebugRange, targetRuleIndex?: number): number {
        const id = this.nextNodeId++;
        const node: IGrammarDebugNode = {
            id,
            ruleIndex,
            ruleName,
            kind,
            text,
            source,
            range,
            next: [],
        };
        if (targetRuleIndex !== undefined) {
            node.targetRuleIndex = targetRuleIndex;
        }
        this.nodes.set(id, node);

        return id;
    }

    public registerRule(rule: IGrammarDebugRule): void {
        this.rules.set(rule.index, rule);
    }

    public addEdge(fromNodeId: number, toNodeId: number): void {
        if (fromNodeId === toNodeId) {
            return;
        }

        const from = this.nodes.get(fromNodeId);
        if (!from || from.next.includes(toNodeId)) {
            return;
        }

        from.next.push(toNodeId);
    }

    public addStateNode(stateNumber: number, nodeId: number): void {
        const current = this.stateNodes.get(stateNumber);
        if (current) {
            if (!current.includes(nodeId)) {
                current.push(nodeId);
            }
        } else {
            this.stateNodes.set(stateNumber, [nodeId]);
        }
    }

    public node(nodeId: number): IGrammarDebugNode | undefined {
        return this.nodes.get(nodeId);
    }

    public rule(ruleIndex: number): IGrammarDebugRule | undefined {
        return this.rules.get(ruleIndex);
    }

    public nodesForState(stateNumber: number): number[] {
        return this.stateNodes.get(stateNumber) ?? [];
    }

    /**
     * Finds all marker nodes whose source range covers the given source line.
     *
     * @param source The grammar source file.
     * @param line The 1-based source line.
     *
     * @returns The node ids on the line.
     */
    public nodesForLine(source: string, line: number): number[] {
        const normalizedSource = GrammarDebugModel.normalizePath(source);
        const result: number[] = [];
        for (const node of this.nodes.values()) {
            if (node.range.row <= line && line <= node.range.endRow
                && GrammarDebugModel.normalizePath(node.source) === normalizedSource) {
                result.push(node.id);
            }
        }

        return result;
    }

    /**
     * Finds the directed path (excluding the start node, including the target) between two nodes of a rule.
     *
     * @param ruleIndex The rule in which the path is searched.
     * @param fromNodeId The current marker node.
     * @param targetNodeId The target marker node.
     *
     * @returns The node ids to visit in order, or undefined when no path exists.
     */
    public findPath(ruleIndex: number, fromNodeId: number, targetNodeId: number): number[] | undefined {
        if (fromNodeId === targetNodeId) {
            return [targetNodeId];
        }

        const start = this.nodes.get(fromNodeId);
        const target = this.nodes.get(targetNodeId);
        if (!start || !target || start.ruleIndex !== ruleIndex || target.ruleIndex !== ruleIndex) {
            return undefined;
        }

        const predecessors = new Map<number, number>();
        const visited = new Set<number>([fromNodeId]);
        const queue: number[] = [fromNodeId];

        while (queue.length > 0) {
            const current = queue.shift()!;
            const node = this.nodes.get(current);
            if (!node) {
                continue;
            }

            for (const next of node.next) {
                if (visited.has(next)) {
                    continue;
                }

                visited.add(next);
                predecessors.set(next, current);
                if (next === targetNodeId) {
                    const path: number[] = [targetNodeId];
                    let run = current;
                    while (run !== fromNodeId) {
                        path.push(run);
                        run = predecessors.get(run)!;
                    }

                    return path.reverse();
                }

                queue.push(next);
            }
        }

        return undefined;
    }
}
