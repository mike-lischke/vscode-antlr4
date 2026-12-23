/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    ATNState, ParserInterpreter, ParserRuleContext, RecognitionException,
    TokenStream, Transition,
} from "antlr4ng";
import type { IInterpreterData } from "antlr4ng";

import { ParserPredicateSymbol } from "./parser-symbols/ParserPredicateSymbol.js";
import { SourceContext } from "./SourceContext.js";
import type { PredicateFunction } from "../types.js";
import type { IGrammarDebugNode, GrammarDebugModel } from "./GrammarDebugModel.js";

export enum RunMode {
    Normal,
    StepIn,
    StepOver,
    StepOut
}

export interface IInternalStackFrame {
    name: string;
    source?: string;
    ruleIndex: number;
    context?: ParserRuleContext;
    markerNodeId?: number;
}

export class GrammarParserInterpreter extends ParserInterpreter {
    public breakPointNodes = new Set<number>();
    public callStack: IInternalStackFrame[] = [];
    public pauseRequested = false;

    private startIsLeftRecursiveRule = false;
    private predicates: string[] = [];
    private pendingPath: number[] = [];

    public constructor(
        private eventSink: (event: string | symbol, ...args: unknown[]) => void,
        private runPredicate: PredicateFunction | undefined,
        private mainContext: SourceContext | undefined,
        parserData: IInterpreterData,
        input: TokenStream,
        predicates?: string[],
        private debugModel?: GrammarDebugModel) {

        super(mainContext?.fileName ?? "<grammar>", parserData.vocabulary, parserData.ruleNames, parserData.atn,
            input);

        if (predicates) {
            this.predicates = [...predicates];
        } else if (mainContext) {
            this.predicates = mainContext.symbolTable.getNestedSymbolsOfTypeSync(ParserPredicateSymbol).map(
                (symbol) => {
                    return symbol.context?.getText() ?? "";
                });
        }
    }

    /**
     * @returns The root context of the currently active parse tree, including an active left-recursive
     *          recursion context which isn't reachable from the initial root context yet.
     */
    public get activeParseRoot(): ParserRuleContext | undefined {
        let context = this.context;
        while (context?.parent) {
            context = context.parent;
        }

        return context ?? undefined;
    }

    public start(startRuleIndex: number): ParserRuleContext {
        this.pauseRequested = false;
        this.callStack = [];
        this.pendingPath = [];
        const startRuleStartState = this.atn.ruleToStartState[startRuleIndex];
        if (startRuleStartState) {
            this.rootContext = this.createInterpreterRuleContext(null, ATNState.INVALID_STATE_NUMBER, startRuleIndex);
            if (startRuleStartState.isLeftRecursiveRule) {
                this.enterRecursionRule(this.rootContext, startRuleStartState.stateNumber, startRuleIndex, 0);
            } else {
                this.enterRule(this.rootContext, startRuleStartState.stateNumber, startRuleIndex);
            }
            this.startIsLeftRecursiveRule = startRuleStartState.isLeftRecursiveRule;
        }

        return this.rootContext;
    }

    /**
     * Resume parsing from the current ATN state until the end or we hit a breakpoint.
     *
     * @param runMode The mode to use for further run.
     *
     * @returns The context with which we ended the run.
     */
    public continue(runMode: RunMode): ParserRuleContext {
        if (this.pendingPath.length > 0) {
            if (runMode === RunMode.StepIn || runMode === RunMode.StepOver) {
                this.advancePendingMarker();

                return this.rootContext;
            }

            const frame = this.activeFrame;
            if (frame) {
                const breakpointIndex = this.findBreakpointInPath(frame, this.pendingPath);
                if (breakpointIndex >= 0) {
                    this.stopAtBreakpoint(frame, this.pendingPath, breakpointIndex);

                    return this.rootContext;
                }
                frame.markerNodeId = this.pendingPath[this.pendingPath.length - 1];
            }
            this.pendingPath = [];
        }

        // Need the current step depth for step over/out.
        const stackDepth = this.callStack.length;

        // If we are not going to jump into a rule then make step over a step in.
        // This way we can use step over exclusively for rule processing.
        let p = this.atnState;
        if (p.transitions[0].transitionType !== Transition.RULE && runMode === RunMode.StepOver) {
            runMode = RunMode.StepIn;
        }

        while (true) {
            if (this.pauseRequested) {
                this.pauseRequested = false;
                runMode = RunMode.StepIn; // Stop at next possible position.
            }

            switch ((p.constructor as typeof ATNState).stateType) {
                case ATNState.RULE_STOP: {
                    if (this.context!.isEmpty()) {
                        // End of start rule.
                        const frame = this.activeFrame;
                        if (frame) {
                            const endNodeId = this.debugModel?.rule(frame.ruleIndex)?.endNodeId;
                            if (endNodeId !== undefined) {
                                frame.markerNodeId = endNodeId;
                            }
                        }

                        if (this.startIsLeftRecursiveRule) {
                            const result = this.context!;
                            const parentContext = this.parentContextStack.pop()!;
                            this.unrollRecursionContexts(parentContext[0]);
                            this.eventSink("end");

                            return result;
                        } else {
                            this.exitRule();
                            this.eventSink("end");

                            return this.rootContext;
                        }
                    }

                    this.callStack.pop();
                    this.visitRuleStopState(p);
                    if ((runMode === RunMode.StepOut && stackDepth === this.callStack.length + 1)
                        || (runMode === RunMode.StepOver && stackDepth === this.callStack.length)) {
                        // Reached the rule end right before a step over/out.
                        // Continue with step-in to stop at the next work item.
                        runMode = RunMode.StepIn;
                    }
                    break;
                }

                case ATNState.RULE_START: {
                    const ruleName = this.ruleNameFromIndex(p.ruleIndex);
                    if (ruleName) {
                        const ruleInfo = this.debugModel?.rule(p.ruleIndex);
                        this.callStack.push({
                            name: ruleName,
                            source: ruleInfo?.source ?? this.mainContext?.fileName,
                            ruleIndex: p.ruleIndex,
                            context: this.context ?? undefined,
                        });
                    }
                    // [fall-through]
                }

                default: {
                    try {
                        this.visitState(p);
                    } catch (e) {
                        if (e instanceof RecognitionException) {
                            this.state = this.atn.ruleToStopState[p.ruleIndex]!.stateNumber;
                            this.errorHandler.reportError(this, e);
                            this.recover(e);
                        } else {
                            throw e;
                        }
                    }
                    break;
                }
            }

            // Update the marker path if there's a label or rule ahead.
            p = this.atnState;
            if (p.transitions.length === 1) {
                const transition = p.transitions[0];
                switch (transition.transitionType) {
                    case Transition.RULE:
                    case Transition.ATOM:
                    case Transition.NOT_SET:
                    case Transition.RANGE:
                    case Transition.SET:
                    case Transition.WILDCARD: {
                        const frame = this.activeFrame;
                        const targetNodeId = this.targetNodeForState(p, transition, frame);
                        if (runMode === RunMode.StepIn) {
                            if (frame) {
                                this.stopAtPath(frame, targetNodeId);
                            } else {
                                this.eventSink("stopOnStep");
                            }

                            return this.rootContext;
                        }

                        if (frame && targetNodeId !== undefined) {
                            const path = this.buildPath(frame, targetNodeId);
                            const breakpointIndex = this.findBreakpointInPath(frame, path);
                            if (breakpointIndex >= 0) {
                                this.stopAtBreakpoint(frame, path, breakpointIndex);

                                return this.rootContext;
                            }
                            frame.markerNodeId = targetNodeId;
                        }
                        break;
                    }

                    case Transition.EPSILON: { // Stop on the rule's semicolon.
                        if ((transition.target.constructor as typeof ATNState).stateType === ATNState.RULE_STOP) {
                            const frame = this.activeFrame;
                            const targetNodeId = this.debugModel?.nodesForState(transition.target.stateNumber)[0]
                                ?? (frame ? this.debugModel?.rule(frame.ruleIndex)?.endNodeId : undefined);

                            if (frame && targetNodeId !== undefined) {
                                const path = this.buildPath(frame, targetNodeId);
                                if (runMode === RunMode.StepIn) {
                                    this.stopAtPath(frame, targetNodeId);

                                    return this.rootContext;
                                }

                                const breakpointIndex = this.findBreakpointInPath(frame, path);
                                if (breakpointIndex >= 0) {
                                    this.stopAtBreakpoint(frame, path, breakpointIndex);

                                    return this.rootContext;
                                }
                                frame.markerNodeId = targetNodeId;
                            } else if (runMode === RunMode.StepIn) {
                                this.eventSink("stopOnStep");

                                return this.rootContext;
                            }
                        }

                        break;
                    }

                    default:
                }
            }
        }
    }

    public override enterRecursionRule(localctx: ParserRuleContext, state: number, ruleIndex: number,
        precedence: number): void {
        super.enterRecursionRule(localctx, state, ruleIndex, precedence);
        if (this.buildParseTrees && localctx.parent) {
            localctx.parent.addChild(localctx);
        }
    }

    public override pushNewRecursionContext(localctx: ParserRuleContext, state: number, ruleIndex: number): void {
        const previous = this.context;
        const parent = previous?.parent;
        const childIndex = parent ? parent.children.indexOf(previous) : -1;
        super.pushNewRecursionContext(localctx, state, ruleIndex);
        if (this.buildParseTrees && parent && childIndex >= 0) {
            parent.children.splice(childIndex, 1, localctx);
        }
    }

    public override unrollRecursionContexts(parent: ParserRuleContext | null): void {
        const context = this.context;
        if (this.buildParseTrees && parent && context) {
            const childIndex = parent.children.indexOf(context);
            if (childIndex >= 0) {
                parent.children.splice(childIndex, 1);
            }
        }
        super.unrollRecursionContexts(parent);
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

    private ruleNameFromIndex(ruleIndex: number): string | undefined {
        if (ruleIndex < 0 || ruleIndex >= this.ruleNames.length) {
            return;
        }

        return this.ruleNames[ruleIndex];
    }

    private get activeFrame(): IInternalStackFrame | undefined {
        return this.callStack.at(-1);
    }

    private advancePendingMarker(): void {
        const frame = this.activeFrame;
        const previousNodeId = frame?.markerNodeId;
        const nodeId = this.pendingPath.shift()!;
        if (frame) {
            frame.markerNodeId = nodeId;
        }

        this.eventSink(this.isBreakpointHit(nodeId, previousNodeId) ? "stopOnBreakpoint" : "stopOnStep");
    }

    private stopAtPath(frame: IInternalStackFrame, targetNodeId: number | undefined): void {
        if (targetNodeId === undefined) {
            this.eventSink("stopOnStep");

            return;
        }

        const path = this.buildPath(frame, targetNodeId);
        const nodeId = path[0] ?? targetNodeId;
        const previousNodeId = frame.markerNodeId;
        frame.markerNodeId = nodeId;
        this.pendingPath = path.slice(1);
        this.eventSink(this.isBreakpointHit(nodeId, previousNodeId) ? "stopOnBreakpoint" : "stopOnStep");
    }

    private stopAtBreakpoint(frame: IInternalStackFrame, path: number[], index: number): void {
        frame.markerNodeId = path[index];
        this.pendingPath = path.slice(index + 1);
        this.eventSink("stopOnBreakpoint");
    }

    private findBreakpointInPath(frame: IInternalStackFrame, path: number[]): number {
        let previousNodeId = frame.markerNodeId;
        for (let i = 0; i < path.length; ++i) {
            const nodeId = path[i];
            if (this.isBreakpointHit(nodeId, previousNodeId)) {
                return i;
            }
            previousNodeId = nodeId;
        }

        return -1;
    }

    private isBreakpointHit(nodeId: number, previousNodeId: number | undefined): boolean {
        if (!this.breakPointNodes.has(nodeId)) {
            return false;
        }

        const model = this.debugModel;
        if (!model) {
            return true;
        }

        const node = model.node(nodeId);
        const previous = previousNodeId !== undefined ? model.node(previousNodeId) : undefined;
        if (!node || !previous) {
            return true;
        }

        return previous.source !== node.source || previous.range.row !== node.range.row;
    }

    private buildPath(frame: IInternalStackFrame, targetNodeId: number): number[] {
        const model = this.debugModel;
        if (!model) {
            return [targetNodeId];
        }

        const target = model.node(targetNodeId);
        if (!target) {
            return [targetNodeId];
        }

        const ruleIndex = target.ruleIndex;
        const rule = model.rule(ruleIndex);
        const pathFromRuleStart = (): number[] => {
            if (!rule) {
                return [targetNodeId];
            }

            if (rule.startNodeId === targetNodeId) {
                return [targetNodeId];
            }

            const path = model.findPath(ruleIndex, rule.startNodeId, targetNodeId);

            return path ? [rule.startNodeId, ...path] : [rule.startNodeId, targetNodeId];
        };

        if (frame.markerNodeId === undefined) {
            return pathFromRuleStart();
        }

        const marker = model.node(frame.markerNodeId);
        if (marker?.ruleIndex !== ruleIndex) {
            return pathFromRuleStart();
        }

        const path = model.findPath(ruleIndex, frame.markerNodeId, targetNodeId);

        return path && path.length > 0 ? path : [targetNodeId];
    }

    private targetNodeForState(state: ATNState, transition: Transition,
        frame: IInternalStackFrame | undefined): number | undefined {
        const model = this.debugModel;
        if (!model) {
            return undefined;
        }

        const candidates = model.nodesForState(state.stateNumber);
        if (transition.transitionType === Transition.RULE) {
            const targetRule = transition.target.ruleIndex;
            const matchingRule = candidates.find((nodeId) => {
                const node = model.node(nodeId);

                return node?.kind === "nonTerminal" && node.targetRuleIndex === targetRule;
            });
            if (matchingRule !== undefined) {
                return matchingRule;
            }

            const nonTerminal = candidates.find((nodeId) => {
                return model.node(nodeId)?.kind === "nonTerminal";
            });
            if (nonTerminal !== undefined) {
                return nonTerminal;
            }
        }

        if (candidates.length > 1) {
            const matchingToken = candidates.find((nodeId) => {
                const node = model.node(nodeId);

                return node !== undefined && this.nodeMatchesLookahead(node);
            });
            if (matchingToken !== undefined) {
                return matchingToken;
            }
        }

        if (candidates.length > 0) {
            return candidates[0];
        }

        const ruleIndex = frame?.ruleIndex ?? state.ruleIndex;
        const rule = model.rule(ruleIndex);

        return rule?.endNodeId ?? rule?.startNodeId;
    }

    private nodeMatchesLookahead(node: IGrammarDebugNode): boolean {
        const currentType = this.inputStream.LA(1);
        if (currentType <= 0) {
            return false;
        }

        const symbolicName = this.vocabulary.getSymbolicName(currentType);
        if (symbolicName === node.text) {
            return true;
        }

        const literalName = this.vocabulary.getLiteralName(currentType);
        if (literalName === node.text) {
            return true;
        }

        const token = this.inputStream.LT(1);
        const text = token?.text;
        if (text) {
            if (node.text === text) {
                return true;
            }

            if ((node.text.startsWith("'") && node.text.endsWith("'"))
                || (node.text.startsWith("\"") && node.text.endsWith("\""))) {
                return node.text.slice(1, -1) === text;
            }
        }

        return false;
    }
}
