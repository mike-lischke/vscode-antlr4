/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
    ATNDeserializer, CharStream, CommonTokenStream, ParserRuleContext, TerminalNode, Vocabulary,
} from "antlr4ng";
import type { ParseTree } from "antlr4ng";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { GrammarBackend } from "../../src/backend/GrammarBackend.js";
import { InterpreterErrorListener } from "../../src/language-service/analysis/InterpreterErrorListener.js";
import type { IInterpreterData } from "../../src/language-service/analysis/GrammarModel.js";
import { PredicateLexerInterpreter } from "../../src/language-service/analysis/PredicateLexerInterpreter.js";
import { PredicateParserInterpreter } from "../../src/language-service/analysis/PredicateParserInterpreter.js";
import type { IPosition, IRange, IWorkspaceEdit } from "../../src/language-service/api/index.js";
import { LocalAntlrLanguageService } from "../../src/language-service/LocalAntlrLanguageService.js";

const offsetAt = (text: string, position: IPosition): number => {
    const lines = text.split("\n");
    let offset = 0;
    for (let i = 0; i < position.line; i++) {
        offset += lines[i].length + 1;
    }

    return offset + position.character;
};

const applyTextEdits = (text: string, edits: Array<{ range: IRange; newText: string; }>): string => {
    const sorted = edits.map((edit) => {
        return {
            start: offsetAt(text, edit.range.start),
            end: offsetAt(text, edit.range.end),
            newText: edit.newText,
        };
    }).sort((left, right) => {
        return right.start - left.start;
    });

    let result = text;
    for (const edit of sorted) {
        result = result.substring(0, edit.start) + edit.newText + result.substring(edit.end);
    }

    return result;
};

const applyWorkspaceEdit = (files: Map<string, string>, edit: IWorkspaceEdit | undefined):
    Map<string, string> => {
    if (!edit) {
        return files;
    }

    const result = new Map(files);
    for (const [uri, edits] of Object.entries(edit.changes)) {
        result.set(uri, applyTextEdits(result.get(uri) ?? "", edits));
    }

    for (const [uri, text] of Object.entries(edit.creates ?? {})) {
        result.set(uri, text);
    }

    for (const uri of edit.deletes ?? []) {
        result.delete(uri);
    }

    return result;
};

const toInterpreterData = (snapshot: {
    literalNames: Array<string | null>;
    symbolicNames: Array<string | null>;
    ruleNames: string[];
    channels: string[];
    modes: string[];
    serializedATN: number[];
}): IInterpreterData => {
    return {
        atn: new ATNDeserializer().deserialize(snapshot.serializedATN),
        vocabulary: new Vocabulary(snapshot.literalNames, snapshot.symbolicNames),
        ruleNames: [...snapshot.ruleNames],
        channels: [...snapshot.channels],
        modes: [...snapshot.modes],
    };
};

const parseSnapshot = async (service: LocalAntlrLanguageService, uri: string, input: string,
    startRule: string): Promise<{ tree: ParseTree; errors: string[]; tokens: string[]; ruleNames: string[]; }> => {
    const snapshot = await service.getAnalysisSnapshot(uri);
    expect(snapshot.diagnostics).toEqual([]);
    expect(snapshot.lexer).toBeDefined();
    expect(snapshot.parser).toBeDefined();
    const lexerSnapshot = snapshot.lexer;
    const parserSnapshot = snapshot.parser;
    if (!lexerSnapshot || !parserSnapshot) {
        throw new Error("Expected interpreter data.");
    }

    const errors: string[] = [];
    const lexer = new PredicateLexerInterpreter("<test>", toInterpreterData(lexerSnapshot),
        CharStream.fromString(input), lexerSnapshot.predicates, undefined);
    lexer.removeErrorListeners();
    lexer.addErrorListener(new InterpreterErrorListener("Lexer", (message) => {
        errors.push(message);
    }));
    const tokenStream = new CommonTokenStream(lexer);
    const parser = new PredicateParserInterpreter("<test>", toInterpreterData(parserSnapshot), tokenStream,
        parserSnapshot.predicates, undefined);
    parser.buildParseTrees = true;
    parser.removeErrorListeners();
    parser.addErrorListener(new InterpreterErrorListener("Parser", (message) => {
        errors.push(message);
    }));
    const ruleIndex = parser.getRuleIndex(startRule);
    const tree = parser.parse(ruleIndex);
    const tokens = tokenStream.getTokens().map((token) => {
        return token.text;
    }).filter((text) => {
        return text !== undefined && text !== "<EOF>";
    }) as string[];

    return { tree, errors, tokens, ruleNames: [...parserSnapshot.ruleNames] };
};

const canonicalTree = (node: ParseTree, ruleNames: string[]): string => {
    if (node instanceof TerminalNode) {
        return node.getText();
    }

    if (node instanceof ParserRuleContext) {
        const name = node.ruleIndex >= 0 ? ruleNames[node.ruleIndex] : "rule";
        const children = node.children.map((child) => {
            return canonicalTree(child, ruleNames);
        }).join(" ");

        return `${name}(${children})`;
    }

    return node.getText();
};

describe("Grammar composition refactorings", () => {
    const outputDirectory = path.resolve("composition-test-output");
    let service: LocalAntlrLanguageService;

    const uriFor = (fileName: string): string => {
        return pathToFileURL(path.join(outputDirectory, fileName)).toString();
    };

    const openGrammar = (fileName: string, text: string): string => {
        const uri = uriFor(fileName);
        service.didOpen({ uri, languageId: "antlr", version: 1, text });

        return uri;
    };

    const writeFiles = (files: Map<string, string>): void => {
        for (const [uri, text] of files) {
            const filePath = fileURLToPath(uri);
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, text, "utf8");
        }
    };

    beforeAll(() => {
        LocalAntlrLanguageService.initialize();
    });

    beforeEach(async () => {
        fs.mkdirSync(outputDirectory, { recursive: true });
        service = new LocalAntlrLanguageService(new GrammarBackend());
        await service.initialize({ initializationOptions: { baseDir: outputDirectory } });
    });

    afterEach(() => {
        service.dispose();
        fs.rmSync(outputDirectory, { recursive: true, force: true });
    });

    it("Splits a combined grammar into lexer and parser grammars and preserves parsing", async () => {
        const combinedText = [
            "grammar Calc;",
            "options { language = Java; caseInsensitive = true; }",
            "tokens { VIRTUAL }",
            "@header { int x; }",
            "@parser::members { int z; }",
            "@lexer::members { int y; }",
            "expr: term (('+' | '-') term)*;",
            "term: INT | ID | '(' expr ')' | 'if' ID;",
            "ID: [a-z]+;",
            "INT: [0-9]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ].join("\n");
        const combinedUri = openGrammar("Calc.g4", combinedText);
        const originalFiles = new Map([[combinedUri, combinedText]]);
        writeFiles(originalFiles);
        const corpus = ["if a", "(foo)", "if bar + 42 - x"];

        const expected = [];
        for (const input of corpus) {
            expected.push(await parseSnapshot(service, combinedUri, input, "expr"));
        }

        const result = await service.getRefactoringEdits(combinedUri, { kind: "splitGrammar" });
        expect(result.reason).toBeUndefined();
        expect(result.edit?.deletes).toBeUndefined();
        expect(result.edit?.changes).toEqual({});
        const lexerUri = uriFor("CalcLexer.g4");
        const parserUri = uriFor("CalcParser.g4");
        expect(Object.keys(result.edit?.creates ?? {})).toEqual([lexerUri, parserUri]);
        const lexerText = result.edit?.creates?.[lexerUri] ?? "";
        const parserText = result.edit?.creates?.[parserUri] ?? "";
        expect(lexerText).toContain("lexer grammar CalcLexer;");
        expect(lexerText).toContain("caseInsensitive = true;");
        expect(lexerText).toContain("tokens { VIRTUAL }");
        expect(lexerText).toContain("@lexer::members { int y; }");
        expect(lexerText).not.toContain("@header");
        expect(lexerText).toContain("language = Java;");
        expect(lexerText).toContain("PLUS : '+';");
        expect(lexerText).toContain("IF : 'if';");
        expect(lexerText.indexOf("PLUS : '+';")).toBeLessThan(lexerText.indexOf("ID: [a-z]+;"));
        expect(parserText).toContain("parser grammar CalcParser;");
        expect(parserText).toContain("tokenVocab = CalcLexer;");
        expect(parserText).toContain("language = Java;");
        expect(parserText).toContain("@header { int x; }");
        expect(parserText).toContain("@parser::members { int z; }");
        expect(parserText).not.toContain("@lexer");
        expect(parserText).toContain("expr: term ((PLUS | MINUS) term)*;");
        expect(parserText).toContain("term: INT | ID | LPAREN expr RPAREN | IF ID;");

        const splitFiles = applyWorkspaceEdit(originalFiles, result.edit);
        writeFiles(splitFiles);
        service.dispose();
        service = new LocalAntlrLanguageService(new GrammarBackend());
        await service.initialize({ initializationOptions: { baseDir: outputDirectory } });
        service.didOpen({ uri: parserUri, languageId: "antlr", version: 1, text: parserText });
        service.didOpen({ uri: lexerUri, languageId: "antlr", version: 1, text: lexerText });

        for (let i = 0; i < corpus.length; i++) {
            const actual = await parseSnapshot(service, parserUri, corpus[i], "expr");
            expect(actual.errors).toEqual([]);
            expect(actual.tokens).toEqual(expected[i].tokens);
            expect(canonicalTree(actual.tree, actual.ruleNames)).toBe(
                canonicalTree(expected[i].tree, expected[i].ruleNames),
            );
        }

        const combineResult = await service.getRefactoringEdits(parserUri, { kind: "combineGrammar" });
        expect(combineResult.reason).toBeUndefined();
        expect(combineResult.edit?.deletes).toBeUndefined();
        expect(combineResult.edit?.changes).toEqual({});
        const combinedUriAgain = uriFor("Calc_2.g4");
        expect(Object.keys(combineResult.edit?.creates ?? {})).toEqual([combinedUriAgain]);
        expect(combineResult.edit?.creates?.[combinedUriAgain]).toContain("grammar Calc_2;");
        expect(fs.existsSync(fileURLToPath(parserUri))).toBe(true);
        expect(fs.existsSync(fileURLToPath(lexerUri))).toBe(true);
        expect(fs.existsSync(fileURLToPath(combinedUri))).toBe(true);
        const recombinedText = combineResult.edit?.creates?.[combinedUriAgain] ?? "";
        expect(recombinedText).toContain("@header { int x; }");
        expect(recombinedText).toContain("@parser::members { int z; }");
        expect(recombinedText).toContain("@lexer::members { int y; }");
        expect(recombinedText).toContain("language = Java;");
        expect(recombinedText).toContain("caseInsensitive = true;");

        const combinedFiles = new Map([[combinedUriAgain, recombinedText]]);
        writeFiles(combinedFiles);
        service.dispose();
        service = new LocalAntlrLanguageService(new GrammarBackend());
        await service.initialize({ initializationOptions: { baseDir: outputDirectory } });
        service.didOpen({ uri: combinedUriAgain, languageId: "antlr", version: 1, text: recombinedText });
        for (let i = 0; i < corpus.length; i++) {
            const actual = await parseSnapshot(service, combinedUriAgain, corpus[i], "expr");
            expect(actual.errors).toEqual([]);
            expect(actual.tokens).toEqual(expected[i].tokens);
            expect(canonicalTree(actual.tree, actual.ruleNames)).toBe(
                canonicalTree(expected[i].tree, expected[i].ruleNames),
            );
        }
    });

    it("Uses literal aliases and custom literal token names when splitting", async () => {
        const text = [
            "grammar Literals;",
            "start: 'if' ID | '+' 'if' | '-' ;",
            "ID: [a-z]+;",
            "IF: 'if';",
            "",
        ].join("\n");
        const uri = openGrammar("Literals.g4", text);
        const result = await service.getRefactoringEdits(uri, {
            kind: "splitGrammar",
            literalTokenNames: { "+": "ADD_TOKEN" },
        });
        expect(result.reason).toBeUndefined();
        const lexerText = result.edit?.creates?.[uriFor("LiteralsLexer.g4")] ?? "";
        const parserText = result.edit?.creates?.[uriFor("LiteralsParser.g4")] ?? "";
        expect(lexerText).toContain("IF: 'if';");
        expect(lexerText).not.toContain("IF : 'if';");
        expect(lexerText).toContain("ADD_TOKEN : '+';");
        expect(lexerText).toContain("MINUS : '-';");
        expect(parserText).toContain("start: IF ID | ADD_TOKEN IF | MINUS ;");

        const collision = await service.getRefactoringEdits(uri, {
            kind: "splitGrammar",
            literalTokenNames: { "+": "ID" },
        });
        expect(collision.reason).toContain("already used");

        const invalid = await service.getRefactoringEdits(uri, {
            kind: "splitGrammar",
            literalTokenNames: { "+": "lower" },
        });
        expect(invalid.reason).toContain("not a valid lexer token name");
    });

    it("Refuses to split non-combined grammars and validates output files", async () => {
        const lexerUri = openGrammar("OnlyLexer.g4", "lexer grammar OnlyLexer;\nA: 'a';\n");
        expect((await service.getRefactoringEdits(lexerUri, { kind: "splitGrammar" })).reason)
            .toContain("combined grammar");

        const combinedUri = openGrammar("Conflict.g4", "grammar Conflict;\nstart: 'a';\n");
        const existingLexerPath = fileURLToPath(uriFor("ConflictLexer.g4"));
        fs.writeFileSync(existingLexerPath, "lexer grammar ConflictLexer;\n", "utf8");
        const conflictResult = await service.getRefactoringEdits(combinedUri, { kind: "splitGrammar" });
        expect(conflictResult.reason).toBeUndefined();
        expect(conflictResult.edit?.deletes).toBeUndefined();
        expect(conflictResult.edit?.creates?.[uriFor("ConflictLexer.g4")]).toBeUndefined();
        expect(conflictResult.edit?.creates?.[uriFor("ConflictLexer_2.g4")])
            .toContain("lexer grammar ConflictLexer_2;");
        expect(conflictResult.edit?.creates?.[uriFor("ConflictParser.g4")])
            .toContain("tokenVocab = ConflictLexer_2;");
        expect(fs.readFileSync(existingLexerPath, "utf8")).toBe("lexer grammar ConflictLexer;\n");

        const importsUri = openGrammar("Importing.g4", "grammar Importing;\nimport Other;\nstart: 'a';\n");
        expect((await service.getRefactoringEdits(importsUri, { kind: "splitGrammar" })).reason)
            .toContain("Inline the grammar imports");
    });

    it("Copies comments when splitting a combined grammar", async () => {
        const text = [
            "// File header comment",
            "/* Block header comment */",
            "grammar Commented;",
            "// $antlr-format columnLimit 120",
            "",
            "// Options comment",
            "options {",
            "    // Language option comment",
            "    language = Java; // Trailing option comment",
            "}",
            "// Tokens comment",
            "tokens {",
            "    // Token comment",
            "    VIRTUAL",
            "}",
            "@parser::members { /* Action comment */ int p; }",
            "// Lexer rule comment",
            "ID: [a-z]+; // Trailing ID comment",
            "// Parser rule comment",
            "start: ID 'x'; // Trailing start comment",
            "// End comment",
            "",
        ].join("\n");
        const uri = openGrammar("Commented.g4", text);
        const result = await service.getRefactoringEdits(uri, { kind: "splitGrammar" });
        expect(result.reason).toBeUndefined();
        const lexerText = result.edit?.creates?.[uriFor("CommentedLexer.g4")] ?? "";
        const parserText = result.edit?.creates?.[uriFor("CommentedParser.g4")] ?? "";

        for (const expected of [
            "// File header comment",
            "/* Block header comment */",
            "// Options comment",
        ]) {
            expect(lexerText, `lexer missing ${expected}`).toContain(expected);
            expect(parserText, `parser missing ${expected}`).toContain(expected);
        }

        expect(lexerText).toContain("// $antlr-format columnLimit 120");
        expect(parserText).not.toContain("// $antlr-format columnLimit 120");

        expect(lexerText).toContain("// Language option comment");
        expect(lexerText).toContain("language = Java; // Trailing option comment");
        expect(lexerText).toContain("// Tokens comment");
        expect(lexerText).toContain("// Token comment");
        expect(lexerText).toContain("// Lexer rule comment");
        expect(lexerText).toContain("ID: [a-z]+; // Trailing ID comment");
        expect(lexerText).not.toContain("// Parser rule comment");
        expect(lexerText).not.toContain("Action comment");

        expect(parserText).toContain("// Language option comment");
        expect(parserText).toContain("language = Java; // Trailing option comment");
        expect(parserText).toContain("/* Action comment */");
        expect(parserText).toContain("// Parser rule comment");
        expect(parserText).toContain("// Trailing start comment");
        expect(parserText).toContain("// End comment");
        expect(parserText).not.toContain("// Tokens comment");
        expect(parserText).not.toContain("// Lexer rule comment");
    });

    it("Copies comments when combining lexer and parser grammars", async () => {
        const lexerText = [
            "// Lexer header comment",
            "lexer grammar CommentLexer; // Lexer declaration comment",
            "options {",
            "    // Lexer option comment",
            "    caseInsensitive = true;",
            "}",
            "tokens {",
            "    // Token comment",
            "    A // Token A comment",
            "}",
            "// Lexer rule comment",
            "A: 'a'; // Trailing lexer rule comment",
            "",
        ].join("\n");
        const parserText = [
            "// Parser header comment",
            "parser grammar CommentParser; // Parser declaration comment",
            "options {",
            "    tokenVocab = CommentLexer; // Parser tokenVocab comment",
            "}",
            "@parser::members { int p; } // Parser action comment",
            "// Parser rule comment",
            "",
            "start: A; // Trailing parser rule comment",
            "",
        ].join("\n");
        const lexerUri = openGrammar("CommentLexer.g4", lexerText);
        const parserUri = openGrammar("CommentParser.g4", parserText);
        writeFiles(new Map([[lexerUri, lexerText], [parserUri, parserText]]));

        const result = await service.getRefactoringEdits(parserUri, { kind: "combineGrammar" });
        expect(result.reason).toBeUndefined();
        const combined = result.edit?.creates?.[uriFor("Comment.g4")] ?? "";
        for (const expected of [
            "// Lexer header comment",
            "// Parser header comment",
            "// Lexer declaration comment",
            "// Parser declaration comment",
            "// Lexer option comment",
            "// Parser tokenVocab comment",
            "caseInsensitive = true;",
            "// Token comment",
            "// Token A comment",
            "// Lexer rule comment",
            "// Trailing lexer rule comment",
            "// Parser action comment",
            "// Parser rule comment",
            "// Trailing parser rule comment",
        ]) {
            expect(combined, `combined missing ${expected}`).toContain(expected);
        }

        expect(combined.indexOf("// Parser rule comment")).toBeGreaterThan(combined.indexOf("A: 'a';"));
        expect(combined.indexOf("// Parser rule comment")).toBeLessThan(combined.indexOf("start: A;"));
    });

    it("Keeps lexer and parser headers apart when splitting a previously combined grammar", async () => {
        const lexerText = [
            "lexer grammar HeaderSplitLexer;",
            "/* Shared grammar header */",
            "// $antlr-format shared directive",
            "",
            "options {",
            "    superClass = LexerBase;",
            "}",
            "// Lexer rule comment",
            "A: 'a';",
            "",
        ].join("\n");
        const parserText = [
            "parser grammar HeaderSplitParser;",
            "/* Shared grammar header */",
            "// $antlr-format shared directive",
            "",
            "options {",
            "    superClass = ParserBase;",
            "    tokenVocab = HeaderSplitLexer;",
            "}",
            "// Insert here parser header.",
            "",
            "start: A;",
            "",
        ].join("\n");
        const lexerUri = openGrammar("HeaderSplitLexer.g4", lexerText);
        const parserUri = openGrammar("HeaderSplitParser.g4", parserText);
        writeFiles(new Map([[lexerUri, lexerText], [parserUri, parserText]]));

        const combineResult = await service.getRefactoringEdits(parserUri, { kind: "combineGrammar" });
        expect(combineResult.reason).toBeUndefined();
        expect(combineResult.warnings?.some((warning) => {
            return warning.includes("superClass");
        })).toBe(true);
        const combinedText = combineResult.edit?.creates?.[uriFor("HeaderSplit.g4")] ?? "";
        const combinedUri = openGrammar("HeaderSplit.g4", combinedText);

        const splitResult = await service.getRefactoringEdits(combinedUri, {
            kind: "splitGrammar",
            lexerName: "HeaderSplitOutLexer",
            parserName: "HeaderSplitOutParser",
        });
        expect(splitResult.reason).toBeUndefined();
        const splitLexer = splitResult.edit?.creates?.[uriFor("HeaderSplitOutLexer.g4")] ?? "";
        const splitParser = splitResult.edit?.creates?.[uriFor("HeaderSplitOutParser.g4")] ?? "";
        const occurrences = (text: string, value: string): number => {
            return text.split(value).length - 1;
        };

        expect(occurrences(splitLexer, "/* Shared grammar header */")).toBe(1);
        expect(splitLexer).toContain("// $antlr-format shared directive");
        expect(splitLexer).toContain("// Lexer rule comment");
        expect(splitLexer.indexOf("/* Shared grammar header */")).toBeLessThan(splitLexer.indexOf("A: 'a';"));
        expect(occurrences(splitParser, "/* Shared grammar header */")).toBe(1);
        expect(splitParser).toContain("// $antlr-format shared directive");
        expect(splitParser).not.toContain("// Lexer rule comment");
        expect(splitParser).toContain("// Insert here parser header.");
        expect(splitParser.indexOf("/* Shared grammar header */")).toBeLessThan(splitParser.indexOf("options {"));
        expect(splitParser.indexOf("// $antlr-format shared directive"))
            .toBeLessThan(splitParser.indexOf("options {"));
        expect(splitParser.indexOf("// Insert here parser header."))
            .toBeGreaterThan(splitParser.indexOf("}"));
        expect(splitParser.indexOf("// Insert here parser header.")).toBeLessThan(splitParser.indexOf("start: A;"));
    });

    it("Restores the parser preamble from older combined grammars with a single blank line", async () => {
        const text = [
            "grammar LegacyHeader;",
            "/* Shared header */",
            "// $antlr-format shared",
            "",
            "options { superClass = ParserBase; }",
            "tokens { VIRTUAL }",
            "",
            "ID: [a-z]+;",
            "",
            "/* Shared header */",
            "// $antlr-format shared",
            "",
            "// Insert here @header for parser.",
            "",
            "start: ID;",
            "",
        ].join("\n");
        const uri = openGrammar("LegacyHeader.g4", text);
        const result = await service.getRefactoringEdits(uri, {
            kind: "splitGrammar",
            lexerName: "LegacyHeaderOutLexer",
            parserName: "LegacyHeaderOutParser",
        });
        expect(result.reason).toBeUndefined();
        const parser = result.edit?.creates?.[uriFor("LegacyHeaderOutParser.g4")] ?? "";
        expect(parser.indexOf("/* Shared header */")).toBeLessThan(parser.indexOf("options {"));
        expect(parser.indexOf("// $antlr-format shared")).toBeLessThan(parser.indexOf("options {"));
        expect(parser.indexOf("// Insert here @header for parser.")).toBeGreaterThan(parser.indexOf("}"));
        expect(parser.indexOf("// Insert here @header for parser.")).toBeLessThan(parser.indexOf("start: ID;"));
    });

    it("Preserves original whitespace and line breaks when splitting and combining", async () => {
        const separatorComment = `//${"-".repeat(118)}`;
        const dmlComment = `//--------------- DML statements ${"-".repeat(87)}`;
        const longDeleteLine = "            | tableRef ({this.isServerVersionGe80017()}? tableAlias)? "
            + "partitionDelete? whereClause? orderClause? simpleLimitClause?";
        const importBlock = [
            separatorComment,
            "",
            "importStatement",
            "    : IMPORT_SYMBOL TABLE_SYMBOL FROM_SYMBOL textStringLiteralList",
            "    ;",
            "",
            dmlComment,
            "",
            "callStatement",
            "    : CALL_SYMBOL procedureRef (OPEN_PAR_SYMBOL exprList? CLOSE_PAR_SYMBOL)?",
            "    ;",
            "",
        ].join("\n");
        const deleteRule = [
            "deleteStatement",
            "    : withClause? DELETE_SYMBOL deleteStatementOption* (",
            "        FROM_SYMBOL (",
            "            tableAliasRefList USING_SYMBOL tableReferenceList whereClause? // Multi table variant 1.",
            longDeleteLine,
            "            // Single table delete.",
            "        )",
            "        | tableAliasRefList FROM_SYMBOL tableReferenceList whereClause? // Multi table variant 2.",
            "    )",
            "    ;",
            "",
        ].join("\n");
        const parserText = [
            "parser grammar WhitespaceParser;",
            "options { tokenVocab = WhitespaceLexer; }",
            "",
            importBlock,
            deleteRule,
            "",
        ].join("\n");
        const tokensBlock = [
            "tokens {",
            "    IMPORT_SYMBOL,",
            "",
            "    // Other tokens comment",
            "    OTHER_SYMBOL // Trailing token comment",
            "}",
        ].join("\n");
        const lexerText = [
            "lexer grammar WhitespaceLexer;",
            "",
            tokensBlock,
            "",
            "IMPORT_SYMBOL: 'import';",
            "",
        ].join("\n");
        const lexerUri = openGrammar("WhitespaceLexer.g4", lexerText);
        const parserUri = openGrammar("WhitespaceParser.g4", parserText);
        writeFiles(new Map([[lexerUri, lexerText], [parserUri, parserText]]));

        const combineResult = await service.getRefactoringEdits(parserUri, { kind: "combineGrammar" });
        expect(combineResult.reason).toBeUndefined();
        const combined = combineResult.edit?.creates?.[uriFor("Whitespace.g4")] ?? "";
        expect(combined).toContain(tokensBlock);
        expect(combined).toContain(importBlock);
        expect(combined).toContain(deleteRule);
        expect(combined).toContain(longDeleteLine);
        expect(combined).not.toContain("simpleLimitClause\n");

        const splitText = [
            "grammar WhitespaceSplit;",
            "",
            importBlock,
            deleteRule,
            "ID: [a-z]+;",
            "",
        ].join("\n");
        const splitUri = openGrammar("WhitespaceSplit.g4", splitText);
        const splitResult = await service.getRefactoringEdits(splitUri, { kind: "splitGrammar" });
        expect(splitResult.reason).toBeUndefined();
        const splitParser = splitResult.edit?.creates?.[uriFor("WhitespaceSplitParser.g4")] ?? "";
        expect(splitParser).toContain(importBlock);
        expect(splitParser).toContain(deleteRule);
        expect(splitParser).not.toContain("simpleLimitClause\n");
    });

    it("Keeps source preamble comments with their grammar section when combining", async () => {
        const lexerText = [
            "lexer grammar SectionLexer;",
            "/* Lexer copyright */",
            "// $antlr-format lexer directive",
            "",
            "options {",
            "    superClass = LexerBase;",
            "}",
            "tokens { VIRTUAL }",
            "// Insert here lexer header.",
            "",
            "// Lexer rules separator",
            "",
            "A: 'a';",
            "",
        ].join("\n");
        const parserText = [
            "parser grammar SectionParser;",
            "/* Parser copyright */",
            "// $antlr-format parser directive",
            "",
            "options {",
            "    superClass = ParserBase;",
            "    tokenVocab = SectionLexer;",
            "}",
            "// Insert here parser header.",
            "",
            "// Parser rules separator",
            "",
            "start: A;",
            "",
        ].join("\n");
        const lexerUri = openGrammar("SectionLexer.g4", lexerText);
        const parserUri = openGrammar("SectionParser.g4", parserText);
        writeFiles(new Map([[lexerUri, lexerText], [parserUri, parserText]]));

        const result = await service.getRefactoringEdits(parserUri, { kind: "combineGrammar" });
        expect(result.reason).toBeUndefined();
        const combined = result.edit?.creates?.[uriFor("Section.g4")] ?? "";
        const lexerRuleIndex = combined.indexOf("A: 'a';");
        const parserRuleIndex = combined.indexOf("start: A;");
        expect(combined.indexOf("/* Lexer copyright */")).toBeLessThan(combined.indexOf("options {"));
        expect(combined.indexOf("// $antlr-format lexer directive")).toBeLessThan(combined.indexOf("options {"));
        expect(combined.indexOf("/* Parser copyright */")).toBeGreaterThan(lexerRuleIndex);
        expect(combined.indexOf("/* Parser copyright */")).toBeLessThan(parserRuleIndex);
        expect(combined.indexOf("// $antlr-format parser directive")).toBeGreaterThan(lexerRuleIndex);
        expect(combined.indexOf("// $antlr-format parser directive")).toBeLessThan(parserRuleIndex);
        expect(combined.indexOf("// Insert here parser header.")).toBeGreaterThan(combined.indexOf(
            "/* Parser copyright */",
        ));
        expect(combined.indexOf("// Insert here parser header.")).toBeLessThan(parserRuleIndex);
        expect(combined.indexOf("// Insert here lexer header.")).toBeLessThan(lexerRuleIndex);
    });

    it("Distributes channels and actions and resolves literal token name collisions", async () => {
        const text = [
            "grammar ChannelGrammar;",
            "channels { COMMENTS }",
            "@parser::members { int parserMember; }",
            "start: '=' | '+' A;",
            "PLUS: [x]+;",
            "A: 'a' -> channel(COMMENTS);",
            "",
        ].join("\n");
        const uri = openGrammar("ChannelGrammar.g4", text);
        const result = await service.getRefactoringEdits(uri, {
            kind: "splitGrammar",
            lexerName: "ChannelTokens",
            parserName: "ChannelSyntax",
        });
        expect(result.reason).toBeUndefined();
        const lexerText = result.edit?.creates?.[uriFor("ChannelTokens.g4")] ?? "";
        const parserText = result.edit?.creates?.[uriFor("ChannelSyntax.g4")] ?? "";
        expect(lexerText).toContain("lexer grammar ChannelTokens;");
        expect(lexerText).toContain("channels { COMMENTS }");
        expect(lexerText).toContain("EQUALS : '=';");
        expect(lexerText).toContain("PLUS_2 : '+';");
        expect(lexerText.indexOf("PLUS_2 : '+';")).toBeLessThan(lexerText.indexOf("PLUS: [x]+;"));
        expect(lexerText).not.toContain("@parser::members");
        expect(parserText).toContain("parser grammar ChannelSyntax;");
        expect(parserText).toContain("tokenVocab = ChannelTokens;");
        expect(parserText).toContain("@parser::members { int parserMember; }");
        expect(parserText).not.toContain("channels");
        expect(parserText).toContain("start: EQUALS | PLUS_2 A;");
    });

    it("Combines a parser and lexer grammar and rejects lexer modes and channels", async () => {
        const lexerText = [
            "lexer grammar ExprLexer;",
            "options { caseInsensitive = true; }",
            "tokens { VIRTUAL }",
            "PLUS: '+';",
            "INT: [0-9]+;",
            "",
        ].join("\n");
        const parserText = [
            "parser grammar ExprParser;",
            "options { tokenVocab = ExprLexer; }",
            "@parser::members { int x; }",
            "expr: INT (PLUS INT)*;",
            "",
        ].join("\n");
        const lexerUri = openGrammar("ExprLexer.g4", lexerText);
        const parserUri = openGrammar("ExprParser.g4", parserText);
        writeFiles(new Map([[lexerUri, lexerText], [parserUri, parserText]]));

        const result = await service.getRefactoringEdits(parserUri, {
            kind: "combineGrammar",
            name: "Expr",
        });
        expect(result.reason).toBeUndefined();
        expect(result.edit?.deletes).toBeUndefined();
        expect(result.edit?.changes).toEqual({});
        const combinedUri = uriFor("Expr.g4");
        expect(result.edit?.creates?.[combinedUri]).toContain("grammar Expr;");
        expect(result.edit?.creates?.[combinedUri]).toContain("caseInsensitive = true;");
        expect(result.edit?.creates?.[combinedUri]).toContain("tokens { VIRTUAL }");
        expect(result.edit?.creates?.[combinedUri]).toContain("@parser::members { int x; }");
        expect(fs.existsSync(fileURLToPath(parserUri))).toBe(true);
        expect(fs.existsSync(fileURLToPath(lexerUri))).toBe(true);
        const combinedText = result.edit?.creates?.[combinedUri] ?? "";
        writeFiles(new Map([[combinedUri, combinedText]]));
        service.didOpen({ uri: combinedUri, languageId: "antlr", version: 1, text: combinedText });
        const parsed = await parseSnapshot(service, combinedUri, "1+2", "expr");
        expect(parsed.errors).toEqual([]);

        const modeLexerUri = openGrammar("ModeLexer.g4", "lexer grammar ModeLexer;\nA: 'a';\nmode M;\nB: 'b';\n");
        const modeParserUri = openGrammar("ModeParser.g4",
            "parser grammar ModeParser;\noptions { tokenVocab = ModeLexer; }\nstart: A;\n");
        fs.writeFileSync(fileURLToPath(modeLexerUri), "lexer grammar ModeLexer;\nA: 'a';\nmode M;\nB: 'b';\n");
        fs.writeFileSync(fileURLToPath(modeParserUri),
            "parser grammar ModeParser;\noptions { tokenVocab = ModeLexer; }\nstart: A;\n");
        expect((await service.getRefactoringEdits(modeParserUri, { kind: "combineGrammar" })).reason)
            .toContain("modes");

        const channelLexerUri = openGrammar("ChannelLexer.g4",
            "lexer grammar ChannelLexer;\nchannels { COMMENTS }\nA: 'a';\n");
        const channelParserUri = openGrammar("ChannelParser.g4",
            "parser grammar ChannelParser;\noptions { tokenVocab = ChannelLexer; }\nstart: A;\n");
        fs.writeFileSync(fileURLToPath(channelLexerUri),
            "lexer grammar ChannelLexer;\nchannels { COMMENTS }\nA: 'a';\n");
        fs.writeFileSync(fileURLToPath(channelParserUri),
            "parser grammar ChannelParser;\noptions { tokenVocab = ChannelLexer; }\nstart: A;\n");
        expect((await service.getRefactoringEdits(channelParserUri, { kind: "combineGrammar" })).reason)
            .toContain("channels");

        expect((await service.getRefactoringEdits(combinedUri, { kind: "combineGrammar" })).reason)
            .toContain("already a combined grammar");

        const lexerSourceText = [
            "lexer grammar LexSourceLexer;",
            "options { caseInsensitive = true; }",
            "A: 'a';",
            "",
        ].join("\n");
        const parserSourceText = [
            "parser grammar LexSourceParser;",
            "options { tokenVocab = LexSourceLexer; }",
            "start: A;",
            "",
        ].join("\n");
        const lexerSourceUri = openGrammar("LexSourceLexer.g4", lexerSourceText);
        const parserSourceUri = openGrammar("LexSourceParser.g4", parserSourceText);
        writeFiles(new Map([[lexerSourceUri, lexerSourceText], [parserSourceUri, parserSourceText]]));
        const fromLexer = await service.getRefactoringEdits(lexerSourceUri, {
            kind: "combineGrammar",
            parserUri: parserSourceUri,
        });
        expect(fromLexer.reason).toBeUndefined();
        expect(fromLexer.edit?.deletes).toBeUndefined();
        const lexSourceCombined = uriFor("LexSource.g4");
        expect(fromLexer.edit?.creates?.[lexSourceCombined]).toContain("grammar LexSource;");
        expect(fromLexer.edit?.creates?.[lexSourceCombined]).toContain("caseInsensitive = true;");
        expect(fs.existsSync(fileURLToPath(lexerSourceUri))).toBe(true);
        expect(fs.existsSync(fileURLToPath(parserSourceUri))).toBe(true);

        const conflictLexerUri = openGrammar("ConflictLexer.g4",
            "lexer grammar ConflictLexer;\noptions { language = CSharp; }\nA: 'a';\n");
        const conflictParserUri = openGrammar("ConflictParser.g4",
            "parser grammar ConflictParser;\noptions { tokenVocab = ConflictLexer; language = Java; }\n"
            + "start: A;\n");
        writeFiles(new Map([
            [conflictLexerUri, "lexer grammar ConflictLexer;\noptions { language = CSharp; }\nA: 'a';\n"],
            [conflictParserUri, "parser grammar ConflictParser;\n"
                + "options { tokenVocab = ConflictLexer; language = Java; }\nstart: A;\n"],
        ]));
        expect((await service.getRefactoringEdits(conflictParserUri, { kind: "combineGrammar" })).reason)
            .toContain("conflicting values for option 'language'");

        const superLexerText = "lexer grammar SuperLexer;\noptions { superClass = LexerBase; }\nA: 'a';\n";
        const superParserText = [
            "parser grammar SuperParser;",
            "options { tokenVocab = SuperLexer; superClass = ParserBase; }",
            "start: A;",
            "",
        ].join("\n");
        const superLexerUri = openGrammar("SuperLexer.g4", superLexerText);
        const superParserUri = openGrammar("SuperParser.g4", superParserText);
        writeFiles(new Map([[superLexerUri, superLexerText], [superParserUri, superParserText]]));
        const superResult = await service.getRefactoringEdits(superParserUri, { kind: "combineGrammar" });
        expect(superResult.reason).toBeUndefined();
        expect(superResult.warnings).toEqual([
            "The lexer option 'superClass' cannot be preserved in a combined grammar and was omitted.",
        ]);
        const superCombined = superResult.edit?.creates?.[uriFor("Super.g4")] ?? "";
        expect(superCombined).toContain("superClass = ParserBase;");
        expect(superCombined).not.toContain("LexerBase");
        expect(superCombined).toContain("grammar Super;");
    });

    it("Inlines imports recursively with root rules and imported definitions merged", async () => {
        const rootText = [
            "parser grammar Root;",
            "import Common;",
            "@members { void root() {} }",
            "shared: ID ID;",
            "start: commonRule shared;",
            "",
        ].join("\n");
        const commonText = [
            "parser grammar Common;",
            "import Extra;",
            "tokens { VIRTUAL }",
            "@members { void common() {} }",
            "shared: ID;",
            "commonRule: extraRule;",
            "",
        ].join("\n");
        const extraText = [
            "parser grammar Extra;",
            "extraRule: ID;",
            "",
        ].join("\n");
        const rootUri = openGrammar("Root.g4", rootText);
        const commonUri = uriFor("Common.g4");
        const extraUri = uriFor("Extra.g4");
        writeFiles(new Map([
            [rootUri, rootText],
            [commonUri, commonText],
            [extraUri, extraText],
        ]));

        const result = await service.getRefactoringEdits(rootUri, { kind: "inlineImports" });
        expect(result.reason).toBeUndefined();
        const edited = applyTextEdits(rootText, result.edit?.changes[rootUri] ?? []);
        expect(edited).not.toContain("import Common;");
        expect(edited).toContain("void root() {}");
        expect(edited).toContain("void common() {}");
        expect(edited.match(/@members/g)?.length).toBe(1);
        expect(edited).toContain("tokens { VIRTUAL }");
        expect(edited).toContain("commonRule: extraRule;");
        expect(edited).toContain("extraRule: ID;");
        expect(edited.match(/shared: ID ID;/g)?.length).toBe(1);
        expect(edited).not.toContain("shared: ID;");
    });

    it("Inlines path imports and merges tokens, channels and modes", async () => {
        const rootText = [
            "lexer grammar RootLex;",
            "import 'lib/common.g4';",
            "tokens { ROOT }",
            "channels { C1 }",
            "A: 'a';",
            "",
        ].join("\n");
        const commonText = [
            "lexer grammar CommonLex;",
            "tokens { COMMON }",
            "channels { C2 }",
            "A: 'x';",
            "D: 'd';",
            "mode M;",
            "E: 'e';",
            "",
        ].join("\n");
        const rootUri = openGrammar("RootLex.g4", rootText);
        const commonUri = uriFor("lib/common.g4");
        writeFiles(new Map([[rootUri, rootText], [commonUri, commonText]]));

        const result = await service.getRefactoringEdits(rootUri, { kind: "inlineImports" });
        expect(result.reason).toBeUndefined();
        const edited = applyTextEdits(rootText, result.edit?.changes[rootUri] ?? []);
        expect(edited).not.toContain("import");
        expect(edited).toContain("tokens { ROOT, COMMON }");
        expect(edited).toContain("channels { C1, C2 }");
        expect(edited).toContain("A: 'a';");
        expect(edited).not.toContain("A: 'x';");
        expect(edited).toContain("D: 'd';");
        expect(edited).toContain("mode M;");
        expect(edited).toContain("E: 'e';");
    });

    it("Refuses unresolved, cyclic and incompatible imports", async () => {
        const unresolvedUri = openGrammar("Missing.g4", "parser grammar Missing;\nimport Nope;\nstart: ID;\n");
        expect((await service.getRefactoringEdits(unresolvedUri, { kind: "inlineImports" })).reason)
            .toContain("Cannot resolve imported grammar 'Nope'");

        const cycleAText = "parser grammar CycleA;\nimport CycleB;\na: ID;\n";
        const cycleBText = "parser grammar CycleB;\nimport CycleA;\nb: ID;\n";
        const cycleAUri = openGrammar("CycleA.g4", cycleAText);
        const cycleBUri = uriFor("CycleB.g4");
        writeFiles(new Map([[cycleAUri, cycleAText], [cycleBUri, cycleBText]]));
        const cycleResult = await service.getRefactoringEdits(cycleAUri, { kind: "inlineImports" });
        expect(cycleResult.reason).toBeUndefined();
        const cycleEdited = applyTextEdits(cycleAText, cycleResult.edit?.changes[cycleAUri] ?? []);
        expect(cycleEdited).toContain("b: ID;");
        expect(cycleEdited).not.toContain("import CycleB;");

        const parserUri = openGrammar("Importer.g4", "parser grammar Importer;\nimport Lex;\nstart: ID;\n");
        const lexerUri = uriFor("Lex.g4");
        writeFiles(new Map([[parserUri, "parser grammar Importer;\nimport Lex;\nstart: ID;\n"],
            [lexerUri, "lexer grammar Lex;\nID: [a-z]+;\n"]]));
        expect((await service.getRefactoringEdits(parserUri, { kind: "inlineImports" })).reason)
            .toContain("cannot import the lexer grammar");

        const optionsRootText = "parser grammar OptionsRoot;\nimport OptionsCommon;\nstart: ID;\n";
        const optionsCommonText = "parser grammar OptionsCommon;\noptions { superClass = Foo; }\ncommon: ID;\n";
        const optionsRootUri = openGrammar("OptionsRoot.g4", optionsRootText);
        const optionsCommonUri = uriFor("OptionsCommon.g4");
        writeFiles(new Map([[optionsRootUri, optionsRootText], [optionsCommonUri, optionsCommonText]]));
        expect((await service.getRefactoringEdits(optionsRootUri, { kind: "inlineImports" })).reason)
            .toContain("defines option 'superClass'");
    });

    it("Extracts rules into a new imported grammar and validates dependencies", async () => {
        const text = [
            "grammar Extract;",
            "start: term (('+' | '-') term)*;",
            "term: INT | ID;",
            "ID: [a-z]+;",
            "INT: [0-9]+;",
            "",
        ].join("\n");
        const uri = openGrammar("Extract.g4", text);
        const result = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["term"],
            grammarName: "ExtractCommon",
        });
        expect(result.reason).toBeUndefined();
        const targetUri = uriFor("ExtractCommon.g4");
        const targetText = result.edit?.creates?.[targetUri] ?? "";
        expect(targetText).toBe("parser grammar ExtractCommon;\n\nterm: INT | ID;\n");
        const sourceText = applyTextEdits(text, result.edit?.changes[uri] ?? []);
        expect(sourceText).toContain("import ExtractCommon;");
        expect(sourceText).not.toContain("term: INT | ID;");
        expect(sourceText).toContain("start: term (('+' | '-') term)*;");

        const extractionFiles = new Map([[uri, sourceText], [targetUri, targetText]]);
        writeFiles(extractionFiles);
        service.dispose();
        service = new LocalAntlrLanguageService(new GrammarBackend());
        await service.initialize({ initializationOptions: { baseDir: outputDirectory } });
        service.didOpen({ uri, languageId: "antlr", version: 1, text: sourceText });
        service.didOpen({ uri: targetUri, languageId: "antlr", version: 1, text: targetText });
        const extractedSnapshot = await service.getAnalysisSnapshot(uri);
        expect(extractedSnapshot.diagnostics).toEqual([]);

        const literalText = "grammar LiteralExtract;\nstart: item;\nitem: '+' INT;\nINT: [0-9]+;\n";
        const literalUri = openGrammar("LiteralExtract.g4", literalText);
        const literalResult = await service.getRefactoringEdits(literalUri, {
            kind: "extractRulesToGrammar",
            rules: ["item"],
            grammarName: "LiteralCommon",
        });
        expect(literalResult.reason).toBeUndefined();
        const literalTarget = literalResult.edit?.creates?.[uriFor("LiteralCommon.g4")] ?? "";
        expect(literalTarget).toContain("grammar LiteralCommon;");
        expect(literalTarget).toContain("item: '+' INT;");
        const literalSource = applyTextEdits(literalText, literalResult.edit?.changes[literalUri] ?? []);
        writeFiles(new Map([[literalUri, literalSource], [uriFor("LiteralCommon.g4"), literalTarget]]));
        service.didOpen({ uri: literalUri, languageId: "antlr", version: 1, text: literalSource });
        const literalSnapshot = await service.getAnalysisSnapshot(literalUri);
        expect(literalSnapshot.diagnostics).toEqual([]);

        const dependency = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["start"],
            grammarName: "Dependent",
        });
        expect(dependency.reason).toContain("references rule 'term'");

        const lexerResult = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["ID", "INT"],
            grammarName: "ExtractedTokens",
        });
        expect(lexerResult.reason).toBeUndefined();
        expect(lexerResult.edit?.creates?.[uriFor("ExtractedTokens.g4")])
            .toContain("lexer grammar ExtractedTokens;");
        expect(lexerResult.edit?.creates?.[uriFor("ExtractedTokens.g4")]).toContain("ID: [a-z]+;");

        const clash = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["ID", "INT"],
            grammarName: "ExtractLexer",
        });
        expect(clash.reason).toContain("name clashes");

        service.didOpen({ uri, languageId: "antlr", version: 2, text });
        const sameName = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["term"],
            grammarName: "Extract",
        });
        expect(sameName.reason).toContain("different name");

        const wrongType = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["term"],
            grammarName: "WrongType",
            grammarType: "lexer",
        });
        expect(wrongType.reason).toContain("require a parser grammar");

        const mixedUri = openGrammar("MixedExtract.g4", "grammar MixedExtract;\nstart: ID;\nID: [a-z]+;\n");
        const mixed = await service.getRefactoringEdits(mixedUri, {
            kind: "extractRulesToGrammar",
            rules: ["start", "ID"],
            grammarName: "MixedCommon",
        });
        expect(mixed.reason).toBeUndefined();
        expect(mixed.edit?.creates?.[uriFor("MixedCommon.g4")]).toContain("grammar MixedCommon;");
        expect(mixed.edit?.creates?.[uriFor("MixedCommon.g4")]).toContain("start: ID;");
        expect(mixed.edit?.creates?.[uriFor("MixedCommon.g4")]).toContain("ID: [a-z]+;");

        const fragmentUri = openGrammar("Fragments.g4",
            "grammar Fragments;\nstart: ID;\nID: LETTER+;\nfragment LETTER: [a-z];\n");
        const partialLexer = await service.getRefactoringEdits(fragmentUri, {
            kind: "extractRulesToGrammar",
            rules: ["ID"],
            grammarName: "PartialTokens",
        });
        expect(partialLexer.reason).toContain("references rule 'LETTER'");
        const fullLexer = await service.getRefactoringEdits(fragmentUri, {
            kind: "extractRulesToGrammar",
            rules: ["ID", "LETTER"],
            grammarName: "FullTokens",
        });
        expect(fullLexer.reason).toBeUndefined();
        expect(fullLexer.edit?.creates?.[uriFor("FullTokens.g4")]).toContain("fragment LETTER: [a-z];");

        const modeRuleUri = openGrammar("ModeRules.g4",
            "lexer grammar ModeRules;\nA: 'a';\nmode M;\nB: 'b';\n");
        const modeRule = await service.getRefactoringEdits(modeRuleUri, {
            kind: "extractRulesToGrammar",
            rules: ["B"],
            grammarName: "ModeCommon",
        });
        expect(modeRule.reason).toContain("lexer mode");

        service.didOpen({ uri, languageId: "antlr", version: 3, text });
        fs.writeFileSync(fileURLToPath(uriFor("Existing.g4")), "parser grammar Existing;\n", "utf8");
        const existing = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["term"],
            grammarName: "Existing",
        });
        expect(existing.reason).toContain("already exists");
    });

    it("Merges new imports into an existing import statement", async () => {
        const text = "grammar MergeImport;\nimport First;\nstart: a b;\na: A;\nb: B;\n";
        const uri = openGrammar("MergeImport.g4", text);
        const firstUri = uriFor("First.g4");
        writeFiles(new Map([[uri, text], [firstUri, "parser grammar First;\na: A;\n"]]));
        const result = await service.getRefactoringEdits(uri, {
            kind: "extractRulesToGrammar",
            rules: ["b"],
            grammarName: "Second",
        });
        expect(result.reason).toBeUndefined();
        const edited = applyTextEdits(text, result.edit?.changes[uri] ?? []);
        expect(edited).toContain("import First, Second;");
    });
});
