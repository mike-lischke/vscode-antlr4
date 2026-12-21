/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { GrammarBackend } from "../../src/backend/GrammarBackend.js";
import { GrammarType } from "../../src/language-service/api/index.js";
import { LegacyAntlrConverter } from "../../src/language-service/conversion/LegacyAntlrConverter.js";
import { LocalAntlrLanguageService } from "../../src/language-service/LocalAntlrLanguageService.js";

describe("Legacy ANTLR v2/v3 conversion", () => {
    const fixtureDirectory = path.resolve("tests/backend/test-data/legacy");
    let service: LocalAntlrLanguageService;

    const fixture = (name: string): string => {
        return fs.readFileSync(path.join(fixtureDirectory, name), "utf8");
    };

    beforeAll(() => {
        LocalAntlrLanguageService.initialize();
    });

    beforeEach(async () => {
        service = new LocalAntlrLanguageService(new GrammarBackend());
        await service.initialize({ initializationOptions: { baseDir: process.cwd() } });
    });

    afterEach(() => {
        service.dispose();
    });

    it("Converts an ANTLR v3 grammar with AST rewrites, scopes and actions", () => {
        const result = LegacyAntlrConverter.convert(fixture("OldExpr.g"));

        expect(result.reason).toBeUndefined();
        expect(result.grammarType).toBe(GrammarType.Combined);
        expect(result.text).toBe(fixture("OldExpr.expected.g4"));
        expect(result.report).toEqual(expect.arrayContaining([
            expect.objectContaining({
                severity: "warning",
                line: 6,
                title: "ANTLR v2/v3 AST output not supported in antlr-ng",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 12,
                title: "ANTLR v2/v3 scope 'Symbols' removed",
            }),
            expect.objectContaining({
                severity: "info",
                line: 19,
                title: "Token alias converted to lexer rule",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 49,
                title: "AST rewrite operator (->) stripped",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 55,
                title: "Semantic predicate preserved for manual migration",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 56,
                title: "Syntactic predicate removed",
            }),
            expect.objectContaining({
                severity: "info",
                line: 60,
                title: "Character range converted",
            }),
            expect.objectContaining({
                severity: "info",
                line: 63,
                title: "Lexer action converted to lexer command",
            }),
        ]));

        const lines = result.report.map((entry) => {
            return entry.line;
        });
        expect(lines).toEqual([...lines].sort((left, right) => {
            return left - right;
        }));
    });

    it("Converts ANTLR v2 parser and lexer classes into a combined grammar", () => {
        const result = LegacyAntlrConverter.convert(fixture("OldParser.g"));

        expect(result.reason).toBeUndefined();
        expect(result.grammarType).toBe(GrammarType.Combined);
        expect(result.text).toBe(fixture("OldParser.expected.g4"));
        expect(result.report).toEqual(expect.arrayContaining([
            expect.objectContaining({
                severity: "warning",
                line: 1,
                title: "v2 header action preserved",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 12,
                title: "ANTLR v2 AST construction not supported in antlr-ng",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 16,
                title: "Token literal for 'IF' ignored",
            }),
            expect.objectContaining({
                severity: "info",
                line: 28,
                title: "Case-insensitive literals enabled",
            }),
            expect.objectContaining({
                severity: "info",
                line: 32,
                title: "Case-insensitive literal converted",
            }),
            expect.objectContaining({
                severity: "info",
                line: 36,
                title: "Lexer action converted to lexer command",
            }),
        ]));
    });

    it("Renames lowercase lexer rules and reports unsafe case-insensitive literals", () => {
        const result = LegacyAntlrConverter.convert(fixture("OldMixed.g"));

        expect(result.reason).toBeUndefined();
        expect(result.grammarType).toBe(GrammarType.Lexer);
        expect(result.text).toBe(fixture("OldMixed.expected.g4"));
        expect(result.report).toEqual(expect.arrayContaining([
            expect.objectContaining({
                severity: "info",
                line: 8,
                title: "Rule renamed",
                detail: expect.stringContaining("'letter' to 'Letter'") as string,
            }),
            expect.objectContaining({
                severity: "info",
                line: 9,
                title: "Case-insensitive literal converted",
            }),
            expect.objectContaining({
                severity: "warning",
                line: 10,
                title: "Case-insensitive literal could not be converted safely",
                detail: expect.stringContaining("\\u0042") as string,
            }),
        ]));
    });

    it("Passes through a grammar without legacy constructs", () => {
        const result = LegacyAntlrConverter.convert("grammar Current;\nstart : ID ;\nID : [a-z]+ ;\n");

        expect(result.text).toBeDefined();
        expect(result.report).toEqual([]);
    });

    it("Refuses input without grammar constructs", () => {
        const result = LegacyAntlrConverter.convert("// only a comment\n");

        expect(result.text).toBeUndefined();
        expect(result.report).toEqual([]);
        expect(result.reason).toBe("No ANTLR v2/v3 grammar constructs were found.");
    });

    it("Produces an antlr-ng grammar that analyzes without diagnostics", async () => {
        const source = fixture("Validate.g");
        const result = LegacyAntlrConverter.convert(source);
        expect(result.text).toBeDefined();

        const uri = pathToFileURL(path.join(fixtureDirectory, "Validate.g4")).toString();
        service.didOpen({ uri, languageId: "antlr", version: 1, text: result.text ?? "" });
        const diagnostics = await service.getDiagnostics(uri);

        expect(diagnostics).toEqual([]);
    });

    it("Reports parser literals when case-insensitive matching is enabled", () => {
        const source = "grammar Case;\noptions { caseSensitive = false; }\nstart : 'if' ;\nIF : 'if' ;\n";
        const result = LegacyAntlrConverter.convert(source);

        expect(result.text).toContain("IF\n    : [iI] [fF]\n    ;");
        expect(result.report).toEqual(expect.arrayContaining([
            expect.objectContaining({
                severity: "warning",
                line: 3,
                title: "Parser literal not converted for case-insensitive matching",
            }),
            expect.objectContaining({
                severity: "info",
                line: 4,
                title: "Case-insensitive literal converted",
            }),
        ]));
    });

    it("Aligns ANTLR v2 class, label, element option and tree spec constructs", () => {
        const source = [
            "header \"pre\" {",
            "package p;",
            "}",
            "",
            "{",
            "import java.util.*;",
            "}",
            "",
            "class TestParser extends Parser(\"Base\");",
            "options {",
            "    tokenVocab = TestLexer;",
            "    buildAST = true;",
            "}",
            "tokens {",
            "    \"literal\";",
            "    T = \"t\";",
            "    T2 <foo=bar>;",
            "}",
            "r",
            "    options { k = 2; }",
            "    { int x = 0; }",
            "    : a=ID b=c:ID <opt=1> ^(ID INT)?",
            "    ;",
            "",
            "class TestLexer extends Lexer;",
            "options { caseSensitive = false; }",
            "KEYWORD",
            "    { int k = 0; }",
            "    : \"keyword\"",
            "    ;",
        ].join("\n");

        const result = LegacyAntlrConverter.convert(source);
        const text = result.text ?? "";

        expect(result.reason).toBeUndefined();
        expect(text.match(/@parser::header/g)?.length).toBe(1);
        expect(text).toContain("package p;");
        expect(text).toContain("import java.util.*;");
        expect(text).toContain("tokens {\n    T2\n}");
        expect(text).toContain("T : [tT] ;");
        expect(text).toContain("@init { int x = 0; }");
        expect(text).toContain(": a=ID b=ID (ID INT)?");
        expect(text).toContain("KEYWORD\n    : { int k = 0; } [kK] [eE] [yY] [wW] [oO] [rR] [dD]");
        expect(result.report).toEqual(expect.arrayContaining([
            expect.objectContaining({ line: 1, title: "Removed v2 header label \"pre\"" }),
            expect.objectContaining({ line: 9, title: "Removed grammar option 'superClass'" }),
            expect.objectContaining({ line: 15, title: "Ignored literal token declaration" }),
            expect.objectContaining({ line: 17, title: "Removed token options '<foo=bar>' for 'T2'" }),
            expect.objectContaining({ line: 22, title: "Removed secondary element label" }),
            expect.objectContaining({ line: 22, title: "Element options removed" }),
            expect.objectContaining({ line: 22, title: "Tree spec removed" }),
            expect.objectContaining({ line: 28, title: "Lexer rule action '@init' moved into alternatives" }),
        ]));
        expect(result.report.some((entry) => {
            return entry.title === "Syntax not fully understood";
        })).toBe(false);
    });

    it("Supports v2 lexclass declarations and v3 block and scope syntax", () => {
        const v2 = LegacyAntlrConverter.convert("lexclass OnlyLex;\nID : 'a' ;\n");
        expect(v2.grammarType).toBe(GrammarType.Lexer);
        expect(v2.text).toBe("lexer grammar OnlyLex;\n\nID\n    : 'a'\n    ;\n");

        const v3 = LegacyAntlrConverter.convert([
            "grammar V3;",
            "start scope A, B;",
            "    : ( : 'a' | 'b' )? ^(ID INT)?",
            "    ;",
            "ID : 'a'..'z'+ ;",
        ].join("\n"));
        expect(v3.text).toContain("rule scope A, B removed");
        expect(v3.text).toContain("    : ('a' | 'b')? (ID INT)?");
        expect(v3.report).toEqual(expect.arrayContaining([
            expect.objectContaining({ title: "ANTLR v2/v3 scope 'A, B' removed" }),
            expect.objectContaining({ title: "Tree spec removed" }),
        ]));
        expect(v3.report.some((entry) => {
            return entry.title === "Syntax not fully understood";
        })).toBe(false);
    });

    it("Normalizes legacy escapes, nested negations and multi-alt lexer actions", () => {
        const escapes = LegacyAntlrConverter.convert([
            "lexer grammar Escapes;",
            "Q : '\\\"' ;",
            "O : '\\3' ;",
            "R : '\\3'..'\\7' ;",
            "CHARNOQUOTE : ~(~CHAR | QUOTE) ;",
            "fragment CHAR : 'a'..'z' ;",
            "QUOTE : '\\'' ;",
        ].join("\n"));
        expect(escapes.text).toContain("Q\n    : '\"'\n    ;");
        expect(escapes.text).toContain("O\n    : '\\u0003'\n    ;");
        expect(escapes.text).toContain("R\n    : [\\u0003-\\u0007]\n    ;");
        expect(escapes.text).toContain("CHARNOQUOTE\n    : ~QUOTE\n    ;");
        expect(escapes.report).toEqual(expect.arrayContaining([
            expect.objectContaining({ title: "Nested negated set approximated" }),
        ]));

        const multi = LegacyAntlrConverter.convert(
            "lexer grammar Multi;\nA : 'a' { skip(); } | 'b' { $setType(Token.SKIP); } ;\n",
        );
        expect(multi.text).toContain("A\n    : 'a' { skip(); }\n    | 'b' { $setType(Token.SKIP); }\n    ;");
        expect(multi.text).not.toContain("->");
        expect(multi.report.filter((entry) => {
            return entry.title === "Lexer action could not be converted to a lexer command";
        })).toHaveLength(2);
    });

    it("Renames rules whose names are reserved in antlr-ng", () => {
        const result = LegacyAntlrConverter.convert([
            "grammar Reserved;",
            "grammar : ID MORE ;",
            "MORE : 'more' ;",
            "ID : 'id' ;",
        ].join("\n"));
        expect(result.text).toContain("grammar Reserved;");
        expect(result.text).toContain("grammar_\n    : ID MORE_\n    ;");
        expect(result.text).toContain("MORE_\n    : 'more'\n    ;");
        expect(result.report).toEqual(expect.arrayContaining([
            expect.objectContaining({ title: "Rule renamed" }),
        ]));
    });

    it("Preserves comments verbatim, including indentation and line endings", () => {
        const source = [
            "grammar Comments;",
            "",
            "/**",
            " *  block comment",
            " *  second line",
            " */",
            "",
            "// rule comment",
            "rule // header comment",
            "    // alt comment",
            "    : a // trailing a",
            "      /* between */",
            "      B",
            "    | // pipe comment",
            "      C",
            "    ; // after rule",
            "",
            "a : A ;",
            "B : 'b' ;",
            "C : 'c' ;",
            "A : 'a' ;",
        ].join("\r\n");
        const result = LegacyAntlrConverter.convert(source);
        const text = result.text ?? "";

        expect(text).toContain("/**\r\n *  block comment\r\n *  second line\r\n */\r\n\r\n// rule comment\r\n");
        expect(text).toContain([
            "rule // header comment",
            "    // alt comment",
            "    : a // trailing a",
            "      /* between */",
            "      B",
            "    // pipe comment",
            "    | C",
            "    ; // after rule",
        ].join("\r\n"));
        expect(text).not.toMatch(/(^|[^\r])\n/);
    });

    it("Preserves comments inside options and token blocks", () => {
        const source = [
            "grammar Blocks;",
            "options {",
            "  // keep vocab",
            "  tokenVocab = Lex; // trailing option",
            "  k = 2; /* removed option comment */",
            "}",
            "tokens {",
            "  // token comment",
            "  A, // trailing A",
            "  B",
            "}",
            "r : A ;",
        ].join("\n");
        const text = LegacyAntlrConverter.convert(source).text ?? "";

        expect(text).toContain([
            "options {",
            "  // keep vocab",
            "    tokenVocab = Lex; // trailing option",
            "    /* removed option comment */",
            "}",
        ].join("\n"));
        expect(text).toContain("tokens {\n  // token comment\n    A, // trailing A\n    B\n}");
    });

    it("Preserves action whitespace and line breaks with CRLF", () => {
        const source = [
            "grammar ActionSpacing;",
            "@parser::header",
            "{",
            "    package p;",
            "}",
            "",
            "@members   {",
            "    int x = 1;",
            "",
            "    int y = 2;",
            "}",
            "",
            "@lexer::members{",
            "    int lexerCounter = 0;",
            "}",
            "",
            "r",
            "    @init",
            "    {",
            "        int local = 0;",
            "    }",
            "    @after",
            "    {",
            "        cleanup();",
            "    }",
            "    : A",
            "          { doIt(); }",
            "          B",
            "    ;",
            "A : 'a' ;",
            "B : 'b' ;",
        ].join("\r\n");
        const result = LegacyAntlrConverter.convert(source);
        const text = result.text ?? "";

        expect(text).toContain([
            "@parser::header\r\n{",
            "    package p;",
            "}\r\n\r\n@parser::members   {",
            "    int x = 1;",
            "",
            "    int y = 2;",
            "}\r\n\r\n@lexer::members{",
            "    int lexerCounter = 0;",
            "}",
        ].join("\r\n"));
        expect(text).toContain([
            "r\r\n    @init\r\n    {",
            "        int local = 0;",
            "    }\r\n    @after\r\n    {",
            "        cleanup();",
            "    }\r\n    : A\r\n          { doIt(); }\r\n          B",
            "    ;",
        ].join("\r\n"));
        expect(text).not.toMatch(/(^|[^\r])\n/);
    });

    it("Preserves inline action blocks and surrounding whitespace", () => {
        const source = [
            "grammar ActionAtoms;",
            "r : A  {  int x = 1;",
            "",
            "        // inner comment",
            "        x++;  }   B",
            "    | C",
            "        { doIt(); }",
            "    ;",
            "A : 'a' ;",
            "B : 'b' ;",
            "C : 'c' ;",
        ].join("\n");
        const text = LegacyAntlrConverter.convert(source).text ?? "";

        expect(text).toContain("A  {  int x = 1;\n\n        // inner comment\n        x++;  }   B");
        expect(text).toContain("| C\n        { doIt(); }\n    ;");
    });

    it("Exposes conversion through the language service with a grammar name override", async () => {
        const uri = pathToFileURL(path.join(fixtureDirectory, "OldMixed.g")).toString();
        service.didOpen({ uri, languageId: "antlr", version: 1, text: fixture("OldMixed.g") });

        const result = await service.convertLegacyGrammar(uri, { grammarName: "RenamedLexer" });

        expect(result.grammarName).toBe("RenamedLexer");
        expect(result.files).toEqual([{
            fileName: "RenamedLexer.g4",
            text: fixture("OldMixed.expected.g4").replace("grammar OldMixed;", "grammar RenamedLexer;"),
            grammarType: GrammarType.Lexer,
        }]);
        expect(result.text).toBe(result.files?.[0].text);
        expect(result.report.length).toBeGreaterThan(0);

        const missingUri = pathToFileURL(path.join(fixtureDirectory, "Missing.g")).toString();
        const missing = await service.convertLegacyGrammar(missingUri);
        expect(missing.text).toBeUndefined();
        expect(missing.reason).toBe("The grammar document is not available.");
    });

    it("Splits a converted combined grammar into lexer and parser output files", async () => {
        const uri = pathToFileURL(path.join(fixtureDirectory, "OldParser.g")).toString();
        service.didOpen({ uri, languageId: "antlr", version: 1, text: fixture("OldParser.g") });

        const result = await service.convertLegacyGrammar(uri, { split: true });

        expect(result.splitReason).toBeUndefined();
        expect(result.files?.map((file) => {
            return [file.fileName, file.grammarType];
        })).toEqual([
            ["OldParserLexer.g4", GrammarType.Lexer],
            ["OldParserParser.g4", GrammarType.Parser],
        ]);
        expect(result.files?.[0].text).toContain("lexer grammar OldParserLexer;");
        expect(result.files?.[1].text).toContain("parser grammar OldParserParser;");
        expect(result.files?.[1].text).toContain("tokenVocab = OldParserLexer;");

        const lexerUri = pathToFileURL(path.join(fixtureDirectory, "OldMixed.g")).toString();
        service.didOpen({ uri: lexerUri, languageId: "antlr", version: 1, text: fixture("OldMixed.g") });
        const lexerOnly = await service.convertLegacyGrammar(lexerUri, { split: true });
        expect(lexerOnly.files?.map((file) => {
            return file.fileName;
        })).toEqual(["OldMixed.g4"]);
        expect(lexerOnly.splitReason).toContain("Only a combined grammar");
    });
});
