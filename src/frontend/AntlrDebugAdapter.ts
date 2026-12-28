/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    DebugSession, InitializedEvent, Thread, Scope, Source, OutputEvent,
    TerminatedEvent, StoppedEvent, Breakpoint, BreakpointEvent, StackFrame,
} from "@vscode/debugadapter";
import { DebugProtocol } from "@vscode/debugprotocol";

import {
    debug, Disposable, Uri, window, workspace, WorkspaceFolder,
} from "vscode";
import * as fs from "fs-extra";
import * as path from "path";

import { CommonToken } from "antlr4ng";

import { GrammarDebugger, IGrammarBreakPoint } from "../backend/GrammarDebugger.js";
import type { IDebugService } from "../backend/DebugService.js";
import { ParseTreeProvider } from "./webviews/ParseTreeProvider.js";
import { DebugInputProvider } from "./webviews/DebugInputProvider.js";
import { DiagnosticSeverity } from "../language-service/api/index.js";
import type {
    IAnalysisSnapshot, IAntlrLanguageService, IDiagnostic,
} from "../language-service/api/index.js";
import { IParseTreeNode } from "../types.js";
import { Semaphore } from "./Semaphore.js";

/**
 * Interface that reflects the arguments as specified in package.json.
 */
export interface ILaunchRequestArguments extends DebugProtocol.LaunchRequestArguments {
    startRule: string;
    grammar: string;
    actionFile: string;
    stopOnEntry?: boolean;
    trace?: boolean;
    printParseTree?: boolean;
    visualParseTree?: boolean;
    autoRefresh?: boolean;
}

export interface IDebuggerConsumer {
    debugger: GrammarDebugger;

    /** Called when the debugger state changed and the consumer should refresh its view. */
    refresh(uri: Uri): void;
}

const varRef = {
    globals: 1000,
    tokens: 3000,
} as const;

export class AntlrDebugAdapter extends DebugSession {
    private static threadId = 1;

    private debugger: GrammarDebugger | undefined;
    private loadedGrammar: string | undefined;
    private parseTreeProvider?: ParseTreeProvider;
    private configurationDone = new Semaphore<boolean>();

    private showTextualParseTree = false;
    private showGraphicalParseTree = false;
    private autoRefresh = false;
    private testInput = "";
    private sessionStartListener: Disposable | undefined;
    private sessionStartResolve: ((started: boolean) => void) | undefined;

    // Some variables, which are updated between each scope/var request.
    private tokens: CommonToken[] | undefined;

    /**
     * Creates a new debug adapter that is used for one debug session.
     * We configure the default implementation of a debug adapter here.
     *
     * @param folder The current workspace folder for resolving file paths.
     * @param debugService The host-side debug service, separate from the language service.
     * @param languageService The language service used to query diagnostics.
     * @param inputProvider The provider for the test input in the debug view.
     * @param consumers A list of consumers that need a notification on certain events during debug.
     * @param sessionId The ID of the VS Code debug session this adapter belongs to.
     */
    public constructor(
        private folder: WorkspaceFolder | undefined,
        private debugService: IDebugService,
        private languageService: IAntlrLanguageService,
        private inputProvider: DebugInputProvider,
        private consumers: IDebuggerConsumer[],
        private sessionId: string) {
        super();

        this.setDebuggerLinesStartAt1(true);
        this.setDebuggerColumnsStartAt1(false);

        if (consumers[0] instanceof ParseTreeProvider) {
            this.parseTreeProvider = consumers[0];
        }
    }

    public override shutdown(): void {
        this.cancelSessionStartWait();
        this.inputProvider.cancelInputRequest();
        this.releaseGrammar();
    }

    public override dispose(): void {
        this.cancelSessionStartWait();
        this.inputProvider.cancelInputRequest();
        this.releaseGrammar();
        super.dispose();
    }

    protected override disconnectRequest(response: DebugProtocol.DisconnectResponse,
        args: DebugProtocol.DisconnectArguments): void {
        this.cancelSessionStartWait();
        this.inputProvider.cancelInputRequest();
        this.releaseGrammar();
        super.disconnectRequest(response, args);
    }

    protected override initializeRequest(response: DebugProtocol.InitializeResponse,
        _args: DebugProtocol.InitializeRequestArguments): void {

        response.body = {
            supportsConfigurationDoneRequest: true,
            supportsStepInTargetsRequest: true,
            supportsDelayedStackTraceLoading: false,
        };

        this.sendResponse(response);
    }

    protected override configurationDoneRequest(response: DebugProtocol.ConfigurationDoneResponse,
        args: DebugProtocol.ConfigurationDoneArguments): void {

        super.configurationDoneRequest(response, args);
        this.configurationDone.notify();
    }

    protected override launchRequest(response: DebugProtocol.LaunchResponse, args: ILaunchRequestArguments): void {
        if (args.actionFile) {
            if (!workspace.isTrusted) {
                void window.showWarningMessage(
                    "Action file evaluation is disabled in untrusted workspaces.",
                );
                args.actionFile = "";
            } else {
                if (!path.isAbsolute(args.actionFile) && this.folder) {
                    args.actionFile = path.join(this.folder.uri.fsPath, args.actionFile);
                }

                if (!fs.existsSync(args.actionFile)) {
                    void window.showInformationMessage(
                        "Cannot find file for semantic predicate evaluation. No evaluation will take place.",
                    );
                    args.actionFile = "";
                }
            }
        }

        if (!args.grammar) {
            this.sendErrorResponse(response, {
                id: 1,

                format: "Could not launch debug session: no grammar file specified (use the ${file} macro for the " +
                    "current editor).",
            });

            return;
        }

        if (path.extname(args.grammar) !== ".g4") {
            this.sendErrorResponse(response, {
                id: 1,
                format: "Could not launch debug session: " + args.grammar + " is not a grammar file",
            });

            return;
        }

        if (!path.isAbsolute(args.grammar) && this.folder) {
            args.grammar = path.join(this.folder.uri.fsPath, args.grammar);
        }

        if (!fs.existsSync(args.grammar)) {
            this.sendErrorResponse(response, {
                id: 1,
                format: "Could not launch debug session: cannot find grammar file.",
            });

            return;
        }

        this.releaseGrammar();
        const document = workspace.textDocuments.find((candidate) => {
            return candidate.uri.fsPath === args.grammar;
        });
        this.debugService.loadGrammar(args.grammar, document?.getText());
        this.loadedGrammar = args.grammar;

        const grammarUri = Uri.file(args.grammar).toString();
        void this.languageService.getFreshAnalysisSnapshot(grammarUri).then(async (snapshot) => {
            if (snapshot.state === "degraded") {
                const details = await this.collectErrorDiagnostics(grammarUri);
                this.releaseGrammar();
                this.sendErrorResponse(response, {
                    id: 1,
                    format: "Could not launch debug session: the grammar contains errors." +
                        (details.length > 0 ? "\n\n" + details.join("\n") : ""),
                });

                return;
            }

            if (!snapshot.lexer && !snapshot.parser) {
                this.releaseGrammar();
                this.sendErrorResponse(response, {
                    id: 1,
                    format: "Could not launch debug session: no interpreter data is available for this grammar.",
                });

                return;
            }

            this.continueLaunch(response, args, snapshot);
        });
    }

    protected continueLaunch(response: DebugProtocol.LaunchResponse, args: ILaunchRequestArguments,
        snapshot: IAnalysisSnapshot): void {
        this.autoRefresh = args.autoRefresh === true;
        try {
            this.setup(args.grammar, args.actionFile, snapshot);
            this.parseTreeProvider?.setSessionGrammar(Uri.file(args.grammar));
            for (const consumer of this.consumers) {
                consumer.debugger = this.debugger!;
                consumer.refresh(Uri.file(args.grammar));
            }
            this.sendEvent(new InitializedEvent()); // Now we can accept breakpoints.
        } catch (e) {
            this.releaseGrammar();
            this.sendErrorResponse(response, { id: 1, format: "Could not prepare debug session:\n\n" + String(e) });

            return;
        }

        // Need to wait here for the configuration to be done, which happens after break points are set.
        // This in turn is triggered by sending the InitializedEvent above.
        void this.configurationDone.wait(1000).then(async (inTime: boolean) => {
            if (!inTime) {
                this.releaseGrammar();
                this.sendResponse(response);

                return;
            }

            this.showTextualParseTree = args.printParseTree ?? false;
            this.showGraphicalParseTree = args.visualParseTree ?? false;

            let startRuleIndex: number;
            let testInput: string;
            try {
                startRuleIndex = args.startRule ? this.debugger!.ruleIndexFromName(args.startRule) : 0;

                if (startRuleIndex < 0) {
                    this.releaseGrammar();
                    this.sendErrorResponse(response, {
                        id: 2,
                        format: `Error while launching debug session: start rule "${args.startRule}" not found`,
                    });

                    return;
                }

                const input = await this.inputProvider.requestInput();
                if (input === undefined) {
                    this.releaseGrammar();
                    this.sendErrorResponse(response, {
                        id: 3,
                        format: "Debug session cancelled: no test input provided.",
                    });

                    return;
                }

                testInput = input;
            } catch (e) {
                this.releaseGrammar();
                const message = e instanceof Error ? e.message : String(e);
                this.sendErrorResponse(response, {
                    id: 3,
                    format: `Could not launch debug session:\n\n${message}`,
                });

                return;
            }

            this.testInput = testInput;

            // VS Code only reports a debug session as started to extensions after the launch response was processed.
            // Starting the debugger earlier would emit its events (and update views like the parse tree) before the
            // session start event fires.
            const sessionStarted = this.waitForSessionStart();
            this.sendResponse(response);

            if (!await sessionStarted || !this.debugger) {
                return;
            }

            try {
                this.debugger.start(startRuleIndex, testInput, args.noDebug ? true : false);
            } catch (e) {
                const message = e instanceof Error ? e.message : String(e);
                this.sendEvent(new OutputEvent(`Could not launch debug session:\n\n${message}\n`));
                this.sendEvent(new TerminatedEvent());
                this.releaseGrammar();
            }
        });
    }

    protected override setBreakPointsRequest(response: DebugProtocol.SetBreakpointsResponse,
        args: DebugProtocol.SetBreakpointsArguments): void {
        if (this.debugger) {
            const sourcePath = args.source.path;
            const requested = args.breakpoints ?? [];
            let actualBreakpoints: DebugProtocol.Breakpoint[] = [];
            if (sourcePath) {
                this.debugger.clearBreakPointsForSource(sourcePath);
                actualBreakpoints = requested.map((sourceBreakPoint) => {
                    const { validated, line, id } = this.debugger!.addBreakPoint(sourcePath,
                        this.convertDebuggerLineToClient(sourceBreakPoint.line));
                    const targetBreakPoint = new Breakpoint(validated,
                        this.convertClientLineToDebugger(line)) as DebugProtocol.Breakpoint;
                    targetBreakPoint.id = id;

                    return targetBreakPoint;
                });
            }

            response.body = {
                breakpoints: actualBreakpoints,
            };
        }

        this.sendResponse(response);
    }

    protected override threadsRequest(response: DebugProtocol.ThreadsResponse): void {
        // We have no threads, so return a dummy entry.
        response.body = {
            threads: [
                new Thread(AntlrDebugAdapter.threadId, "Interpreter"),
            ],
        };
        this.sendResponse(response);
    }

    protected override stackTraceRequest(response: DebugProtocol.StackTraceResponse,
        args: DebugProtocol.StackTraceArguments): void {

        if (!this.debugger) {
            response.body = {
                stackFrames: [],
                totalFrames: 0,
            };
            this.sendResponse(response);

            return;
        }

        const startFrame = typeof args.startFrame === "number" ? args.startFrame : 0;
        const maxLevels = typeof args.levels === "number" ? args.levels : 1000;

        const stack = this.debugger.currentStackTrace;
        const frames: StackFrame[] = [];
        for (let i = startFrame; i < stack.length; ++i) {
            const entry = stack[i];
            let frame: StackFrame;
            if (entry.next.length > 0) {
                frame = new StackFrame(i, entry.name,
                    this.createSource(entry.source),
                    this.convertDebuggerLineToClient(entry.next[0].start.row),
                    this.convertDebuggerColumnToClient(entry.next[0].start.column),
                );

                frame.presentationHint = "normal";
            } else {
                // We arrive here usually because an internal problem came up.
                // See if we can use the same line/column coordinates as the previous frame.
                let line = this.convertDebuggerLineToClient(1);
                let column = this.convertDebuggerColumnToClient(0);
                if (frames.length > 0) {
                    line = frames[frames.length - 1].line;
                    column = frames[frames.length - 1].column;
                }

                frame = new StackFrame(i, entry.name + " <missing next>",
                    this.createSource(entry.source),
                    line,
                    column,
                );

                frame.presentationHint = "label";
            }
            frames.push(frame);

            if (frames.length > maxLevels) {
                break;
            }
        }

        response.body = {
            stackFrames: frames,
            totalFrames: stack.length,
        };
        this.sendResponse(response);
    }

    protected override scopesRequest(response: DebugProtocol.ScopesResponse,
        _args: DebugProtocol.ScopesArguments): void {
        // Cache a few values that stay the same during a single request for scopes and variables.
        if (!this.debugger) {
            response.body = {
                scopes: [],
            };
            this.sendResponse(response);

            return;
        }

        this.tokens = this.debugger.tokenList;
        response.body = {
            scopes: [new Scope("Globals", varRef.globals, true)],
        };
        this.sendResponse(response);
    }

    protected override variablesRequest(response: DebugProtocol.VariablesResponse,
        args: DebugProtocol.VariablesArguments): void {
        const variables: DebugProtocol.Variable[] = [];
        const variablesReference = args.variablesReference;

        switch (variablesReference) {
            case varRef.globals: {
                if (this.tokens && this.debugger) {
                    variables.push({
                        name: "Test Input",
                        type: "string",
                        value: this.testInput,
                        variablesReference: 0,
                    });
                    variables.push({
                        name: "Input Size",
                        type: "number",
                        value: this.debugger.inputSize.toString(),
                        variablesReference: 0,
                    });
                    variables.push({
                        name: "Error Count",
                        type: "number",
                        value: this.debugger.errorCount.toString(),
                        variablesReference: 0,
                    });
                    variables.push({
                        name: "Input Tokens",
                        value: (this.tokens.length - this.debugger.currentTokenIndex).toString(),
                        variablesReference: varRef.tokens,
                        indexedVariables: this.tokens.length - this.debugger.currentTokenIndex,
                    });
                }

                break;
            }

            case varRef.tokens: {
                if (this.tokens && this.debugger) {
                    const start = this.debugger.currentTokenIndex + (args.start ?? 0);
                    const length = args.count === undefined || args.count === 0 ? this.tokens.length : args.count;
                    for (let i = 0; i < length; ++i) {
                        const index = start + i;
                        variables.push({
                            name: `${index}: ${this.debugger.tokenTypeName(this.tokens[index])}`,
                            type: "Token",
                            value: "",
                            variablesReference: varRef.tokens + index + 1,
                            presentationHint: { kind: "class", attributes: ["readonly"] },
                        });
                    }
                }

                break;
            }

            default: {
                if (variablesReference >= varRef.tokens && this.tokens) {
                    const tokenIndex = variablesReference % varRef.tokens - 1;
                    if (tokenIndex >= 0 && tokenIndex < this.tokens.length) {
                        const token = this.tokens[tokenIndex];
                        variables.push({
                            name: "text",
                            type: "string",
                            value: token.text ?? "",
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "type",
                            type: "number",
                            value: String(token.type),
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "line",
                            type: "number",
                            value: String(token.line),
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "offset",
                            type: "number",
                            value: String(token.column),
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "channel",
                            type: "number",
                            value: String(token.channel),
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "tokenIndex",
                            type: "number",
                            value: String(token.tokenIndex),
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "startIndex",
                            type: "number",
                            value: String(token.start),
                            variablesReference: 0,
                        });

                        variables.push({
                            name: "stopIndex",
                            type: "number",
                            value: String(token.stop),
                            variablesReference: 0,
                        });

                    }
                }
                break;
            }
        }

        response.body = {
            variables,
        };
        this.sendResponse(response);
    }

    protected override pauseRequest(response: DebugProtocol.PauseResponse, _args: DebugProtocol.PauseArguments): void {
        this.debugger?.pause();
        this.sendResponse(response);
    }

    protected override continueRequest(response: DebugProtocol.ContinueResponse): void {
        this.debugger?.continue();
        this.sendResponse(response);
    }

    protected override nextRequest(response: DebugProtocol.NextResponse): void {
        this.debugger?.stepOver();
        this.sendResponse(response);

    }

    protected override stepInRequest(response: DebugProtocol.StepInResponse): void {
        this.debugger?.stepIn();
        this.sendResponse(response);

    }

    protected override stepOutRequest(response: DebugProtocol.StepOutResponse): void {
        this.debugger?.stepOut();
        this.sendResponse(response);

    }

    protected override evaluateRequest(response: DebugProtocol.EvaluateResponse): void {
        response.body = {
            result: "evaluation not supported",
            variablesReference: 0,
        };
        this.sendResponse(response);
    }

    private setup(grammar: string, actionFile: string, snapshot: IAnalysisSnapshot) {
        this.debugger = this.debugService.createDebugger(grammar, actionFile, snapshot);
        if (!this.debugger) {
            throw Error("Debugger creation failed. The analysis snapshot contains no interpreter data.");
        }

        if (!this.debugger.isValid) {
            throw Error("Debugger creation failed. You are either trying to debug an unsupported file type or " +
                "the grammar could not be analyzed completely.");
        }

        this.debugger.on("stopOnStep", () => {
            this.notifyConsumers(Uri.file(grammar));
            this.showParseTreeIfHidden(grammar);
            this.parseTreeProvider?.highlightStackFrame(0);
            this.sendEvent(new StoppedEvent("step", AntlrDebugAdapter.threadId));
        });

        this.debugger.on("stopOnPause", () => {
            this.notifyConsumers(Uri.file(grammar));
            this.showParseTreeIfHidden(grammar);
            this.parseTreeProvider?.highlightStackFrame(0);
            this.sendEvent(new StoppedEvent("pause", AntlrDebugAdapter.threadId));
        });

        this.debugger.on("stopOnBreakpoint", () => {
            this.notifyConsumers(Uri.file(grammar));
            this.showParseTreeIfHidden(grammar);
            this.parseTreeProvider?.highlightStackFrame(0);
            this.sendEvent(new StoppedEvent("breakpoint", AntlrDebugAdapter.threadId));
        });

        this.debugger.on("stopOnException", () => {
            this.notifyConsumers(Uri.file(grammar));
            this.showParseTreeIfHidden(grammar);
            this.parseTreeProvider?.highlightStackFrame(0);
            this.sendEvent(new StoppedEvent("exception", AntlrDebugAdapter.threadId));
        });

        this.debugger.on("breakpointValidated", (bp: IGrammarBreakPoint) => {
            const breakpoint: DebugProtocol.Breakpoint = {
                verified: bp.validated,
                id: bp.id,
            };
            this.sendEvent(new BreakpointEvent("changed", breakpoint));
        });

        this.debugger.on("output", (...args: unknown[]) => {
            const isError = args[4] as boolean;
            const column = args[3] as number;
            const line = args[2] as number;
            const filePath = args[1] as string;
            const text = args[0] as string;

            const e: DebugProtocol.OutputEvent = new OutputEvent(`${text}\n`);
            e.body.source = filePath ? this.createSource(filePath) : undefined;
            e.body.line = line;
            e.body.column = column;
            e.body.category = isError ? "stderr" : "stdout";
            this.sendEvent(e);
        });

        this.debugger.on("end", () => {
            this.notifyConsumers(Uri.file(grammar));
            if (this.showTextualParseTree) {
                let text = "";
                this.tokens ??= this.debugger?.tokenList;

                const recognizer = this.debugger?.recognizer;
                this.tokens?.forEach((token) => {
                    text += token.toString(recognizer) + "\n";
                });
                this.sendEvent(new OutputEvent("Tokens:\n" + text + "\n"));

                const tree = this.debugger?.currentParseTree;
                if (tree) {
                    const treeText = this.parseNodeToString(tree);
                    this.sendEvent(new OutputEvent("Parse Tree:\n" + treeText + "\n"));
                } else {
                    this.sendEvent(new OutputEvent("No Parse Tree\n"));
                }
            }

            const grammarUri = Uri.file(grammar);
            if (this.autoRefresh) {
                this.parseTreeProvider?.refresh(grammarUri);
            } else if (this.showGraphicalParseTree) {
                this.parseTreeProvider?.showWebview(grammarUri, {
                    title: "Parse Tree: " + path.basename(grammar),
                });
            } else if (this.parseTreeProvider?.revealWebview(grammarUri)) {
                this.parseTreeProvider.refresh(grammarUri);
            }

            this.sendEvent(new TerminatedEvent());
            this.releaseGrammar();
        });

        this.debugger.on("error", (reason: string) => {
            const e: DebugProtocol.OutputEvent = new OutputEvent(`${reason}\n`);
            e.body.category = "stderr";
            this.sendEvent(e);
        });
    }

    //---- helpers

    private async collectErrorDiagnostics(grammarUri: string): Promise<string[]> {
        const result: string[] = [];
        const seen = new Set<string>();
        const pending = [grammarUri];
        while (pending.length > 0) {
            const uri = pending.pop()!;
            if (seen.has(uri)) {
                continue;
            }
            seen.add(uri);

            const diagnostics = await this.languageService.getDiagnostics(uri);
            for (const diagnostic of diagnostics) {
                if (diagnostic.severity === DiagnosticSeverity.Error) {
                    result.push(this.formatDiagnostic(uri, diagnostic));
                }
            }

            for (const dependency of await this.languageService.getDependencies(uri)) {
                if (!seen.has(dependency)) {
                    pending.push(dependency);
                }
            }
        }

        return result;
    }

    private formatDiagnostic(uri: string, diagnostic: IDiagnostic): string {
        const filePath = Uri.parse(uri).fsPath;
        const displayPath = this.folder ? path.relative(this.folder.uri.fsPath, filePath) : filePath;
        const line = diagnostic.range.start.line + 1;
        const column = diagnostic.range.start.character + 1;

        return `${displayPath.length > 0 ? displayPath : filePath}:${line}:${column} ${diagnostic.message}`;
    }

    private releaseGrammar(): void {
        if (this.loadedGrammar) {
            this.debugService.releaseGrammar(this.loadedGrammar);
            this.loadedGrammar = undefined;
        }
    }

    /**
     * Waits until VS Code reported this debug session as started to extensions. Extension host handlers (for
     * example the parse tree synchronization) rely on that event, so no debugger events may be emitted before it
     * fires.
     *
     * @returns A promise that resolves to true when the session started, or false when the wait was cancelled.
     */
    private waitForSessionStart(): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            this.sessionStartResolve = resolve;
            this.sessionStartListener = debug.onDidStartDebugSession((session) => {
                if (session.id === this.sessionId) {
                    this.finishSessionStartWait(true);
                }
            });
        });
    }

    private finishSessionStartWait(started: boolean): void {
        this.sessionStartListener?.dispose();
        this.sessionStartListener = undefined;

        const resolve = this.sessionStartResolve;
        this.sessionStartResolve = undefined;
        resolve?.(started);
    }

    private cancelSessionStartWait(): void {
        this.finishSessionStartWait(false);
    }

    private createSource(filePath: string): Source {
        return new Source(path.basename(filePath),
            this.convertDebuggerPathToClient(filePath), undefined, undefined, "antlr-data");
    }

    private parseNodeToString(node: IParseTreeNode, level = 0): string {
        let result = " ".repeat(level);
        switch (node.type) {
            case "rule": {
                const name = this.debugger?.ruleNameFromIndex(node.ruleIndex!);
                result += name ?? "<unknown rule>";

                if (node.children.length > 0) {
                    result += " (\n";
                    for (const child of node.children) {
                        result += this.parseNodeToString(child, level + 1);
                    }
                    result += " ".repeat(level) + ")\n";
                }
                break;
            }

            case "error": {
                result += " <Error>";
                if (node.symbol) {
                    result += "\"" + node.symbol.text + "\"\n";
                }
                break;
            }

            case "terminal": {
                result += "\"" + node.symbol!.text + "\"\n";
                break;
            }

            default:
        }

        return result;
    }

    private notifyConsumers(uri: Uri) {
        for (const consumer of this.consumers) {
            consumer.refresh(uri);
        }
    }

    private showParseTreeIfHidden(grammar: string): void {
        if (!this.showGraphicalParseTree || this.autoRefresh || !this.parseTreeProvider) {
            return;
        }

        const grammarUri = Uri.file(grammar);
        if (!this.parseTreeProvider.hasOpenParseTreeFor(grammarUri)) {
            // Keep focus on the debug view, otherwise the active stack frame is lost when the parse tree opens.
            this.parseTreeProvider.showWebview(grammarUri, {
                title: "Parse Tree: " + path.basename(grammar),
            }, true);
        }
    }

}
