/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as assert from "node:assert/strict";

import * as vscode from "vscode";

import { E2eUtils } from "./E2eUtils.js";

const extensionId = "mike-lischke.vscode-antlr4";
const grammarName = "ParseTreeE2e";
const sessionName = "Parse Tree E2E";

interface IParseTreeTestToken {
    text: string;
    tokenIndex: number;
    line: number;
    offset: number;
}

interface IParseTreeTestNode {
    type: string;
    id: number;
    name: string;
    error?: string;
    symbol?: IParseTreeTestToken;
    children: IParseTreeTestNode[];
}

interface IExtensionTestApi {
    setDebugInput(value: string, notify?: boolean): void;
    getParseTreeWebviewHtml(): string;
    getParseTreeData(): IParseTreeTestNode | undefined;
    getParseTreeSelection(): number | undefined;
    selectParseTreeNode(nodeId: number): void;
}

describe("antlr-ng parse tree view", () => {
    let testApi: IExtensionTestApi | undefined;

    const api = (): IExtensionTestApi => {
        assert.ok(testApi, "Expected the extension test API");

        return testApi;
    };

    const findNodes = (node: IParseTreeTestNode, predicate: (candidate: IParseTreeTestNode) => boolean):
        IParseTreeTestNode[] => {
        const result: IParseTreeTestNode[] = [];
        if (predicate(node)) {
            result.push(node);
        }

        for (const child of node.children) {
            result.push(...findNodes(child, predicate));
        }

        return result;
    };

    const createParseTreeGrammar = (): string => {
        return E2eUtils.createGrammarFile(grammarName, [
            `grammar ${grammarName};`,
            "",
            "start: wrapper;",
            "wrapper: expression;",
            "expression: ID SEMI;",
            "ID: [a-z]+;",
            "SEMI: ';';",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
    };

    const runParseTreeDebugSession = async (grammarPath: string, input: string): Promise<void> => {
        api().setDebugInput(input, false);
        const terminated = new Promise<void>((resolve) => {
            const disposable = vscode.debug.onDidTerminateDebugSession((session) => {
                if (session.name === sessionName) {
                    disposable.dispose();
                    resolve();
                }
            });
        });

        const started = await vscode.debug.startDebugging(undefined, {
            type: "antlr-debug",
            request: "launch",
            name: sessionName,
            grammar: grammarPath,
            startRule: "start",
            printParseTree: false,
            visualParseTree: true,
            noDebug: true,
        });
        assert.strictEqual(started, true);
        await terminated;
    };

    const openParseTreeGrammar = async (): Promise<{ grammarPath: string; document: vscode.TextDocument; }> => {
        const grammarPath = createParseTreeGrammar();
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        assert.strictEqual(document.languageId, "antlr");

        return { grammarPath, document };
    };

    const waitForParseTreeData = async (accept: (root: IParseTreeTestNode) => boolean):
        Promise<IParseTreeTestNode> => {
        return E2eUtils.waitFor("parse tree data", () => {
            return api().getParseTreeData();
        }, (root) => {
            return accept(root);
        });
    };

    const waitForParseTreeHtml = (): Promise<string> => {
        return E2eUtils.waitFor("parse tree webview HTML", () => {
            return api().getParseTreeWebviewHtml();
        }, (html) => {
            return html.length > 0;
        });
    };

    const debugLog: string[] = [];
    const recordDebugEvent = (text: string): void => {
        debugLog.push(`${new Date().toISOString().slice(11, 23)} ${text}`);
        if (debugLog.length > 120) {
            debugLog.shift();
        }
    };

    const traceDebugAdapter = (): vscode.Disposable => {
        return vscode.debug.registerDebugAdapterTrackerFactory("antlr-debug", {
            createDebugAdapterTracker: () => {
                return {
                    onWillReceiveMessage: (message: unknown) => {
                        const m = message as { type?: string; command?: string; arguments?: Record<string, unknown> };
                        if (m.type === "request") {
                            recordDebugEvent(`request ${m.command} ${JSON.stringify(m.arguments ?? {})}`);
                        }
                    },
                    onDidSendMessage: (message: unknown) => {
                        const m = message as {
                            type?: string; event?: string; command?: string; success?: boolean;
                            body?: Record<string, unknown>;
                        };

                        if (m.type === "event") {
                            recordDebugEvent(`event ${m.event} ${JSON.stringify(m.body ?? {})}`);
                        } else if (m.type === "response") {
                            recordDebugEvent(`response ${m.command} success=${m.success} `
                                + JSON.stringify(m.body ?? {}));
                        }
                    },
                    onError: (error: Error) => {
                        recordDebugEvent(`tracker error ${error.message}`);
                    },
                };
            },
        });
    };

    const focusTopStackFrame = async (breakpoint: vscode.Breakpoint): Promise<void> => {
        let lastItem = "none";
        try {
            await E2eUtils.waitFor("active stack frame", async () => {
                const item = vscode.debug.activeStackItem;
                lastItem = !item ? "none" : "frameId" in item ? `frame ${item.frameId}` : "thread";

                if (item && "frameId" in item && item.frameId === 0) {
                    return item.frameId;
                }

                if (vscode.debug.activeDebugSession?.type === "antlr-debug") {
                    // VS Code does not always focus the top stack frame after a stop in headless test windows.
                    // Focus it explicitly with the command the parse tree synchronization uses.
                    await vscode.commands.executeCommand("workbench.action.debug.callStackTop");
                }

                return undefined;
            }, () => {
                return true;
            });
        } catch (error) {
            const session = vscode.debug.activeDebugSession;
            const breakpoints = vscode.debug.breakpoints.map((bp) => {
                return `${bp.id}${bp === breakpoint ? "*" : ""}`;
            });
            const details = [
                `active stack item: ${lastItem}`,
                `active session: ${session ? `${session.id} (${session.name})` : "none"}`,
                `breakpoints: ${breakpoints.join(", ") || "none"}`,
                "--- debug log ---",
                ...debugLog.slice(-80),
            ].join("\n");

            throw new Error(`Timed out waiting for the top stack frame (${lastItem}).\n${details}`, { cause: error });
        }
    };

    before(async () => {
        const extension = vscode.extensions.getExtension(extensionId);
        assert.ok(extension, `Extension ${extensionId} was not found`);
        const exported: unknown = await extension.activate();
        assert.ok(exported && typeof exported === "object" && "getParseTreeData" in exported,
            "Expected the parse tree test API");
        testApi = exported as IExtensionTestApi;
    });

    afterEach(async () => {
        const session = vscode.debug.activeDebugSession;
        if (session) {
            await vscode.debug.stopDebugging(session);
        }

        await E2eUtils.closeWebviewTabs();
        E2eUtils.removeFixturePath(".e2e-tmp");
    });

    it("opens the parse tree webview for a debug session", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        try {
            await runParseTreeDebugSession(grammarPath, "a;");

            const tab = await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            assert.ok(tab.input instanceof vscode.TabInputWebview);

            const root = await waitForParseTreeData((candidate) => {
                return candidate.name === "start" && candidate.children.length > 0;
            });
            assert.strictEqual(root.type, "rule");
            assert.strictEqual(root.children[0].name, "wrapper");
            assert.strictEqual(root.children[0].children[0].name, "expression");

            const terminals = findNodes(root, (node) => {
                return node.type === "terminal";
            });
            assert.deepStrictEqual(terminals.map((node) => {
                return node.symbol?.text;
            }), ["a", ";"]);
            assert.deepStrictEqual(terminals.map((node) => {
                return node.symbol?.tokenIndex;
            }), [0, 1]);
            assert.strictEqual(findNodes(root, (node) => {
                return node.type === "error";
            }).length, 0);

            const html = await waitForParseTreeHtml();
            assert.ok(!html.includes("headerRulePill"));
            assert.ok(!html.includes(`>${grammarName}.g4<`));
            assert.ok(html.includes(`id="clusteredButton"`));
            assert.ok(html.includes(`id="unclusteredButton"`));
            assert.ok(html.includes(`id="toggleChainsButton"`));
            assert.ok(html.includes(`id="toggleAllButton"`));
            assert.ok(html.includes(`id="zoomOutButton"`));
            assert.ok(html.includes(`id="zoomInButton"`));
            assert.ok(html.includes(`id="zoomLevelLabel"`));
            assert.ok(html.includes(`id="parseTreeLoading"`));
            assert.ok(html.includes(`id="jumpErrorButton"`));
            assert.ok(html.includes(`id="parseTreeErrorSection"`));
            assert.ok(html.includes(`class="sidebarSection parseTreeLegend"`));
            assert.ok(html.includes("<span>Rule</span>"));
            assert.ok(html.includes("<span>Terminal</span>"));
            assert.ok(html.includes("<span>Error</span>"));
            assert.ok(!html.includes("Missing"));
            assert.ok(html.includes("ParseTreeRenderer.mjs"));
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });

    it("uses the configured parse tree layout mode", async () => {
        const configuration = vscode.workspace.getConfiguration("antlr4.parse-tree");
        const originalLayout = configuration.inspect<string>("layout")?.workspaceValue;
        await configuration.update("layout", "unclustered", vscode.ConfigurationTarget.Workspace);
        const { grammarPath, document } = await openParseTreeGrammar();
        try {
            await runParseTreeDebugSession(grammarPath, "a;");
            const html = await waitForParseTreeHtml();
            assert.ok(html.includes("layout: 1,"));
        } finally {
            await E2eUtils.closeDocument(document);
            await configuration.update("layout", originalLayout, vscode.ConfigurationTarget.Workspace);
        }
    });

    it("shows interpreter errors and their message in the parse tree data", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        try {
            await runParseTreeDebugSession(grammarPath, "a");

            await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            const root = await waitForParseTreeData((candidate) => {
                return findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length > 0;
            });
            const errors = findNodes(root, (node) => {
                return node.type === "error";
            });
            assert.strictEqual(errors.length, 1);
            const errorNode = errors[0];
            assert.strictEqual(errorNode.name, "SEMI");
            const symbol = errorNode.symbol;
            assert.ok(symbol);
            assert.strictEqual(symbol.text, "<missing ';'>");
            assert.strictEqual(symbol.tokenIndex, -1);
            assert.strictEqual(errorNode.error, "missing ';' at '<EOF>'");

            const html = await waitForParseTreeHtml();
            assert.ok(html.includes("missing ';'"));
            assert.ok(!html.includes(">Missing<"));
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });

    it("shows the parse tree when a debug run stops at a breakpoint", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        const breakpoint = new vscode.SourceBreakpoint(new vscode.Location(document.uri, new vscode.Position(4, 0)));
        vscode.debug.addBreakpoints([breakpoint]);
        try {
            api().setDebugInput("a;", false);
            const started = await vscode.debug.startDebugging(undefined, {
                type: "antlr-debug",
                request: "launch",
                name: sessionName,
                grammar: grammarPath,
                startRule: "start",
                printParseTree: false,
                visualParseTree: true,
            });
            assert.strictEqual(started, true);

            await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            const root = await waitForParseTreeData((candidate) => {
                return candidate.name === "start";
            });
            assert.ok(root);
            const session = vscode.debug.activeDebugSession;
            assert.ok(session, "Expected the debug session to remain stopped at the breakpoint");
            assert.strictEqual(session.name, sessionName);
        } finally {
            vscode.debug.removeBreakpoints([breakpoint]);
            const session = vscode.debug.activeDebugSession;
            if (session) {
                await vscode.debug.stopDebugging(session);
            }

            await E2eUtils.closeDocument(document);
        }
    });

    it("starts a new debug run and updates the parse tree when the debug input changes", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        let startedSession = false;
        let sessionListener: vscode.Disposable | undefined;
        try {
            await runParseTreeDebugSession(grammarPath, "a;");
            await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            await waitForParseTreeData((candidate) => {
                return candidate.name === "start" && findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length === 0;
            });

            sessionListener = vscode.debug.onDidStartDebugSession((session) => {
                if (session.type === "antlr-debug") {
                    startedSession = true;
                }
            });
            api().setDebugInput("a");
            const root = await waitForParseTreeData((candidate) => {
                return findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length > 0;
            });
            assert.strictEqual(startedSession, true);
            const errors = findNodes(root, (node) => {
                return node.type === "error";
            });
            assert.strictEqual(errors.length, 1);
            assert.strictEqual(errors[0].symbol?.text, "<missing ';'>");
        } finally {
            sessionListener?.dispose();
            await E2eUtils.closeDocument(document);
        }
    });

    it("starts a new debug run and updates the parse tree when the grammar is saved", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        let startedSession = false;
        let sessionListener: vscode.Disposable | undefined;
        try {
            await runParseTreeDebugSession(grammarPath, "a;");
            await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            await waitForParseTreeData((candidate) => {
                return candidate.name === "start" && findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length === 0;
            });

            const editor = await vscode.window.showTextDocument(document);
            const text = document.getText();
            const expressionStart = text.indexOf("expression: ID SEMI;");
            assert.ok(expressionStart >= 0);
            const insertPosition = document.positionAt(expressionStart + "expression: ID".length);
            const edited = await editor.edit((builder) => {
                builder.insert(insertPosition, " ID");
            });
            assert.strictEqual(edited, true);
            sessionListener = vscode.debug.onDidStartDebugSession((session) => {
                if (session.type === "antlr-debug") {
                    startedSession = true;
                }
            });
            await document.save();

            const root = await waitForParseTreeData((candidate) => {
                return findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length > 0;
            });
            assert.strictEqual(startedSession, true);
            const errors = findNodes(root, (node) => {
                return node.type === "error";
            });
            assert.ok(errors.length > 0);
        } finally {
            sessionListener?.dispose();
            await E2eUtils.closeDocument(document);
        }
    });

    it("synchronizes the stack trace and the parse tree", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        const breakpoint = new vscode.SourceBreakpoint(new vscode.Location(document.uri, new vscode.Position(4, 0)));
        const tracker = traceDebugAdapter();
        const breakpointIds = (list: readonly vscode.Breakpoint[]): string => {
            return list.map((bp) => {
                return bp.id;
            }).join(",");
        };
        const subscriptions = [
            vscode.debug.onDidStartDebugSession((session) => {
                recordDebugEvent(`started ${session.id} (${session.name})`);
            }),
            vscode.debug.onDidTerminateDebugSession((session) => {
                recordDebugEvent(`terminated ${session.id} (${session.name})`);
            }),
            vscode.debug.onDidChangeActiveDebugSession((session) => {
                recordDebugEvent(`active session changed ${session?.id ?? "none"}`);
            }),
            vscode.debug.onDidChangeActiveStackItem((item) => {
                recordDebugEvent(`active stack item changed ${!item ? "none" : "frameId" in item
                    ? `frame ${item.frameId}` : `thread ${item.threadId}`}`);
            }),
            vscode.debug.onDidChangeBreakpoints((event) => {
                recordDebugEvent(`breakpoints changed added=[${breakpointIds(event.added)}] `
                    + `removed=[${breakpointIds(event.removed)}] changed=[${breakpointIds(event.changed)}]`);
            }),
        ];
        vscode.debug.addBreakpoints([breakpoint]);
        recordDebugEvent(`added breakpoint ${breakpointIds([breakpoint])}, `
            + `${vscode.debug.breakpoints.length} in total`);
        try {
            api().setDebugInput("a;", false);
            const started = await vscode.debug.startDebugging(undefined, {
                type: "antlr-debug",
                request: "launch",
                name: sessionName,
                grammar: grammarPath,
                startRule: "start",
                printParseTree: false,
                visualParseTree: true,
            });
            assert.strictEqual(started, true);
            recordDebugEvent("startDebugging resolved, active session "
                + (vscode.debug.activeDebugSession?.id ?? "none"));

            await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            const root = await waitForParseTreeData((candidate) => {
                return findNodes(candidate, (node) => {
                    return node.type === "rule" && node.name === "expression";
                }).length > 0;
            });
            const wrapper = findNodes(root, (node) => {
                return node.type === "rule" && node.name === "wrapper";
            })[0];
            const expression = findNodes(root, (node) => {
                return node.type === "rule" && node.name === "expression";
            })[0];
            assert.ok(wrapper);
            assert.ok(expression);

            await E2eUtils.waitFor("parse tree highlight for the top stack frame", () => {
                return api().getParseTreeSelection();
            }, (nodeId) => {
                return nodeId === expression.id;
            });

            await focusTopStackFrame(breakpoint);
            await vscode.commands.executeCommand("workbench.action.debug.callStackDown");
            await E2eUtils.waitFor("parse tree selection for stack frame", () => {
                return api().getParseTreeSelection();
            }, (nodeId) => {
                return nodeId === wrapper.id;
            });

            api().selectParseTreeNode(expression.id);
            await E2eUtils.waitFor("selected stack frame", () => {
                const item = vscode.debug.activeStackItem;
                if (!item || !("frameId" in item)) {
                    return undefined;
                }

                return item.frameId;
            }, (frameId) => {
                return frameId === 0;
            });

            const editor = await E2eUtils.waitFor("grammar definition selection", () => {
                return vscode.window.activeTextEditor;
            }, (candidate) => {
                return candidate.document.uri.fsPath === grammarPath
                    && candidate.selection.active.line === 4;
            });
            assert.strictEqual(editor.document.uri.fsPath, grammarPath);
            assert.strictEqual(api().getParseTreeSelection(), expression.id);
        } finally {
            console.log("PARSE TREE DEBUG LOG\n" + debugLog.join("\n"));
            for (const subscription of subscriptions) {
                subscription.dispose();
            }

            tracker.dispose();
            vscode.debug.removeBreakpoints([breakpoint]);
            const session = vscode.debug.activeDebugSession;
            if (session) {
                await vscode.debug.stopDebugging(session);
            }

            await E2eUtils.closeDocument(document);
        }
    });

    it("reveals a distant grammar position when stepping", async () => {
        const wrapperLine = 124;
        const grammarPath = E2eUtils.createGrammarFile("StepRevealE2e", [
            "grammar StepRevealE2e;",
            "",
            "start",
            "    :",
            ...Array.from({ length: 120 }, () => {
                return "";
            }),
            "    wrapper EOF",
            "    ;",
            "",
            "wrapper",
            "    : ID",
            "    ;",
            "ID: [a-z]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        assert.strictEqual(document.languageId, "antlr");

        const breakpoint = new vscode.SourceBreakpoint(new vscode.Location(document.uri, new vscode.Position(2, 0)));
        vscode.debug.addBreakpoints([breakpoint]);
        try {
            api().setDebugInput("a", false);
            const started = await vscode.debug.startDebugging(undefined, {
                type: "antlr-debug",
                request: "launch",
                name: sessionName,
                grammar: grammarPath,
                startRule: "start",
                printParseTree: false,
                visualParseTree: true,
            });
            assert.strictEqual(started, true);

            await E2eUtils.waitFor("debug stop at start", () => {
                return vscode.debug.activeStackItem;
            }, (item) => {
                return "frameId" in item;
            });

            await vscode.commands.executeCommand("workbench.action.debug.stepInto");
            const editor = await E2eUtils.waitFor("editor reveals distant rule", () => {
                const candidate = vscode.window.visibleTextEditors.find((visible) => {
                    return visible.document.uri.fsPath === grammarPath;
                });

                return candidate;
            }, (visible) => {
                return visible.visibleRanges.some((range) => {
                    return range.start.line <= wrapperLine && range.end.line >= wrapperLine;
                });
            });
            assert.strictEqual(editor.selection.active.line, wrapperLine);
            assert.strictEqual(editor.selection.active.character, 4);
        } finally {
            vscode.debug.removeBreakpoints([breakpoint]);
            const session = vscode.debug.activeDebugSession;
            if (session) {
                await vscode.debug.stopDebugging(session);
            }

            await E2eUtils.closeDocument(document);
        }
    });

    it("updates the existing parse tree webview when debugging again", async () => {
        const { grammarPath, document } = await openParseTreeGrammar();
        try {
            await runParseTreeDebugSession(grammarPath, "a;");
            await E2eUtils.waitForWebviewTab(`Parse Tree: ${grammarName}.g4`);
            await waitForParseTreeData((candidate) => {
                return candidate.name === "start" && findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length === 0;
            });

            await runParseTreeDebugSession(grammarPath, "a");
            const root = await waitForParseTreeData((candidate) => {
                return findNodes(candidate, (node) => {
                    return node.type === "error";
                }).length > 0;
            });
            const errors = findNodes(root, (node) => {
                return node.type === "error";
            });
            assert.strictEqual(errors.length, 1);

            const parseTreeTabs = vscode.window.tabGroups.all.flatMap((group) => {
                return group.tabs;
            }).filter((candidate) => {
                return candidate.label === `Parse Tree: ${grammarName}.g4`
                    && candidate.input instanceof vscode.TabInputWebview;
            });
            assert.strictEqual(parseTreeTabs.length, 1);
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });
});
