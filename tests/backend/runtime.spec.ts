/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AntlrFacade } from "../../src/backend/facade.js";
import type { IRuleMappings } from "../../src/types.js";
import { ParseTreeLayout } from "../../src/webview-scripts/ParseTreeLayout.js";

describe("Runtime interpreters", () => {
    const backend = new AntlrFacade(".", process.cwd());
    const outputDir = "generated-runtime";
    const parserFile = "tests/backend/test-data/TParser.g4";
    const lexerFile = "tests/backend/test-data/TLexer.g4";
    const sentencesFile = "tests/backend/test-data/sentences.g4";
    const debuggerFile = "tests/backend/test-data/debugger.g4";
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
        await backend.generate(lexerPredicateFile, { outputDir, language: "CSharp" });
    }, 30000);

    afterAll(() => {
        backend.releaseGrammar(parserFile);
        backend.releaseGrammar(lexerFile);
        backend.releaseGrammar(sentencesFile);
        backend.releaseGrammar(debuggerFile);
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

        const breakPoint = debuggerInstance.addBreakPoint(debuggerFile, 8);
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
        })).toEqual(["number", "value", "value", "start"]);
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

        const breakPoint = debuggerInstance.addBreakPoint(path.resolve(debuggerFile), 8);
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
