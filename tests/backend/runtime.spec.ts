/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import type { IParseTreeNode, IRuleMappings } from "../../src/types.js";
import { ParseTreeLayout } from "../../src/webview-scripts/ParseTreeLayout.js";

describe("Runtime interpreters", () => {
    const backend = new AntlrFacade(".", process.cwd());
    const outputDir = "generated-runtime";
    const parserFile = "tests/backend/test-data/TParser.g4";
    const lexerFile = "tests/backend/test-data/TLexer.g4";
    const sentencesFile = "tests/backend/test-data/sentences.g4";
    const debuggerFile = "tests/backend/test-data/debugger.g4";
    const steppingFile = "tests/backend/test-data/stepping.g4";
    const stepping2File = "tests/backend/test-data/stepping2.g4";
    const importedMainFile = "tests/backend/test-data/importedMain.g4";
    const importedBaseFile = "tests/backend/test-data/importedBase.g4";
    const implicitTokensFile = "tests/backend/test-data/implicitTokens.g4";
    const lexerPredicateFile = "tests/backend/test-data/lexerPredicate.g4";
    const actionFile = "tests/backend/test-data/actions.js";

    const settle = (): Promise<void> => {
        return new Promise((resolve) => {
            setTimeout(resolve, 10);
        });
    };

    beforeAll(async () => {
        AntlrFacade.initialize();
        await backend.generate(parserFile, { outputDir, language: "CSharp" });
        await backend.generate(lexerFile, { outputDir, language: "CSharp" });
        await backend.generate(sentencesFile, { outputDir, language: "CSharp" });
        await backend.generate(debuggerFile, { outputDir, language: "CSharp" });
        await backend.generate(steppingFile, { outputDir, language: "CSharp" });
        await backend.generate(stepping2File, { outputDir, language: "CSharp" });
        await backend.generate(importedMainFile, { outputDir, language: "CSharp" });
        await backend.generate(implicitTokensFile, { outputDir, language: "CSharp" });
        await backend.generate(lexerPredicateFile, { outputDir, language: "CSharp" });
    }, 30000);

    afterAll(() => {
        backend.releaseGrammar(parserFile);
        backend.releaseGrammar(lexerFile);
        backend.releaseGrammar(sentencesFile);
        backend.releaseGrammar(debuggerFile);
        backend.releaseGrammar(steppingFile);
        backend.releaseGrammar(stepping2File);
        backend.releaseGrammar(importedMainFile);
        backend.releaseGrammar(importedBaseFile);
        backend.releaseGrammar(implicitTokensFile);
        backend.releaseGrammar(lexerPredicateFile);
        fs.rmSync(outputDir, { recursive: true, force: true });
    });

    it("Exposes interpreter metadata after generation", () => {
        expect(backend.getChannels(lexerFile)).toEqual([
            "DEFAULT_TOKEN_CHANNEL", "HIDDEN", "null", "null", "CommentsChannel", "DirectiveChannel",
        ]);
        expect(backend.getModes(lexerFile)).toEqual(["DEFAULT_MODE", "Mode1", "Mode2"]);
        expect(backend.getRuleList(parserFile)).toEqual([
            "main", "divide", "and_", "conquer", "special", "special2", "stat", "expr", "flowControl", "id", "array",
            "idarray", "any",
        ]);
        expect(backend.getRuleList(sentencesFile)).toEqual([
            "plusLoop", "starLoop", "alts", "blocks", "block", "alt1", "alt2", "alt3", "recursion",
        ]);

        const vocabulary = backend.getLexerVocabulary(lexerFile);
        expect(vocabulary).toBeDefined();
        expect(vocabulary?.maxTokenType).toBe(32);
        expect(vocabulary?.getSymbolicName(1)).toBe("DUMMY");
        expect(vocabulary?.getLiteralName(1)).toBeNull();
        expect(vocabulary?.getSymbolicName(2)).toBe("Return");
        expect(vocabulary?.getLiteralName(2)).toBe("'return'");

        // Split parser contexts don't carry lexer data themselves.
        expect(backend.getLexerVocabulary(parserFile)).toBeUndefined();
        expect(backend.getChannels(parserFile)).toBeUndefined();
        expect(backend.getModes(parserFile)).toBeUndefined();
        expect(backend.getRuleList(lexerFile)).toBeUndefined();
    });

    it("Runs the lexer interpreter", () => {
        expect(backend.lexTestInput(lexerFile, "return continue 42 \"hello\"")).toEqual([
            ["Return", "WS2", "Continue", "WS2", "INT", "WS2", "String", "EOF"], "",
        ]);
        expect(backend.lexTestInput(lexerFile, "foo.bar")).toEqual([
            ["ID", "ID", "EOF"], "Lexer error (1, 4): token recognition error at: '.'\n",
        ]);
        expect(backend.lexTestInput(lexerFile, "{a}")).toEqual([
            ["OpenCurly", "EOF"],
            "Lexer error (1, 2): token recognition error at: 'a'\n" +
            "Lexer error (1, 3): token recognition error at: '}'\n",
        ]);
        expect(backend.lexTestInput(lexerFile, "`")).toEqual([
            ["EOF"], "Lexer error (1, 1): token recognition error at: '`'\n",
        ]);
        expect(backend.lexTestInput(lexerFile, "")).toEqual([["EOF"], ""]);
        expect(backend.lexTestInput(lexerPredicateFile, "a")).toEqual([["A", "EOF"], ""]);
        expect(backend.lexTestInput(lexerPredicateFile, "a", actionFile)).toEqual([["B", "EOF"], ""]);
    });

    it("Runs the parser interpreter", () => {
        expect(backend.parseTestInput(sentencesFile, "0,0", "plusLoop")).toEqual([]);
        expect(backend.parseTestInput(sentencesFile, "0,", "plusLoop")).toEqual([
            "Parser error (1, 3): missing DIGITS at '<EOF>'",
        ]);
        expect(backend.parseTestInput(sentencesFile, "{abc}", "block")).toEqual([]);
        expect(backend.parseTestInput(sentencesFile, "red", "alt1")).toEqual([]);
        expect(backend.parseTestInput(sentencesFile, "green", "alt1")).toEqual([
            "Parser error (1, 1): mismatched input 'green' expecting 'red'",
        ]);
        expect(backend.parseTestInput(debuggerFile, "(1)", "start")).toEqual([]);
        expect(backend.parseTestInput(debuggerFile, "(", "start")).toHaveLength(1);
        expect(backend.parseTestInput(debuggerFile, "(1)", "start", actionFile)).not.toEqual([]);

        // A split parser context has no lexer data of its own.
        expect(backend.parseTestInput(parserFile, "a = b;", "stat")).toEqual(["No interpreter data available"]);
    });

    it("Generates parser sentences", () => {
        const ruleMappings: IRuleMappings = {
            DIGITS: "12345",
            SimpleIdentifier: ["Mike"],
            UnicodeIdentifier: ["µπåƒ"],
        };

        const filter = (sentence: string): string => {
            return sentence
                .replace(/12345/g, "")
                .replace(/Mike/g, "")
                .replace(/µπåƒ/g, "")
                .replace(/red/g, "")
                .replace(/green/g, "")
                .replace(/blue/g, "")
                .replace(/[0-9{},.:\s]/g, "");
        };

        const rules = ["plusLoop", "starLoop", "alts", "blocks", "block", "alt1", "alt2", "alt3"];
        for (const rule of rules) {
            let count = 0;
            backend.generateSentence(sentencesFile, rule, {
                count: 3,
                minLexerIterations: 1,
                maxLexerIterations: 2,
                minParserIterations: 1,
                maxParserIterations: 2,
                ruleMappings,
            }, (sentence, index) => {
                expect(index).toBe(count);
                count++;
                expect(backend.parseTestInput(sentencesFile, sentence, rule)).toEqual([]);
                expect(filter(sentence)).toHaveLength(0);
            });
            expect(count).toBe(3);
        }
    });

    it("Generates lexer token sentences", () => {
        const ruleMappings: IRuleMappings = {
            DIGITS: "12345",
            SimpleIdentifier: ["Mike"],
            UnicodeIdentifier: ["µπåƒ"],
        };

        for (const tokenRule of ["DIGITS", "SimpleIdentifier", "UnicodeIdentifier"]) {
            let count = 0;
            backend.generateSentence(sentencesFile, tokenRule, {
                count: 2,
                minLexerIterations: 1,
                maxLexerIterations: 2,
                ruleMappings,
            }, (sentence, index) => {
                expect(index).toBe(count);
                count++;
                expect(sentence.trim().length).toBeGreaterThan(0);

                const [tokens, error] = backend.lexTestInput(sentencesFile, sentence);
                expect(error).toBe("");
                expect(tokens[0]).toBe(tokenRule);
            });
            expect(count).toBe(2);
        }
    });

    it("Generates sentences for a split grammar", () => {
        const sentences: string[] = [];
        backend.generateSentence(parserFile, "id", {
            count: 2,
            minLexerIterations: 1,
            maxLexerIterations: 2,
            minParserIterations: 1,
            maxParserIterations: 2,
            ruleMappings: { ID: "abc" },
        }, (sentence, index) => {
            expect(index).toBe(sentences.length);
            sentences.push(sentence);
        });

        expect(sentences).toHaveLength(2);
        for (const sentence of sentences) {
            expect(sentence.trim().length).toBeGreaterThan(0);
            const debuggerInstance = backend.createDebugger(parserFile, "", outputDir);
            expect(debuggerInstance).toBeDefined();
            if (debuggerInstance) {
                debuggerInstance.start(debuggerInstance.ruleIndexFromName("id"), sentence, true);
                expect(debuggerInstance.errorCount).toBe(0);
            }
        }
    });

    it("Reports sentence generation errors", () => {
        const collect = (file: string, rule: string): Array<[string, number]> => {
            const results: Array<[string, number]> = [];
            backend.generateSentence(file, rule, {}, (sentence, index) => {
                results.push([sentence, index]);
            });

            return results;
        };

        expect(collect(sentencesFile, "")).toEqual([["[No rule specified]", 0]]);
        expect(collect(sentencesFile, "missingRule")).toEqual([["[Undefined rule]", 0]]);
        expect(collect(sentencesFile, "MISSING")).toEqual([["[Virtual or undefined token]", 0]]);
        expect(collect(lexerFile, "missingRule")).toEqual([["[No parser data available]", 0]]);

        const freshFile = "tests/backend/test-data/freshRuntime.g4";
        backend.loadGrammar(freshFile, "grammar freshRuntime; start: A; A: 'a';");
        try {
            expect(collect(freshFile, "start")).toEqual([["[No grammar data available]", 0]]);
        } finally {
            backend.releaseGrammar(freshFile);
        }
    });

    it("Reports missing lexer data for a split parser", () => {
        const isolated = new AntlrFacade(".", process.cwd());
        try {
            isolated.loadGrammar(parserFile);
            isolated.getContext(parserFile).setupInterpreters(outputDir);
            // Drop the imported lexer context so no interpreter data is available for it.
            isolated.releaseGrammar(lexerFile);

            const results: Array<[string, number]> = [];
            isolated.generateSentence(parserFile, "array", {}, (sentence, index) => {
                results.push([sentence, index]);
            });
            expect(results).toEqual([["[No lexer data available]", 0]]);
        } finally {
            isolated.releaseGrammar(parserFile);
        }
    });

    it("Evaluates semantic predicates from an action file in the debugger", async () => {
        const withoutActions = backend.createDebugger(debuggerFile, "", outputDir);
        expect(withoutActions).toBeDefined();
        if (withoutActions) {
            await settle();
            withoutActions.start(withoutActions.ruleIndexFromName("start"), "(1)", true);
            expect(withoutActions.errorCount).toBe(0);
        }

        const withActions = backend.createDebugger(debuggerFile, actionFile, outputDir);
        expect(withActions).toBeDefined();
        if (withActions) {
            await settle();
            withActions.start(withActions.ruleIndexFromName("start"), "(1)", true);
            expect(withActions.errorCount).toBeGreaterThan(0);
        }
    });

    it("Steps through a grammar with breakpoints", async () => {
        const debuggerInstance = backend.createDebugger(debuggerFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        expect(debuggerInstance.isValid).toBe(true);
        expect(debuggerInstance.ruleNameFromIndex(0)).toBe("start");
        expect(debuggerInstance.ruleNameFromIndex(1)).toBe("value");
        expect(debuggerInstance.ruleNameFromIndex(2)).toBe("number");
        expect(debuggerInstance.ruleNameFromIndex(99)).toBeUndefined();
        expect(debuggerInstance.ruleIndexFromName("value")).toBe(1);
        expect(debuggerInstance.ruleIndexFromName("missing")).toBe(-1);

        const events: string[] = [];
        for (const name of ["stopOnStep", "stopOnBreakpoint", "end", "output", "breakpointValidated"]) {
            debuggerInstance.on(name, () => {
                events.push(name);
            });
        }

        const invalidBreakPoint = debuggerInstance.addBreakPoint(debuggerFile, 2);
        expect(invalidBreakPoint).toMatchObject({ validated: false, line: 2 });

        const breakPoint = debuggerInstance.addBreakPoint(debuggerFile, 7);
        expect(breakPoint.validated).toBe(true);
        expect(breakPoint.line).toBe(7);
        await settle();
        expect(events).toEqual(["breakpointValidated"]);
        events.length = 0;

        debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), "(1)", false);
        await settle();
        expect(events).toContain("stopOnBreakpoint");
        expect(debuggerInstance.currentStackTrace.map((frame) => {
            return frame.name;
        })).toEqual(["value", "start"]);
        expect(debuggerInstance.currentTokenIndex).toBe(0);
        expect(debuggerInstance.getStackInfo(0)).toBe("Context value");
        expect(debuggerInstance.getStackInfo(1)).toBe("Context start");
        expect(debuggerInstance.getStackInfo(2)).toBe("Invalid Stack Frame");
        expect(debuggerInstance.getStackInfo(5)).toBe("Invalid Stack Frame");
        const partialTree = debuggerInstance.currentParseTree;
        expect(partialTree?.name).toBe("start");
        const valueNode = partialTree?.children[0];
        expect(valueNode?.name).toBe("value");
        expect(debuggerInstance.currentStackTrace[0].nodeId).toBe(valueNode?.id);
        expect(debuggerInstance.currentStackTrace[1].nodeId).toBe(partialTree?.id);
        events.length = 0;

        debuggerInstance.stepOut();
        await settle();
        expect(events).toEqual(["stopOnBreakpoint"]);
        expect(debuggerInstance.currentStackTrace.map((frame) => {
            return frame.name;
        })).toEqual(["value", "value", "start"]);
        expect(debuggerInstance.currentTokenIndex).toBe(1);
        events.length = 0;

        debuggerInstance.stepIn();
        await settle();
        expect(events).toEqual(["stopOnStep"]);
        expect(debuggerInstance.currentStackTrace.map((frame) => {
            return frame.name;
        })).toEqual(["value", "value", "start"]);
        expect(debuggerInstance.currentStackTrace[0].next[0].start).toEqual({ column: 6, row: 8 });
        events.length = 0;

        debuggerInstance.stepIn();
        await settle();
        expect(events).toEqual(["stopOnStep"]);
        expect(debuggerInstance.currentStackTrace.map((frame) => {
            return frame.name;
        })).toEqual(["number", "value", "value", "start"]);
        expect(debuggerInstance.currentStackTrace[0].next[0].start).toEqual({ column: 0, row: 12 });
        events.length = 0;

        debuggerInstance.continue();
        await settle();
        expect(events).toEqual(["end"]);
        expect(debuggerInstance.currentStackTrace.map((frame) => {
            return frame.name;
        })).toEqual(["start"]);
        expect(debuggerInstance.currentTokenIndex).toBe(3);
        expect(debuggerInstance.errorCount).toBe(0);
        expect(debuggerInstance.inputSize).toBe(4);
        expect(debuggerInstance.tokenList.map((token) => {
            return [token.text, debuggerInstance.tokenTypeName(token)];
        })).toEqual([
            ["(", "LPAREN"],
            ["1", "INT"],
            [")", "RPAREN"],
            ["<EOF>", "EOF"],
        ]);

        const tree = debuggerInstance.currentParseTree;
        expect(tree?.name).toBe("start");
        expect(tree?.children.map((child) => {
            return child.name;
        })).toEqual(["value"]);
        expect(debuggerInstance.currentStackTrace[0].nodeId).toBe(tree?.id);
        expect(debuggerInstance.getStackInfo(1)).toBe("Invalid Stack Frame");
    });

    it("Stops at breakpoints on individual alternatives", async () => {
        const checkBreakpoint = async (file: string, input: string, line: number, expectHit: boolean,
            expectedTop?: { name: string; row: number; column: number; }) => {
            const debuggerInstance = backend.createDebugger(file, "", outputDir);
            expect(debuggerInstance).toBeDefined();
            if (!debuggerInstance) {
                return;
            }

            const events: string[] = [];
            for (const name of ["stopOnStep", "stopOnBreakpoint", "end"]) {
                debuggerInstance.on(name, () => {
                    events.push(name);
                });
            }

            const breakPoint = debuggerInstance.addBreakPoint(file, line);
            expect(breakPoint.validated).toBe(true);
            expect(breakPoint.line).toBe(line);

            debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), input, false);
            await settle();
            if (!expectHit) {
                expect(events).toEqual(["end"]);

                return;
            }

            expect(events).toEqual(["stopOnBreakpoint"]);
            const top = debuggerInstance.currentStackTrace[0];
            expect(top.name).toBe(expectedTop?.name);
            expect(top.next[0].start).toEqual({ row: expectedTop?.row, column: expectedTop?.column });

            events.length = 0;
            debuggerInstance.continue();
            await settle();
            expect(events).toEqual(["end"]);
        };

        await checkBreakpoint(debuggerFile, "1", 8, true, { name: "value", row: 8, column: 6 });
        await checkBreakpoint(debuggerFile, "1", 9, false);
        await checkBreakpoint(debuggerFile, "(1)", 9, true, { name: "value", row: 9, column: 6 });
        await checkBreakpoint(steppingFile, "a and b", 17, true, { name: "expr", row: 17, column: 6 });
        await checkBreakpoint(steppingFile, "a, b", 17, false);
    });

    it("Keeps breakpoints from other sources and matches normalized paths", async () => {
        const debuggerInstance = backend.createDebugger(debuggerFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        const events: string[] = [];
        for (const name of ["stopOnBreakpoint", "end"]) {
            debuggerInstance.on(name, () => {
                events.push(name);
            });
        }

        const breakPoint = debuggerInstance.addBreakPoint(path.resolve(debuggerFile), 7);
        expect(breakPoint.validated).toBe(true);
        expect(breakPoint.line).toBe(7);

        const otherBreakPoint = debuggerInstance.addBreakPoint("tests/backend/test-data/other.g4", 2);
        expect(otherBreakPoint.validated).toBe(false);
        debuggerInstance.clearBreakPointsForSource("tests/backend/test-data/other.g4");

        debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), "(1)", false);
        await settle();
        expect(events).toContain("stopOnBreakpoint");

        const clearedDebugger = backend.createDebugger(debuggerFile, "", outputDir);
        expect(clearedDebugger).toBeDefined();
        if (!clearedDebugger) {
            return;
        }

        const clearedEvents: string[] = [];
        clearedDebugger.on("end", () => {
            clearedEvents.push("end");
        });

        clearedDebugger.addBreakPoint(path.resolve(debuggerFile), 8);
        clearedDebugger.clearBreakPointsForSource(debuggerFile);
        clearedDebugger.start(clearedDebugger.ruleIndexFromName("start"), "(1)", false);
        await settle();
        expect(clearedEvents).toEqual(["end"]);
    });

    it("Finds a valid next position at every step", async () => {
        for (const input of ["a, b", "a and b", "a or b", "*, a is b"]) {
            const debuggerInstance = backend.createDebugger(steppingFile, "", outputDir);
            expect(debuggerInstance).toBeDefined();
            if (!debuggerInstance) {
                return;
            }

            const events: string[] = [];
            debuggerInstance.on("end", () => {
                events.push("end");
            });
            debuggerInstance.addBreakPoint(steppingFile, 3);
            debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), input, false);
            await settle();

            const stops: Array<{ name: string; row: number; column: number; }> = [];
            while (!events.includes("end") && stops.length < 100) {
                const stack = debuggerInstance.currentStackTrace;
                expect(stack.length).toBeGreaterThan(0);
                for (const frame of stack) {
                    expect(frame.next.length, `${input}: frame ${frame.name} has no next position`)
                        .toBeGreaterThan(0);
                }

                const next = stack[0].next[0].start;
                expect(next.row).toBeGreaterThan(0);
                stops.push({ name: stack[0].name, row: next.row, column: next.column });

                debuggerInstance.stepIn();
                await settle();
            }

            expect(events).toEqual(["end"]);
            expect(debuggerInstance.errorCount).toBe(0);
            const hasStop = (name: string, row: number, column: number): boolean => {
                return stops.some((stop) => {
                    return stop.name === name && stop.row === row && stop.column === column;
                });
            };

            if (input === "a, b") {
                expect(hasStop("start", 3, 0)).toBe(true);
                expect(hasStop("start", 4, 14)).toBe(true);
                expect(hasStop("expr", 15, 0)).toBe(true);
                expect(hasStop("expr", 16, 6)).toBe(true);
                expect(hasStop("expr", 16, 14)).toBe(true);
                expect(hasStop("expr", 16, 15)).toBe(false);
                expect(hasStop("expr", 16, 32)).toBe(false);
                expect(hasStop("expr", 18, 4)).toBe(true);
                expect(hasStop("selectItem", 12, 11)).toBe(true);
                expect(hasStop("selectItemList", 8, 33)).toBe(true);
                expect(hasStop("selectItemList", 9, 4)).toBe(true);
            } else if (input === "a and b") {
                expect(hasStop("expr", 17, 6)).toBe(true);
                expect(hasStop("expr", 17, 12)).toBe(true);
                expect(hasStop("expr", 17, 34)).toBe(true);
                expect(hasStop("expr", 17, 36)).toBe(true);
            } else if (input === "a or b") {
                expect(hasStop("expr", 17, 6)).toBe(true);
                expect(hasStop("expr", 17, 25)).toBe(true);
                expect(hasStop("expr", 17, 34)).toBe(true);
                expect(hasStop("expr", 17, 36)).toBe(true);
            } else {
                expect(hasStop("selectItemList", 8, 20)).toBe(true);
                expect(hasStop("selectItemList", 8, 33)).toBe(true);
            }
        }
    });

    it("Walks rule starts, ends, block ends and left recursion loops", async () => {
        const collectStops = async (startRule: string, input: string, breakpointLine: number) => {
            const debuggerInstance = backend.createDebugger(stepping2File, "", outputDir);
            expect(debuggerInstance).toBeDefined();
            if (!debuggerInstance) {
                return [];
            }

            const events: string[] = [];
            debuggerInstance.on("end", () => {
                events.push("end");
            });
            debuggerInstance.addBreakPoint(stepping2File, breakpointLine);
            debuggerInstance.start(debuggerInstance.ruleIndexFromName(startRule), input, false);
            await settle();

            const stops: Array<{ name: string; row: number; column: number; }> = [];
            while (!events.includes("end") && stops.length < 100) {
                const stack = debuggerInstance.currentStackTrace;
                expect(stack.length).toBeGreaterThan(0);
                for (const frame of stack) {
                    expect(frame.next.length).toBeGreaterThan(0);
                }

                const next = stack[0].next[0].start;
                stops.push({ name: stack[0].name, row: next.row, column: next.column });
                debuggerInstance.stepIn();
                await settle();
            }

            expect(events).toEqual(["end"]);
            expect(debuggerInstance.errorCount).toBe(0);

            return stops;
        };

        const hasStop = (stops: Array<{ name: string; row: number; column: number; }>,
            name: string, row: number, column: number): boolean => {
            return stops.some((stop) => {
                return stop.name === name && stop.row === row && stop.column === column;
            });
        };

        const repeated = await collectStops("calc", "1 + 2 + 3", 7);
        expect(hasStop(repeated, "calc", 7, 0)).toBe(true);
        expect(hasStop(repeated, "calc", 10, 6)).toBe(true);
        expect(hasStop(repeated, "calc", 8, 6)).toBe(true);
        expect(hasStop(repeated, "calc", 8, 11)).toBe(true);

        const star = await collectStops("calc", "1 * 2", 7);
        expect(hasStop(star, "calc", 9, 6)).toBe(true);
        expect(hasStop(star, "calc", 9, 11)).toBe(true);
        expect(hasStop(star, "calc", 8, 6)).toBe(false);

        const empty = await collectStops("emptyAlts", "", 17);
        expect(hasStop(empty, "emptyAlts", 17, 0)).toBe(true);
        expect(hasStop(empty, "emptyAlts", 20, 4)).toBe(false);
        expect(hasStop(empty, "emptyAlts", 21, 4)).toBe(true);
        expect(hasStop(empty, "emptyAlts", 18, 6)).toBe(false);

        const alpha = await collectStops("emptyAlts", "a", 17);
        expect(hasStop(alpha, "emptyAlts", 18, 6)).toBe(true);

        const beta = await collectStops("emptyAlts", "b", 17);
        expect(hasStop(beta, "emptyAlts", 19, 6)).toBe(true);

        const separate = await collectStops("separateColon", "a", 23);
        expect(hasStop(separate, "separateColon", 23, 0)).toBe(true);
        expect(hasStop(separate, "separateColon", 25, 4)).toBe(true);
        expect(hasStop(separate, "separateColon", 24, 4)).toBe(false);

        const separateBeta = await collectStops("separateColon", "b", 23);
        expect(hasStop(separateBeta, "separateColon", 26, 6)).toBe(true);

        const wildcard = await collectStops("wildcardSet", "a b", 32);
        expect(hasStop(wildcard, "wildcardSet", 32, 0)).toBe(true);
        expect(hasStop(wildcard, "wildcardSet", 33, 6)).toBe(true);
        expect(hasStop(wildcard, "wildcardSet", 33, 8)).toBe(true);
        expect(hasStop(wildcard, "wildcardSet", 34, 4)).toBe(true);

        const positionsOf = (stops: Array<{ name: string; row: number; column: number; }>,
            name: string): number[][] => {
            return stops.filter((stop) => {
                return stop.name === name;
            }).map((stop) => {
                return [stop.row, stop.column];
            });
        };

        const skippedBlock = await collectStops("optionalBlock", "a b", 36);
        expect(positionsOf(skippedBlock, "optionalBlock")).toEqual([
            [36, 0],
            [37, 6],
            [37, 12],
            [37, 26],
            [38, 4],
        ]);

        const enteredBlock = await collectStops("optionalBlock", "a b a b", 36);
        expect(positionsOf(enteredBlock, "optionalBlock")).toEqual([
            [36, 0],
            [37, 6],
            [37, 13],
            [37, 18],
            [37, 23],
            [37, 26],
            [38, 4],
        ]);

        const skippedStar = await collectStops("optionalStar", "a b", 40);
        expect(positionsOf(skippedStar, "optionalStar")).toEqual([
            [40, 0],
            [41, 6],
            [41, 12],
            [41, 26],
            [42, 4],
        ]);
    });

    it("Maps stepping positions into imported grammars", async () => {
        const debuggerInstance = backend.createDebugger(importedMainFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        const events: string[] = [];
        debuggerInstance.on("end", () => {
            events.push("end");
        });
        debuggerInstance.addBreakPoint(importedMainFile, 5);
        debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), "a", false);
        await settle();

        const stops: Array<{ name: string; source: string; row: number; column: number; }> = [];
        while (!events.includes("end") && stops.length < 50) {
            const stack = debuggerInstance.currentStackTrace;
            expect(stack.length).toBeGreaterThan(0);
            const top = stack[0];
            expect(top.next.length).toBeGreaterThan(0);
            stops.push({
                name: top.name,
                source: top.source,
                row: top.next[0].start.row,
                column: top.next[0].start.column,
            });
            debuggerInstance.stepIn();
            await settle();
        }

        expect(events).toEqual(["end"]);
        const hasStop = (name: string, source: string, row: number, column: number): boolean => {
            return stops.some((stop) => {
                return stop.name === name && path.resolve(stop.source) === path.resolve(source)
                    && stop.row === row && stop.column === column;
            });
        };

        expect(hasStop("alpha", importedBaseFile, 3, 0)).toBe(true);
        expect(hasStop("alpha", importedBaseFile, 4, 6)).toBe(true);
        expect(hasStop("alpha", importedBaseFile, 5, 4)).toBe(true);
        expect(hasStop("start", importedMainFile, 6, 12)).toBe(true);
        expect(hasStop("start", importedMainFile, 7, 4)).toBe(true);
    });

    it("Updates the parse tree while inside a left-recursive rule", async () => {
        const debuggerInstance = backend.createDebugger(steppingFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        const events: string[] = [];
        debuggerInstance.on("end", () => {
            events.push("end");
        });
        debuggerInstance.addBreakPoint(steppingFile, 3);
        debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), "a and b", false);
        await settle();

        const findRuleNode = (node: IParseTreeNode | undefined, name: string): IParseTreeNode | undefined => {
            if (!node) {
                return undefined;
            }
            if (node.type === "rule" && node.name === name) {
                return node;
            }
            for (const child of node.children) {
                const found = findRuleNode(child, name);
                if (found) {
                    return found;
                }
            }

            return undefined;
        };

        const hasNestedExpr = (node: IParseTreeNode | undefined): boolean => {
            if (!node) {
                return false;
            }
            if (node.name === "expr" && node.children.some((child) => {
                return child.type === "rule" && child.name === "expr";
            })) {
                return true;
            }

            return node.children.some((child) => {
                return hasNestedExpr(child);
            });
        };

        let sawPartialExpr = false;
        let sawNestedExpr = false;
        for (let step = 0; step < 150 && !events.includes("end") && !(sawPartialExpr && sawNestedExpr);
            ++step) {
            const stack = debuggerInstance.currentStackTrace;
            const tree = debuggerInstance.currentParseTree;
            if (stack[0]?.name === "boolPri" && stack.some((frame) => {
                return frame.name === "expr";
            })) {
                const expr = findRuleNode(tree, "expr");
                if (findRuleNode(expr, "boolPri")) {
                    sawPartialExpr = true;
                }
            }

            if (stack.some((frame) => {
                return frame.name === "expr";
            }) && hasNestedExpr(tree)) {
                sawNestedExpr = true;
            }

            if (!(sawPartialExpr && sawNestedExpr)) {
                debuggerInstance.stepIn();
                await settle();
            }
        }

        expect(sawPartialExpr).toBe(true);
        expect(sawNestedExpr).toBe(true);
    });

    it("Pauses the parser interpreter", async () => {
        const debuggerInstance = backend.createDebugger(debuggerFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        const events: string[] = [];
        for (const name of ["stopOnStep", "stopOnBreakpoint", "end"]) {
            debuggerInstance.on(name, () => {
                events.push(name);
            });
        }

        debuggerInstance.addBreakPoint(debuggerFile, 8);
        debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), "(1)", false);
        await settle();
        expect(events).toEqual(["stopOnBreakpoint"]);
        events.length = 0;

        debuggerInstance.pause();
        debuggerInstance.continue();
        await settle();
        expect(events).toEqual(["stopOnStep"]);
    });

    it("Parses input in the debugger without stopping", async () => {
        const debuggerInstance = backend.createDebugger(debuggerFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        const events: string[] = [];
        debuggerInstance.on("end", () => {
            events.push("end");
        });

        debuggerInstance.start(0, "(1)", true);
        await settle();
        expect(events).toEqual(["end"]);
        expect(debuggerInstance.errorCount).toBe(0);
        expect(debuggerInstance.tokenList.map((token) => {
            return token.text;
        })).toEqual(["(", "1", ")", "<EOF>"]);
        expect(debuggerInstance.currentParseTree?.name).toBe("start");
        expect(debuggerInstance.currentParseTree?.children.map((child) => {
            return child.name;
        })).toEqual(["value"]);

        const invalid = backend.createDebugger(debuggerFile, "", outputDir);
        expect(invalid).toBeDefined();
        if (invalid) {
            invalid.start(0, "(", true);
            expect(invalid.errorCount).toBe(1);
            expect(invalid.tokenList.map((token) => {
                return token.text;
            })).toEqual(["(", "<EOF>"]);
        }
    });

    it("Attaches interpreter error messages to parse tree error nodes", async () => {
        const debuggerInstance = backend.createDebugger(sentencesFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        debuggerInstance.start(debuggerInstance.ruleIndexFromName("plusLoop"), "0,", true);
        await settle();
        expect(debuggerInstance.errorCount).toBe(1);

        const errors = ParseTreeLayout.findErrorNodes(debuggerInstance.currentParseTree);
        expect(errors).toHaveLength(1);
        expect(errors[0].ruleName).toBe("plusLoop");
        expect(errors[0].node.symbol?.text).toBe("<missing DIGITS>");
        expect(errors[0].node.error).toBe("missing DIGITS at '<EOF>'");
    });

    it("Displays implicit literal tokens with their literal text", async () => {
        const debuggerInstance = backend.createDebugger(implicitTokensFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        debuggerInstance.start(debuggerInstance.ruleIndexFromName("start"), "(a)", false);
        await settle();
        const tree = debuggerInstance.currentParseTree;
        expect(tree).toBeDefined();
        if (!tree) {
            return;
        }

        const openToken = tree.children[0];
        expect(openToken.type).toBe("terminal");
        expect(openToken.name).toBe("(");
        expect(openToken.implicit).toBe(true);
        expect(openToken.symbol?.name).toMatch(/^T__\d+$/);
        expect(openToken.symbol?.literalName).toBe("'('");
        expect(openToken.symbol?.implicit).toBe(true);

        const visible = ParseTreeLayout.buildVisibleTree(tree, new Set(), false);
        expect(visible?.children[0].label).toBe("(");
        expect(visible?.children[0].value).toBe("");

        const filtered = ParseTreeLayout.buildVisibleTree(tree, new Set(), false, /^T__\d+$/);
        expect(filtered?.children.map((child) => {
            return child.label;
        })).toEqual(["value"]);
    });

    it("Creates a debugger for a lexer grammar", async () => {
        const debuggerInstance = backend.createDebugger(lexerFile, "", outputDir);
        expect(debuggerInstance).toBeDefined();
        if (!debuggerInstance) {
            return;
        }

        expect(debuggerInstance.isValid).toBe(true);
        expect(debuggerInstance.ruleNameFromIndex(0)).toBeUndefined();
        expect(debuggerInstance.ruleIndexFromName("ID")).toBe(-1);
        expect(debuggerInstance.getStackInfo(0)).toBe("Invalid Stack Frame");
        expect(debuggerInstance.errorCount).toBe(0);

        const events: string[] = [];
        debuggerInstance.on("end", () => {
            events.push("end");
        });
        debuggerInstance.start(0, "return continue", false);
        await settle();
        expect(events).toEqual(["end"]);
        expect(debuggerInstance.tokenList.map((token) => {
            return [token.text, debuggerInstance.tokenTypeName(token)];
        })).toEqual([
            ["return", "Return"],
            [" ", "WS2"],
            ["continue", "Continue"],
            ["<EOF>", "EOF"],
        ]);
    });

    it("Releases the grammar context held by a debugger session", async () => {
        const isolated = new AntlrFacade(".", process.cwd());
        isolated.loadGrammar(debuggerFile);
        try {
            const debuggerInstance = isolated.createDebugger(debuggerFile, "", outputDir);
            expect(debuggerInstance?.isValid).toBe(true);
            expect(isolated.getSelfDiagnostics().contextCount).toBe(1);

            const events: string[] = [];
            debuggerInstance?.on("end", () => {
                events.push("end");
            });
            debuggerInstance?.start(debuggerInstance.ruleIndexFromName("start"), "(1)", true);
            await settle();
            expect(events).toEqual(["end"]);
        } finally {
            isolated.releaseGrammar(debuggerFile);
        }

        expect(isolated.getSelfDiagnostics().contextCount).toBe(0);
    });

    it("Rejects grammars without loaded interpreter data", () => {
        const isolated = new AntlrFacade(".", process.cwd());
        try {
            const debuggerInstance = isolated.createDebugger(debuggerFile, "", "generated-missing");
            expect(debuggerInstance).toBeDefined();
            expect(debuggerInstance?.isValid).toBe(false);
        } finally {
            isolated.releaseGrammar(debuggerFile);
        }
    });
});
