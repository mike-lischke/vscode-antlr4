/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    ATNDeserializer, ATNState, ActionTransition, IntervalSet, PredicateTransition, PrecedencePredicateTransition,
    RuleTransition, Transition, Vocabulary,
} from "antlr4ng";
import type { ATN } from "antlr4ng";

import { printableUnicodePoints } from "../backend/Unicode.js";
import type { IInterpreterDataSnapshot } from "../language-service/api/types.js";
import type { IATNGraphData, IATNLink, IATNNode } from "../webview-scripts/types.js";

interface IDeserializedInterpreterData {
    atn: ATN;
    vocabulary: Vocabulary;
    ruleNames: string[];
    predicates: string[];
}

const deserializeInterpreterData = (snapshot: IInterpreterDataSnapshot): IDeserializedInterpreterData => {
    return {
        atn: new ATNDeserializer().deserialize(snapshot.serializedATN),
        vocabulary: new Vocabulary(snapshot.literalNames, snapshot.symbolicNames),
        ruleNames: snapshot.ruleNames,
        predicates: snapshot.predicates,
    };
};

let printableChars: IntervalSet | undefined;

const intervalSetToStrings = (set: IntervalSet): string[] => {
    const result: string[] = [];

    const characterRepresentation = (char: number): string => {
        if (char < 0) {
            return "EOF";
        }

        const printable = printableChars ??= printableUnicodePoints({});
        if (printable.contains(char)) {
            return "'" + String.fromCodePoint(char) + "'";
        }

        const value = char.toString(16).toUpperCase();

        return value.length > 4 ? `\\u{${value}}` : "\\u" + value.padStart(4, "0");
    };

    for (const interval of set) {
        let entry = characterRepresentation(interval.start);
        if (interval.start !== interval.stop) {
            entry += " - " + characterRepresentation(interval.stop);
        }
        result.push(entry);
    }

    return result;
};

/**
 * Builds the visual ATN graph of a rule from an analysis snapshot.
 *
 * @param lexer The lexer interpreter snapshot, if the grammar has a lexer part.
 * @param parser The parser interpreter snapshot, if the grammar has a parser part.
 * @param rule The rule name.
 *
 * @returns The ATN graph data, or undefined if the rule is not available.
 */
export const buildATNGraph = (lexer: IInterpreterDataSnapshot | undefined,
    parser: IInterpreterDataSnapshot | undefined, rule: string): IATNGraphData | undefined => {
    const firstChar = rule.charAt(0);
    const isLexerRule = firstChar === firstChar.toUpperCase();
    const snapshot = isLexerRule ? lexer : parser;
    if (!snapshot) {
        return undefined;
    }

    const data = deserializeInterpreterData(snapshot);
    const ruleIndex = data.ruleNames.indexOf(rule);
    if (ruleIndex < 0) {
        return undefined;
    }

    const { atn, vocabulary } = data;
    const startState = atn.ruleToStartState[ruleIndex]!;
    const stopState = atn.ruleToStopState[ruleIndex];

    const seenStates = new Set<ATNState>([startState]);
    const pipeline: ATNState[] = [startState];
    const nodes: IATNNode[] = [];
    const links: IATNLink[] = [];
    const stateToIndex = new Map<number, number>();
    let currentRuleIndex = -1;

    const ensureATNNode = (id: number, state: ATNState): number => {
        let index = stateToIndex.get(id);
        if (index === undefined) {
            const transitions = state.transitions;

            index = nodes.length;
            stateToIndex.set(id, index);
            nodes.push({
                id,
                name: id.toString(),
                type: (state.constructor as typeof ATNState).stateType,
            });

            if (transitions.length === 1
                && (transitions[0].target.constructor as typeof ATNState).stateType === ATNState.RULE_START) {
                const marker = state.stateNumber * transitions[0].target.stateNumber;
                stateToIndex.set(marker, index + 1);

                nodes.push({
                    id: currentRuleIndex--,
                    name: data.ruleNames[transitions[0].target.ruleIndex],
                    type: ATNState.INVALID_TYPE,
                });
            }
        }

        return index;
    };

    while (pipeline.length > 0) {
        const state = pipeline.shift()!;

        const sourceIndex = ensureATNNode(state.stateNumber, state);
        for (const transition of state.transitions) {
            if (state === stopState) {
                continue;
            }

            const transitsToRule =
                (transition.target.constructor as typeof ATNState).stateType === ATNState.RULE_START;
            const marker = transition.target.stateNumber * (transitsToRule ? state.stateNumber : 1);
            const targetIndex = ensureATNNode(marker, transition.target);

            const labels: Array<{ content: string; class?: string; }> = [];
            const link: IATNLink = {
                source: sourceIndex,
                target: targetIndex,
                type: transition.transitionType,
                labels,
            };

            switch (transition.transitionType) {
                case Transition.EPSILON: {
                    break;
                }

                case Transition.RANGE: {
                    labels.push({ content: "Range Transition", class: "heading" });

                    break;
                }

                case Transition.RULE: {
                    labels.push({ content: "Rule Transition", class: "heading" });

                    break;
                }

                case Transition.PREDICATE: {
                    if (transition instanceof PredicateTransition) {
                        const predicateIndex = transition.predIndex;
                        labels.push({
                            content: `Predicate Transition (${predicateIndex})`,
                            class: "heading",
                        });

                        const predicateText = data.predicates[predicateIndex];
                        if (predicateText) {
                            labels.push({
                                content: predicateText,
                                class: "predicate",
                            });
                        }
                    }

                    break;
                }

                case Transition.ATOM: {
                    labels.push({ content: "Atom Transition", class: "heading" });

                    break;
                }

                case Transition.ACTION: {
                    if (transition instanceof ActionTransition) {
                        const index = transition.actionIndex === 0xFFFF ? -1 : transition.actionIndex;
                        if (isLexerRule) {
                            labels.push({ content: `Lexer Action (${index})`, class: "action" });
                        } else {
                            labels.push({ content: "Parser Action", class: "action" });
                        }
                    }

                    break;
                }

                case Transition.SET: {
                    labels.push({ content: "Set Transition", class: "heading" });
                    break;
                }

                case Transition.NOT_SET: {
                    labels.push({ content: "Not-Set Transition", class: "heading" });
                    break;
                }

                case Transition.WILDCARD: {
                    labels.push({ content: "Wildcard Transition", class: "heading" });
                    break;
                }

                case Transition.PRECEDENCE: {
                    if (transition instanceof PrecedencePredicateTransition) {
                        labels.push({
                            content: `Precedence Predicate (${transition.precedence})`,
                            class: "heading",
                        });
                    }
                    break;
                }

                default: {
                    break;
                }
            }

            if (transition.transitionType !== Transition.PREDICATE) {
                if (transition.isEpsilon) {
                    labels.push({ content: "ε" });
                } else if (transition.label) {
                    if (isLexerRule) {
                        intervalSetToStrings(transition.label).forEach((value) => {
                            labels.push({ content: value });
                        });
                    } else {
                        for (const label of transition.label.toArray()) {
                            labels.push({ content: vocabulary.getDisplayName(label) ?? "" });
                        }
                    }
                } else {
                    labels.push({ content: "∀" });
                }
            }

            links.push(link);

            let nextState: ATNState;
            if (transitsToRule && transition instanceof RuleTransition) {
                nextState = transition.followState;
                const returnIndex = ensureATNNode(nextState.stateNumber, nextState);

                const nodeLink: IATNLink = {
                    source: targetIndex,
                    target: returnIndex,
                    type: Transition.RULE,
                    labels: [{ content: "ε" }],
                };
                links.push(nodeLink);
            } else {
                nextState = transition.target;
            }

            if (seenStates.has(nextState)) {
                continue;
            }

            seenStates.add(nextState);
            pipeline.push(nextState);
        }
    }

    return {
        links,
        nodes,
    };
};
