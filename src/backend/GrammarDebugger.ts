/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as vm from "vm";
import * as fs from "fs";
import * as path from "path";
import { EventEmitter } from "events";

import {
    CharStream, CommonTokenStream, CommonToken, ParserRuleContext, Token, Lexer, ErrorNode, ParseTree, TerminalNode,
} from "antlr4ng";

import type { IInterpreterData } from "antlr4ng";

import { ILexerToken, ILexicalRange, IParseTreeNode, PredicateFunction } from "../types.js";

import { SourceContext } from "./SourceContext.js";

import { GrammarLexerInterpreter } from "./GrammarLexerInterpreter.js";

import { GrammarParserInterpreter, RunMode } from "./GrammarParserInterpreter.js";
import { InterpreterLexerErrorListener } from "./InterpreterLexerErrorListener.js";
import { InterpreterParserErrorListener } from "./InterpreterParserErrorListener.js";
import { LexerPredicateSymbol } from "./parser-symbols/LexerPredicateSymbol.js";
import { ParserPredicateSymbol } from "./parser-symbols/ParserPredicateSymbol.js";

/** Interpreter data and predicate texts used to create a debugger. */
export interface IGrammarDebuggerData {
    lexer?: IInterpreterData;
    parser?: IInterpreterData;
    lexerPredicates: string[];
    parserPredicates: string[];
}

export interface IGrammarBreakPoint {
    source: string;
    validated: boolean;
    line: number;
    id: number;
}

export interface IGrammarStackFrame {
    name: string;
    source: string;
    nodeId?: number;
    next: ILexicalRange[];
}

/**
 * This class provides debugging support for a grammar.
 */
export class GrammarDebugger extends EventEmitter {
    // Interpreter data for the main grammar as well as all imported grammars.
    private lexerData: IInterpreterData | undefined;
    private parserData: IInterpreterData | undefined;

    private lexer!: GrammarLexerInterpreter;
    private tokenStream!: CommonTokenStream;
    private parser: GrammarParserInterpreter | undefined;
    private parseTree: ParserRuleContext | undefined;
    private syntaxErrors: Array<{ line: number; column: number; msg: string; }> = [];
    private errorNodeIndex = 0;

    private breakPoints = new Map<number, IGrammarBreakPoint>();
    private nextBreakPointId = 0;
    private debugData: IGrammarDebuggerData | undefined;

    public constructor(private contexts: SourceContext[], actionFile: string, debugData?: IGrammarDebuggerData) {
        super();

        this.debugData = debugData;
        if (this.contexts.length === 0) {
            return;
        }

        let predicateFunction;

        if (actionFile) {
            const code = fs.readFileSync(actionFile, { encoding: "utf-8" }) + `
            const runPredicate = (predicate) => eval(predicate);
            runPredicate;
            `;

            predicateFunction = vm.runInNewContext(code) as PredicateFunction;
        }

        // The context list contains all dependencies of the main grammar (which is the first entry).
        // There can be only one context with lexer data (either the main context if that represents a combined
        // grammar) or a dedicated lexer context. Parser data is merged into one set (by antlr-ng)
        // even if there are sub grammars. We need sub grammar contexts for breakpoint validation and call stacks.
        if (this.isValid) {
            // Set up the required structures with an empty input stream.
            // On start we will replace that with the actual input.
            let lexerName = "";
            let lexerPredicates: string[] | undefined;
            let parserPredicates: string[] | undefined;
            if (debugData) {
                this.lexerData = debugData.lexer;
                this.parserData = debugData.parser;
                lexerName = this.contexts[0].fileName;
                lexerPredicates = debugData.lexerPredicates;
                parserPredicates = debugData.parserPredicates;
            } else {
                for (const context of this.contexts) {
                    const [lexerData, parserData] = context.interpreterData;
                    if (!this.lexerData && lexerData) {
                        this.lexerData = lexerData;
                        lexerName = context.fileName;
                    }

                    if (!this.parserData && parserData) {
                        this.parserData = parserData;
                    }
                }

                lexerPredicates = this.contexts[0].symbolTable.getNestedSymbolsOfTypeSync(LexerPredicateSymbol)
                    .map((symbol) => {
                        return symbol.context?.getText() ?? "";
                    });
                parserPredicates = this.contexts[0].symbolTable.getNestedSymbolsOfTypeSync(ParserPredicateSymbol)
                    .map((symbol) => {
                        return symbol.context?.getText() ?? "";
                    });
            }

            const eventSink = (event: string | symbol, ...args: unknown[]): void => {
                this.sendEvent(event as string, ...args);
            };

            if (this.lexerData) {
                const stream = CharStream.fromString("");
                this.lexer = new GrammarLexerInterpreter(predicateFunction, this.contexts[0], lexerName,
                    this.lexerData, stream, lexerPredicates);
                this.lexer.removeErrorListeners();
                this.lexer.addErrorListener(new InterpreterLexerErrorListener(eventSink));
                this.tokenStream = new CommonTokenStream(this.lexer);
            }

            if (this.parserData) {
                this.parser = new GrammarParserInterpreter(eventSink, predicateFunction, this.contexts[0],
                    this.parserData, this.tokenStream, parserPredicates);
                this.parser.buildParseTrees = true;
                this.parser.removeErrorListeners();
                this.parser.addErrorListener(new InterpreterParserErrorListener(eventSink, (line, column, msg) => {
                    this.syntaxErrors.push({ line, column, msg });
                }));
            }
        }
    }

    private static samePath(lhs: string, rhs: string): boolean {
        const normalize = (value: string): string => {
            const resolved = path.normalize(path.resolve(value)).normalize("NFC");

            return process.platform === "win32" ? resolved.toLowerCase() : resolved;
        };

        return normalize(lhs) === normalize(rhs);
    }

    public get isValid(): boolean {
        if (this.debugData) {
            return this.debugData.lexer !== undefined || this.debugData.parser !== undefined;
        }

        return this.contexts.find((context) => {
            return !context.isInterpreterDataLoaded;
        }) === undefined;
    }

    public start(startRuleIndex: number, input: string, noDebug: boolean): void {
        const stream = CharStream.fromString(input);
        this.lexer.inputStream = stream;

        if (!this.parser) {
            this.sendEvent("end");

            return;
        }

        this.parseTree = undefined;
        this.syntaxErrors = [];
        this.errorNodeIndex = 0;
        this.parser.breakPoints.clear();

        if (noDebug) {
            /*this.parser.setProfile(false).then(() => {
                if (this.parser) {
                    this.parseTree = this.parser.parse(startRuleIndex);
                }

                this.sendEvent("end");
            }).catch((reason) => {
                this.sendEvent("error", reason);
            });*/
            this.parseTree = this.parser.parse(startRuleIndex);
            this.sendEvent("end");
        } else {
            this.breakPoints.forEach((breakPoint) => {
                this.validateBreakPoint(breakPoint);
            });

            this.parseTree = this.parser.start(startRuleIndex);
            this.continue();
        }
    }

    public continue(): void {
        if (this.parser) {
            this.parseTree = this.parser.continue(RunMode.Normal);
        }
    }

    public stepIn(): void {
        if (this.parser) {
            this.parseTree = this.parser.continue(RunMode.StepIn);
        }
    }

    public stepOut(): void {
        if (this.parser) {
            this.parseTree = this.parser.continue(RunMode.StepOut);
        }
    }

    public stepOver(): void {
        if (this.parser) {
            this.parseTree = this.parser.continue(RunMode.StepOver);
        }
    }

    public pause(): void {
        if (this.parser) {
            this.parser.pauseRequested = true;
        }
    }

    public clearBreakPoints(): void {
        this.breakPoints.clear();
        if (this.parser) {
            this.parser.breakPoints.clear();
        }
    }

    public clearBreakPointsForSource(source: string): void {
        let removed = false;
        for (const [id, breakPoint] of this.breakPoints) {
            if (GrammarDebugger.samePath(breakPoint.source, source)) {
                this.breakPoints.delete(id);
                removed = true;
            }
        }

        if (removed) {
            this.parser?.breakPoints.clear();
            for (const breakPoint of this.breakPoints.values()) {
                breakPoint.validated = false;
                this.validateBreakPoint(breakPoint, false);
            }
        }
    }

    public addBreakPoint(path: string, line: number): IGrammarBreakPoint {
        const breakPoint: IGrammarBreakPoint = {
            source: path,
            validated: false,
            line,
            id: this.nextBreakPointId++,
        };
        this.breakPoints.set(breakPoint.id, breakPoint);

        this.validateBreakPoint(breakPoint);

        return breakPoint;
    }

    /**
     * @returns the list of tokens in the test input.
     */
    public get tokenList(): CommonToken[] {
        this.tokenStream.fill();

        return this.tokenStream.getTokens().filter((token): token is CommonToken => {
            return token instanceof CommonToken;
        });
    }

    public get errorCount(): number {
        if (!this.parser) {
            return 0;
        }

        return this.parser.numberOfSyntaxErrors;
    }

    public get inputSize(): number {
        if (!this.parser) {
            return 0;
        }

        return this.parser.inputStream.size;
    }

    public ruleNameFromIndex(ruleIndex: number): string | undefined {
        if (!this.parser) {
            return;
        }
        if (ruleIndex < 0 || ruleIndex >= this.parser.ruleNames.length) {
            return;
        }

        return this.parser.ruleNames[ruleIndex];
    }

    public ruleIndexFromName(ruleName: string): number {
        if (!this.parser) {
            return -1;
        }

        return this.parser.ruleNames.findIndex((entry) => {
            return entry === ruleName;
        });
    }

    public get currentParseTree(): IParseTreeNode | undefined {
        if (!this.parseTree) {
            return undefined;
        }

        this.errorNodeIndex = 0;
        const aa = this.parseContextToNode(this.parseTree);

        return aa;
    }

    public get currentStackTrace(): IGrammarStackFrame[] {
        const result: IGrammarStackFrame[] = [];
        if (this.parser) {
            for (const frame of this.parser.callStack) {
                const externalFrame: IGrammarStackFrame = {
                    name: frame.name,
                    source: frame.source ?? "",
                    next: [],
                };
                if (frame.context) {
                    externalFrame.nodeId = this.computeHash(frame.context);
                }

                for (const next of frame.next) {
                    if (next.context instanceof ParserRuleContext) {
                        const start = next.context.start!;
                        const stop = next.context.stop;
                        externalFrame.next.push({
                            start: { column: start.column, row: start.line },
                            end: { column: stop ? stop.column : 0, row: stop ? stop.line : start.line },
                        });
                    } else {
                        const terminal = (next.context as TerminalNode).symbol;
                        const length = terminal.stop - terminal.start + 1;
                        externalFrame.next.push({
                            start: { column: terminal.column, row: terminal.line },
                            end: { column: terminal.column + length, row: terminal.line },
                        });
                    }
                }
                result.push(externalFrame);
            }
        }

        return result.reverse();
    }

    public get currentTokenIndex(): number {
        return this.tokenStream.index;
    }

    /**
     * Return a string describing the stack frame at the given index.
     * Note: we return the stack trace reverted, so we have to account for that here.
     *
     * @param index The index of the entry to return info for.
     *
     * @returns A string representation of the stack frame.
     */
    public getStackInfo(index: number): string {
        if (!this.parser || index < 0 || index >= this.parser.callStack.length) {
            return "Invalid Stack Frame";
        }
        const frame = this.parser.callStack[this.parser.callStack.length - index - 1];

        return "Context " + frame.name;
    }

    public tokenTypeName(token: Token): string {
        // For implicit tokens we use the same approach like antlr-ng does for the naming.
        return this.lexer.vocabulary.getSymbolicName(token.type) ?? `T__${token.type}`;
    }

    public get recognizer(): Lexer {
        return this.lexer;
    }

    private sendEvent(event: string, ...args: unknown[]) {
        setImmediate(() => {
            this.emit(event, ...args);
        });
    }

    private parseContextToNode(tree: ParseTree): IParseTreeNode {
        if (tree instanceof ParserRuleContext) {
            const children: IParseTreeNode[] = [];
            for (const child of tree.children) {
                if ((child instanceof TerminalNode) && (child.symbol.type === Token.EOF)) {
                    continue;
                }
                children.push(this.parseContextToNode(child));
            }

            const sourceInterval = tree.getSourceInterval();

            return {
                type: "rule",
                ruleIndex: tree.ruleIndex,
                name: this.parser?.ruleNames[tree.ruleIndex] ?? "<no name>",
                start: this.convertToken(tree.start),
                stop: this.convertToken(tree.stop),
                id: this.computeHash(tree),
                range: {
                    startIndex: sourceInterval.start,
                    stopIndex: sourceInterval.stop,
                    length: sourceInterval.length,
                },
                children,
            };
        } else if (tree instanceof ErrorNode) {
            const symbol = this.convertToken(tree.symbol);
            const syntaxError = this.syntaxErrors.at(this.errorNodeIndex++);

            return {
                type: "error",
                symbol,
                id: this.computeHash(tree.symbol),
                name: symbol ? symbol.name : "<no name>",
                error: syntaxError?.msg,
                children: [],
            };
        } else if (tree instanceof TerminalNode) {
            const token = tree.symbol;
            const symbol = this.convertToken(token);

            return {
                type: "terminal",
                symbol,
                id: this.computeHash(token),
                name: symbol ? symbol.name : "<no name>",
                children: [],
            };
        }

        throw new Error("Unsupported parse tree node type");
    }

    /**
     * A simple hash function for rule contexts and common tokens.
     *
     * @param input The value to create the hash for.
     *
     * @returns The computed hash.
     */
    private computeHash(input: ParserRuleContext | Token): number {
        let hash = 0;
        if (input instanceof ParserRuleContext) {
            // Seed with a value that for sure goes beyond any possible token index.
            hash = (31 * hash) + input.start!.inputStream!.size;
            if (input.parent) {
                // Multiple invocations of the same rule which matches nothing appear as nodes in the parse tree with
                // the same start token, so we need an additional property to tell them apart: the child index.
                hash = (31 * hash) + input.parent.children.findIndex((element) => {
                    return element === input;
                });
            }
            hash = (31 * hash) + input.depth();
            hash = (31 * hash) + input.ruleIndex;
            hash = (31 * hash) + input.start!.type >>> 0;
            hash = (31 * hash) + input.start!.tokenIndex >>> 0;
            hash = (31 * hash) + input.start!.channel >>> 0;
        } else {
            hash = (31 * hash) + input.tokenIndex >>> 0;
            hash = (31 * hash) + input.type >>> 0;
            hash = (31 * hash) + input.channel >>> 0;
        }

        return hash;
    }

    private convertToken(token: Token | null | undefined): ILexerToken | undefined {
        if (!token) {
            return;
        }

        return {
            text: token.text ?? "",
            type: token.type,
            name: this.tokenTypeName(token),
            line: token.line,
            offset: token.column,
            channel: token.channel,
            tokenIndex: token.tokenIndex,
            startIndex: token.start,
            stopIndex: token.stop,
        };
    }

    /**
     * Validates a breakpoint's position.
     * Breakpoints are aligned either to the first or the last rule line, hence the debugger
     * can only break on enter or on exit of the rule.
     *
     * @param breakPoint The breakpoint to validate.
     * @param notify Whether to emit a breakpointValidated event.
     */
    private validateBreakPoint(breakPoint: IGrammarBreakPoint, notify = true): void {
        const context = this.contexts.find((entry) => {
            return GrammarDebugger.samePath(entry.fileName, breakPoint.source);
        });

        if (!context || !this.parserData) {
            return;
        }

        // Assuming here a rule always starts in column 0.
        const rule = context.enclosingSymbolAtPosition(0, breakPoint.line, true);
        if (rule) {
            breakPoint.validated = true;

            // Main and sub grammars are combined in the ATN (and interpreter data), which means
            // the rule index must be looked up in the main context, regardless of the source file.
            const index = this.ruleIndexFromName(rule.name);
            if (breakPoint.line === rule.definition!.range.end.row) {
                // If the breakpoint's line is on the rule's end (the semicolon) then
                // use the rule's end state for break.
                const stop = this.parserData.atn.ruleToStopState[index]!;
                this.parser?.breakPoints.add(stop);
            } else {
                const start = this.parserData.atn.ruleToStartState[index]!;
                this.parser?.breakPoints.add(start);
                breakPoint.line = rule.definition!.range.start.row;
            }

            if (notify) {
                this.sendEvent("breakpointValidated", breakPoint);
            }
        }
    }
}
