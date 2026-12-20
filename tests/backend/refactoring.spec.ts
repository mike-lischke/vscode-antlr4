/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "node:path";
import { pathToFileURL } from "node:url";

import {
    ATNDeserializer, CharStream, CommonTokenStream, ParserRuleContext, TerminalNode, Vocabulary,
} from "antlr4ng";
import type { ParseTree } from "antlr4ng";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { GrammarBackend } from "../../src/backend/GrammarBackend.js";
import { InterpreterErrorListener } from "../../src/language-service/analysis/InterpreterErrorListener.js";
import { PredicateLexerInterpreter } from "../../src/language-service/analysis/PredicateLexerInterpreter.js";
import { PredicateParserInterpreter } from "../../src/language-service/analysis/PredicateParserInterpreter.js";
import type { IInterpreterData } from "../../src/language-service/analysis/GrammarModel.js";
import { CodeActionKind } from "../../src/language-service/api/index.js";
import type {
    ICodeAction, IExtractRuleCommandArguments, IPosition, IRange, IWorkspaceEdit,
} from "../../src/language-service/api/index.js";
import { LocalAntlrLanguageService } from "../../src/language-service/LocalAntlrLanguageService.js";

const offsetOf = (text: string, snippet: string, occurrence = 1): number => {
    let index = -1;
    let from = 0;
    for (let i = 0; i < occurrence; i++) {
        index = text.indexOf(snippet, from);
        expect(index).toBeGreaterThanOrEqual(0);
        from = index + 1;
    }

    return index;
};

const positionAtOffset = (text: string, offset: number): IPosition => {
    const lines = text.substring(0, offset).split("\n");

    return { line: lines.length - 1, character: lines[lines.length - 1].length };
};

const positionOf = (text: string, snippet: string, occurrence = 1, innerOffset = 0): IPosition => {
    return positionAtOffset(text, offsetOf(text, snippet, occurrence) + innerOffset);
};

const rangeOf = (text: string, snippet: string, occurrence = 1): IRange => {
    const start = offsetOf(text, snippet, occurrence);

    return {
        start: positionAtOffset(text, start),
        end: positionAtOffset(text, start + snippet.length),
    };
};

const offsetAt = (text: string, position: IPosition): number => {
    const lines = text.split("\n");
    let offset = 0;
    for (let i = 0; i < position.line; i++) {
        offset += lines[i].length + 1;
    }

    return offset + position.character;
};

const applyWorkspaceEdit = (text: string, uri: string, edit: IWorkspaceEdit | undefined): string => {
    if (!edit) {
        return text;
    }

    const edits = (edit.changes[uri] ?? []).map((textEdit) => {
        return {
            start: offsetAt(text, textEdit.range.start),
            end: offsetAt(text, textEdit.range.end),
            newText: textEdit.newText,
        };
    }).sort((left, right) => {
        return right.start - left.start;
    });

    let result = text;
    for (const change of edits) {
        result = result.substring(0, change.start) + change.newText + result.substring(change.end);
    }

    return result;
};

const commandArguments = (action: ICodeAction | undefined): IExtractRuleCommandArguments => {
    expect(action?.command).toBeDefined();

    return action?.command?.arguments?.[0] as IExtractRuleCommandArguments;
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

const parseGrammarInput = async (service: LocalAntlrLanguageService, uri: string, input: string,
    startRule: string): Promise<{ tree: ParserRuleContext; errors: string[]; tokens: string[]; }> => {
    const snapshot = await service.getAnalysisSnapshot(uri);
    expect(snapshot.diagnostics).toEqual([]);
    expect(snapshot.state).toBe("valid");
    expect(snapshot.lexer).toBeDefined();
    expect(snapshot.parser).toBeDefined();
    const lexerSnapshot = snapshot.lexer;
    const parserSnapshot = snapshot.parser;
    expect(lexerSnapshot).toBeDefined();
    expect(parserSnapshot).toBeDefined();
    if (!lexerSnapshot || !parserSnapshot) {
        throw new Error("Expected interpreter data.");
    }

    const errors: string[] = [];
    const stream = CharStream.fromString(input);
    const lexer = new PredicateLexerInterpreter("<test>", toInterpreterData(lexerSnapshot), stream,
        lexerSnapshot.predicates, undefined);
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
    if (parserSnapshot.predicates.some((predicate) => {
        return predicate.includes("precpred");
    })) {
        const originalSempred = parser.sempred.bind(parser);
        parser.sempred = (localctx, ruleIndex, predIndex) => {
            const predicate = parserSnapshot.predicates[predIndex] ?? "";
            const match = /precpred\(_ctx,\s*(\d+)\)/.exec(predicate);
            if (match) {
                return parser.precpred(localctx, Number(match[1]));
            }

            return originalSempred(localctx, ruleIndex, predIndex);
        };
    }
    const ruleIndex = parser.getRuleIndex(startRule);
    const tree = parser.parse(ruleIndex);
    const tokens = tokenStream.getTokens().map((token) => {
        return token.text;
    }).filter((text) => {
        return text !== undefined && text !== "<EOF>";
    }) as string[];

    return { tree, errors, tokens };
};

const canonicalExpression = (node: ParseTree): string => {
    if (node instanceof TerminalNode) {
        const text = node.getText();
        if (/^[0-9]+$/.test(text)) {
            return text;
        }

        throw new Error(`Unexpected terminal '${text}'.`);
    }

    if (!(node instanceof ParserRuleContext)) {
        throw new Error("Unexpected parse tree node.");
    }

    const operands: string[] = [];
    const operators: string[] = [];
    for (const child of node.children) {
        if (child instanceof TerminalNode) {
            const text = child.getText();
            if (text === "+" || text === "-" || text === "*" || text === "/" || text === "^") {
                operators.push(text);
            } else if (/^[0-9]+$/.test(text)) {
                operands.push(text);
            }

            continue;
        }

        if (child instanceof ParserRuleContext) {
            operands.push(canonicalExpression(child));
        }
    }

    if (operands.length === 1 && operators.length === 0) {
        return operands[0];
    }

    if (operands.length === operators.length + 1) {
        let result = operands[0];
        for (let index = 0; index < operators.length; index++) {
            result = `(${result} ${operators[index]} ${operands[index + 1]})`;
        }

        return result;
    }

    throw new Error("Unexpected expression parse tree.");
};

describe("Grammar refactorings", () => {
    let service: LocalAntlrLanguageService;

    const openGrammar = (fileName: string, text: string): string => {
        const uri = pathToFileURL(path.resolve("tests/backend/test-data", fileName)).toString();
        service.didOpen({ uri, languageId: "antlr", version: 1, text });

        return uri;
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

    it("Extracts a selection into a new rule and replaces identical occurrences", async () => {
        const text = "grammar Test;\nstart: a b c | a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const uri = openGrammar("refactoring.spec.g4", text);
        const range = rangeOf(text, "a b", 1);

        const actions = await service.getCodeActions(uri, range);
        expect(actions).toHaveLength(1);
        expect(actions[0]).toMatchObject({ title: "Extract rule", kind: CodeActionKind.RefactorExtract });
        expect(commandArguments(actions[0])).toEqual({
            uri,
            range,
            suggestedName: "extracted",
            lexerRule: false,
            hasIdenticalOccurrences: true,
        });

        const single = await service.getRefactoringEdits(uri, { kind: "extractRule", range, name: "ab" });
        expect(applyWorkspaceEdit(text, uri, single.edit)).toBe(
            "grammar Test;\nstart: ab c | a b d;\n\nab: a b;\na: A;\nb: B;\nc: C;\nd: D;\n",
        );

        const all = await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range,
            name: "ab",
            replaceIdentical: true,
        });
        expect(applyWorkspaceEdit(text, uri, all.edit)).toBe(
            "grammar Test;\nstart: ab c | ab d;\n\nab: a b;\na: A;\nb: B;\nc: C;\nd: D;\n",
        );
    });

    it("Replaces identical occurrences within the same alternative", async () => {
        const text = "grammar Test;\nstart: a b c a b;\na: A;\nb: B;\nc: C;\n";
        const uri = openGrammar("refactoring-identical.spec.g4", text);
        const range = rangeOf(text, "a b", 1);

        const result = await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range,
            name: "ab",
            replaceIdentical: true,
        });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "grammar Test;\nstart: ab c ab;\n\nab: a b;\na: A;\nb: B;\nc: C;\n",
        );
    });

    it("Extracts a subrule block into a new rule", async () => {
        const text = "grammar Test;\nstart: p (a | b) q;\np: P;\nq: Q;\na: A;\nb: B;\n";
        const uri = openGrammar("refactoring-scope.spec.g4", text);
        const range = rangeOf(text, "(a | b)");

        const result = await service.getRefactoringEdits(uri, { kind: "extractRule", range, name: "ab" });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "grammar Test;\nstart: p ab q;\n\nab: (a | b);\np: P;\nq: Q;\na: A;\nb: B;\n",
        );
    });

    it("Extracts lexer elements into a fragment rule", async () => {
        const text = "lexer grammar Lex;\nA: 'a' 'b' 'c';\n";
        const uri = openGrammar("refactoring-lexer.spec.g4", text);
        const range = rangeOf(text, "'a' 'b'");

        const actions = await service.getCodeActions(uri, range);
        expect(actions).toHaveLength(1);
        expect(commandArguments(actions[0])).toMatchObject({
            suggestedName: "EXTRACTED",
            lexerRule: true,
        });

        const result = await service.getRefactoringEdits(uri, { kind: "extractRule", range, name: "AB" });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "lexer grammar Lex;\nA: AB 'c';\n\nfragment AB: 'a' 'b';\n",
        );
    });

    it("Refuses unsafe or misaligned extract selections and invalid names", async () => {
        const misalignedText = "grammar Test;\nstart: a b c;\na: A;\n";
        const misalignedUri = openGrammar("refactoring-misaligned.spec.g4", misalignedText);
        const misalignedRange = rangeOf(misalignedText, "start: a");
        const misalignedActions = await service.getCodeActions(misalignedUri, misalignedRange);
        expect(misalignedActions[0].disabled?.reason).toContain("complete elements");
        expect((await service.getRefactoringEdits(misalignedUri, {
            kind: "extractRule",
            range: misalignedRange,
            name: "ab",
        })).reason).toContain("complete elements");

        const labeledText = "grammar Test;\nstart: x=a b | c;\na: A;\nb: B;\nc: C;\n";
        const labeledUri = openGrammar("refactoring-labeled.spec.g4", labeledText);
        const labeledRange = rangeOf(labeledText, "x=a b");
        expect((await service.getRefactoringEdits(labeledUri, {
            kind: "extractRule",
            range: labeledRange,
            name: "ab",
        })).reason).toContain("labels");

        const actionText = "grammar Test;\nstart: a b { foo(); } c;\na: A;\nb: B;\nc: C;\n";
        const actionUri = openGrammar("refactoring-action.spec.g4", actionText);
        const actionRange = rangeOf(actionText, "{ foo(); }");
        expect((await service.getRefactoringEdits(actionUri, {
            kind: "extractRule",
            range: actionRange,
            name: "extracted",
        })).reason).toContain("actions");

        const optionsText = "grammar Test;\nstart: A<x=1>;\nA: 'a';\n";
        const optionsUri = openGrammar("refactoring-options.spec.g4", optionsText);
        const optionsRange = rangeOf(optionsText, "A<x=1>");
        expect((await service.getRefactoringEdits(optionsUri, {
            kind: "extractRule",
            range: optionsRange,
            name: "extracted",
        })).reason).toContain("element options");

        const nameText = "grammar Test;\nstart: a b;\na: A;\nb: B;\n";
        const nameUri = openGrammar("refactoring-name.spec.g4", nameText);
        const nameRange = rangeOf(nameText, "a b");
        expect((await service.getRefactoringEdits(nameUri, {
            kind: "extractRule",
            range: nameRange,
            name: "Extracted",
        })).reason).toContain("lowercase");
        expect((await service.getRefactoringEdits(nameUri, {
            kind: "extractRule",
            range: nameRange,
            name: "a",
        })).reason).toContain("already exists");
    });

    it("Inlines a rule into all or a single reference", async () => {
        const text = "grammar Test;\nstart: r c;\nother: r d;\nr: a b;\nc: C;\nd: D;\na: A;\nb: B;\n";
        const uri = openGrammar("refactoring-inline.spec.g4", text);
        const position = positionOf(text, "r c", 1);

        const actions = await service.getCodeActions(uri, { start: position, end: position });
        expect(actions.map((action) => {
            return action.title;
        })).toEqual(["Inline rule 'r'", "Inline rule 'r' (this occurrence)"]);
        expect(actions.every((action) => {
            return action.kind === CodeActionKind.RefactorInline.toString();
        })).toBe(true);

        const all = await service.getRefactoringEdits(uri, {
            kind: "inlineRule",
            position,
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(text, uri, all.edit)).toBe(
            "grammar Test;\nstart: (a b) c;\nother: (a b) d;\nc: C;\nd: D;\na: A;\nb: B;\n",
        );

        const single = await service.getRefactoringEdits(uri, {
            kind: "inlineRule",
            position,
            allOccurrences: false,
        });
        expect(applyWorkspaceEdit(text, uri, single.edit)).toBe(
            "grammar Test;\nstart: (a b) c;\nother: r d;\nr: a b;\nc: C;\nd: D;\na: A;\nb: B;\n",
        );

        const definitionPosition = positionOf(text, "r: a b;");
        expect(await service.getCodeActions(uri, {
            start: definitionPosition,
            end: definitionPosition,
        })).toEqual([]);
        expect((await service.getRefactoringEdits(uri, {
            kind: "inlineRule",
            position: definitionPosition,
        })).reason).toContain("No rule reference");
    });

    it("Inlines lexer rules and single-element bodies without parentheses", async () => {
        const lexerText = "lexer grammar Lex;\nA: B 'x';\nfragment B: 'b';\n";
        const lexerUri = openGrammar("refactoring-inline-lexer.spec.g4", lexerText);
        const lexerPosition = positionOf(lexerText, "B 'x'");
        const lexerResult = await service.getRefactoringEdits(lexerUri, {
            kind: "inlineRule",
            position: lexerPosition,
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(lexerText, lexerUri, lexerResult.edit)).toBe(
            "lexer grammar Lex;\nA: 'b' 'x';\n",
        );

        const setText = "lexer grammar Lex;\nA: B | ~B;\nfragment B: 'b';\n";
        const setUri = openGrammar("refactoring-inline-set-single.spec.g4", setText);
        const setResult = await service.getRefactoringEdits(setUri, {
            kind: "inlineRule",
            position: positionOf(setText, "B |"),
            allOccurrences: false,
        });
        expect(applyWorkspaceEdit(setText, setUri, setResult.edit)).toBe(
            "lexer grammar Lex;\nA: 'b' | ~B;\nfragment B: 'b';\n",
        );

        const singleText = "grammar Test;\nstart: r* c;\nr: a;\na: A;\nc: C;\n";
        const singleUri = openGrammar("refactoring-inline-single.spec.g4", singleText);
        const singleResult = await service.getRefactoringEdits(singleUri, {
            kind: "inlineRule",
            position: positionOf(singleText, "r*"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(singleText, singleUri, singleResult.edit)).toBe(
            "grammar Test;\nstart: a* c;\na: A;\nc: C;\n",
        );

        const suffixText = "grammar Test;\nstart: r* c;\nr: a?;\na: A;\nc: C;\n";
        const suffixUri = openGrammar("refactoring-inline-suffix.spec.g4", suffixText);
        const suffixResult = await service.getRefactoringEdits(suffixUri, {
            kind: "inlineRule",
            position: positionOf(suffixText, "r*"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(suffixText, suffixUri, suffixResult.edit)).toBe(
            "grammar Test;\nstart: (a?)* c;\na: A;\nc: C;\n",
        );

        const labeledText = "grammar Test;\nstart: x=r;\nr: (a | b)*;\na: A;\nb: B;\n";
        const labeledUri = openGrammar("refactoring-inline-labeled.spec.g4", labeledText);
        const labeledResult = await service.getRefactoringEdits(labeledUri, {
            kind: "inlineRule",
            position: positionOf(labeledText, "x=r", 1, 2),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(labeledText, labeledUri, labeledResult.edit)).toBe(
            "grammar Test;\nstart: x=((a | b)*);\na: A;\nb: B;\n",
        );
    });

    it("Refuses unsafe inline targets with a reason", async () => {
        const cases: Array<{ fileName: string; text: string; cursor: string; reason: string; }> = [
            {
                fileName: "refactoring-inline-labels.spec.g4",
                text: "grammar Test;\nstart: r;\nr: x=a;\na: A;\n",
                cursor: "r;",
                reason: "labels",
            },
            {
                fileName: "refactoring-inline-actions.spec.g4",
                text: "grammar Test;\nstart: r;\nr: a { foo(); };\na: A;\n",
                cursor: "r;",
                reason: "actions",
            },
            {
                fileName: "refactoring-inline-alt-labels.spec.g4",
                text: "grammar Test;\nstart: r;\nr: a #One;\na: A;\n",
                cursor: "r;",
                reason: "alternative labels",
            },
            {
                fileName: "refactoring-inline-args.spec.g4",
                text: "grammar Test;\nstart: r;\nr[int x]: a;\na: A;\n",
                cursor: "r;",
                reason: "arguments",
            },
            {
                fileName: "refactoring-inline-recursive.spec.g4",
                text: "grammar Test;\nstart: r;\nr: r x | y;\nx: X;\ny: Y;\n",
                cursor: "r;",
                reason: "recursive",
            },
            {
                fileName: "refactoring-inline-commands.spec.g4",
                text: "lexer grammar Lex;\nA: B;\nB: 'b' -> skip;\n",
                cursor: "B;",
                reason: "lexer commands",
            },
            {
                fileName: "refactoring-inline-set.spec.g4",
                text: "lexer grammar Lex;\nA: B | ~B;\nfragment B: 'b';\n",
                cursor: "B |",
                reason: "referenced in a set",
            },
            {
                fileName: "refactoring-inline-token.spec.g4",
                text: "grammar Test;\nA: B;\nstart: B;\nB: 'b';\n",
                cursor: "B;",
                reason: "referenced as a token in a parser rule",
            },
            {
                fileName: "refactoring-inline-imported.spec.g4",
                text: "grammar Test;\nimport Lib;\nstart: libRule;\n",
                cursor: "libRule;",
                reason: "another grammar",
            },
        ];

        for (const testCase of cases) {
            const uri = openGrammar(testCase.fileName, testCase.text);
            const position = positionOf(testCase.text, testCase.cursor, 1, 0);
            const actions = await service.getCodeActions(uri, { start: position, end: position });
            expect(actions.length, testCase.fileName).toBeGreaterThan(0);
            expect(actions[0].disabled?.reason, testCase.fileName).toContain(testCase.reason);

            const result = await service.getRefactoringEdits(uri, { kind: "inlineRule", position });
            expect(result.reason, testCase.fileName).toContain(testCase.reason);
        }
    });

    it("Left factors direct, partial and block alternatives", async () => {
        const directText = "grammar Test;\nstart: a b c | a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const directUri = openGrammar("refactoring-factor.spec.g4", directText);
        const directPosition = positionOf(directText, "a b c", 1, 0);
        const directActions = await service.getCodeActions(directUri, {
            start: directPosition,
            end: directPosition,
        });
        expect(directActions.some((action) => {
            return action.kind === CodeActionKind.RefactorRewrite.toString()
                && action.title === "Left factor alternatives";
        })).toBe(true);

        const direct = await service.getRefactoringEdits(directUri, {
            kind: "leftFactor",
            position: directPosition,
        });
        expect(applyWorkspaceEdit(directText, directUri, direct.edit)).toBe(
            "grammar Test;\nstart: a b (c | d);\na: A;\nb: B;\nc: C;\nd: D;\n",
        );

        const partialText = "grammar Test;\nstart: a b c | a b d | e;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n";
        const partialUri = openGrammar("refactoring-factor-partial.spec.g4", partialText);
        const partial = await service.getRefactoringEdits(partialUri, {
            kind: "leftFactor",
            position: positionOf(partialText, "a b c"),
        });
        expect(applyWorkspaceEdit(partialText, partialUri, partial.edit)).toBe(
            "grammar Test;\nstart: a b (c | d) | e;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n",
        );

        const blockText = "grammar Test;\nstart: p (a b c | a b d) q;\np: P;\nq: Q;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const blockUri = openGrammar("refactoring-factor-block.spec.g4", blockText);
        const block = await service.getRefactoringEdits(blockUri, {
            kind: "leftFactor",
            position: positionOf(blockText, "a b c"),
        });
        expect(applyWorkspaceEdit(blockText, blockUri, block.edit)).toBe(
            "grammar Test;\nstart: p (a b (c | d)) q;\np: P;\nq: Q;\na: A;\nb: B;\nc: C;\nd: D;\n",
        );
    });

    it("Left factors across rule references after one level of inlining", async () => {
        const text = "grammar Test;\nstart: x c | y d;\nx: a b;\ny: a b e;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n";
        const uri = openGrammar("refactoring-factor-inline.spec.g4", text);
        const result = await service.getRefactoringEdits(uri, {
            kind: "leftFactor",
            position: positionOf(text, "x c"),
        });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "grammar Test;\nstart: a b (c | e d);\nx: a b;\ny: a b e;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n",
        );
    });

    it("Left factors lexer alternatives and refuses unsafe groups", async () => {
        const lexerText = "lexer grammar Lex;\nA: 'a' 'b' 'c' | 'a' 'b' 'd';\n";
        const lexerUri = openGrammar("refactoring-factor-lexer.spec.g4", lexerText);
        const lexerResult = await service.getRefactoringEdits(lexerUri, {
            kind: "leftFactor",
            position: positionOf(lexerText, "'a' 'b' 'c'"),
        });
        expect(applyWorkspaceEdit(lexerText, lexerUri, lexerResult.edit)).toBe(
            "lexer grammar Lex;\nA: 'a' 'b' ('c' | 'd');\n",
        );

        const labelText = "grammar Test;\nstart: x=a b c | x=a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const labelUri = openGrammar("refactoring-factor-labels.spec.g4", labelText);
        expect((await service.getRefactoringEdits(labelUri, {
            kind: "leftFactor",
            position: positionOf(labelText, "x=a b c"),
        })).reason).toContain("labels that would change their meaning");

        const altLabelText = "grammar Test;\nstart: a b c #One | a b d #Two;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const altLabelUri = openGrammar("refactoring-factor-alt-labels.spec.g4", altLabelText);
        expect((await service.getRefactoringEdits(altLabelUri, {
            kind: "leftFactor",
            position: positionOf(altLabelText, "a b c"),
        })).reason).toContain("Alternatives with labels");

        const commandsText = "lexer grammar Lex;\nA: 'a' 'b' -> skip | 'a' 'd';\n";
        const commandsUri = openGrammar("refactoring-factor-commands.spec.g4", commandsText);
        expect((await service.getRefactoringEdits(commandsUri, {
            kind: "leftFactor",
            position: positionOf(commandsText, "'a' 'b'"),
        })).reason).toContain("lexer commands");

        const blockText = "grammar Test;\nstart: (options {k=1;} : a b c | a b d);\n";
        const blockUri = openGrammar("refactoring-factor-block-options.spec.g4", blockText);
        expect((await service.getRefactoringEdits(blockUri, {
            kind: "leftFactor",
            position: positionOf(blockText, "a b c"),
        })).reason).toContain("local options");
    });

    it("Filters code actions by requested kind", async () => {
        const text = "grammar Test;\nstart: r c;\nr: a b;\na: A;\nb: B;\nc: C;\n";
        const uri = openGrammar("refactoring-filter.spec.g4", text);
        const position = positionOf(text, "r c");
        const emptyRange = { start: position, end: position };

        expect(await service.getCodeActions(uri, emptyRange, { only: ["refactor.inline"] })).toHaveLength(2);
        expect(await service.getCodeActions(uri, emptyRange, { only: ["refactor.extract"] })).toEqual([]);
        expect(await service.getCodeActions(uri, emptyRange, { only: ["quickfix"] })).toEqual([]);

        const selection = rangeOf(text, "a b");
        const extract = await service.getCodeActions(uri, selection, { only: ["refactor.extract"] });
        expect(extract).toHaveLength(1);
        expect(await service.getCodeActions(uri, selection, { only: ["refactor.inline"] })).toEqual([]);
    });

    it("Keeps an inline rule when another grammar depends on it", async () => {
        const baseText = "grammar RefactorBase;\nstart: r;\nr: a;\na: A;\n";
        const dependentText = "grammar RefactorDependent;\nimport RefactorBase;\ns: r;\n";
        const baseUri = openGrammar("RefactorBase.g4", baseText);
        const dependentUri = openGrammar("RefactorDependent.g4", dependentText);

        await service.getGrammarInfo(dependentUri);

        const result = await service.getRefactoringEdits(baseUri, {
            kind: "inlineRule",
            position: positionOf(baseText, "r;"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(baseText, baseUri, result.edit)).toBe(
            "grammar RefactorBase;\nstart: a;\nr: a;\na: A;\n",
        );
    });

    it("Extracts single elements and whole rule bodies", async () => {
        const text = "grammar Test;\nstart: a b;\na: A;\nb: B;\n";
        const uri = openGrammar("refactoring-extract-single.spec.g4", text);

        const whole = await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range: rangeOf(text, "a b"),
            name: "body",
        });
        expect(applyWorkspaceEdit(text, uri, whole.edit)).toBe(
            "grammar Test;\nstart: body;\n\nbody: a b;\na: A;\nb: B;\n",
        );

        const range = rangeOf(text, "a b");
        const singleRange = {
            start: range.start,
            end: { line: range.start.line, character: range.start.character + 1 },
        };
        const single = await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range: singleRange,
            name: "first",
        });
        expect(applyWorkspaceEdit(text, uri, single.edit)).toBe(
            "grammar Test;\nstart: first b;\n\nfirst: a;\na: A;\nb: B;\n",
        );
    });

    it("Trims whitespace from extract selections", async () => {
        const text = "grammar Test;\nstart: a b ;\na: A;\nb: B;\n";
        const uri = openGrammar("refactoring-extract-trim.spec.g4", text);
        const wideRange = rangeOf(text, " a b ");

        const actions = await service.getCodeActions(uri, wideRange);
        expect(actions).toHaveLength(1);
        expect(commandArguments(actions[0]).range).toEqual(rangeOf(text, "a b"));

        const result = await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range: wideRange,
            name: "ab",
        });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "grammar Test;\nstart: ab ;\n\nab: a b;\na: A;\nb: B;\n",
        );
    });

    it("Extracts nested block elements and keeps trailing comments and line endings", async () => {
        const nestedText = "grammar Test;\nstart: p (a b c | d) q;\np: P;\nq: Q;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const nestedUri = openGrammar("refactoring-extract-nested.spec.g4", nestedText);
        const nested = await service.getRefactoringEdits(nestedUri, {
            kind: "extractRule",
            range: rangeOf(nestedText, "a b"),
            name: "ab",
        });
        expect(applyWorkspaceEdit(nestedText, nestedUri, nested.edit)).toBe(
            "grammar Test;\nstart: p (ab c | d) q;\n\nab: a b;\np: P;\nq: Q;\na: A;\nb: B;\nc: C;\nd: D;\n",
        );

        const commentText = "grammar Test;\nstart: a b; // keep\nnext: c;\na: A;\nb: B;\nc: C;\n";
        const commentUri = openGrammar("refactoring-extract-comment.spec.g4", commentText);
        const comment = await service.getRefactoringEdits(commentUri, {
            kind: "extractRule",
            range: rangeOf(commentText, "a b"),
            name: "ab",
        });
        expect(applyWorkspaceEdit(commentText, commentUri, comment.edit)).toBe(
            "grammar Test;\nstart: ab; // keep\n\nab: a b;\nnext: c;\na: A;\nb: B;\nc: C;\n",
        );

        const crlfText = "grammar Test;\r\nstart: a b; // keep\r\nnext: c;\r\na: A;\r\nb: B;\r\nc: C;\r\n";
        const crlfUri = openGrammar("refactoring-extract-crlf.spec.g4", crlfText);
        const crlf = await service.getRefactoringEdits(crlfUri, {
            kind: "extractRule",
            range: rangeOf(crlfText, "a b"),
            name: "ab",
        });
        expect(applyWorkspaceEdit(crlfText, crlfUri, crlf.edit)).toBe(
            "grammar Test;\r\nstart: ab; // keep\r\n\r\nab: a b;\r\nnext: c;\r\na: A;\r\nb: B;\r\nc: C;\r\n",
        );
    });

    it("Suggests unique names and matches identical occurrences by tokens", async () => {
        const text = "grammar Test;\nstart: a b c | a  b  d;\nextracted: x;\nextracted1: y;\nx: X;\ny: Y;\n"
            + "a: A;\nb: B;\nc: C;\nd: D;\n";
        const uri = openGrammar("refactoring-extract-identical-whitespace.spec.g4", text);
        const range = rangeOf(text, "a b");

        const actions = await service.getCodeActions(uri, range);
        expect(commandArguments(actions[0])).toMatchObject({
            suggestedName: "extracted2",
            hasIdenticalOccurrences: true,
        });

        const result = await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range,
            name: "ab",
            replaceIdentical: true,
        });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "grammar Test;\nstart: ab c | ab  d;\n\nab: a b;\nextracted: x;\nextracted1: y;\nx: X;\ny: Y;\n"
            + "a: A;\nb: B;\nc: C;\nd: D;\n",
        );
    });

    it("Refuses extract selections spanning alternatives, outside rules and with rule arguments", async () => {
        const text = "grammar Test;\nstart: a b | c d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const uri = openGrammar("refactoring-extract-spanning.spec.g4", text);
        const spanning = rangeOf(text, "b | c");
        const spanningAction = (await service.getCodeActions(uri, spanning))[0];
        expect(spanningAction.disabled?.reason).toContain("complete elements");
        expect((await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range: spanning,
            name: "bc",
        })).reason).toContain("complete elements");

        const header = rangeOf(text, "Test");
        expect(await service.getCodeActions(uri, header)).toEqual([]);
        expect((await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range: header,
            name: "header",
        })).reason).toContain("not inside a rule");

        const emptyRange = { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } };
        expect(await service.getCodeActions(uri, emptyRange)).toEqual([]);
        expect((await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range: emptyRange,
            name: "nothing",
        })).reason).toContain("Nothing is selected");

        const argsText = "grammar Test;\nstart: r[1] b;\nr: a;\na: A;\nb: B;\n";
        const argsUri = openGrammar("refactoring-extract-args.spec.g4", argsText);
        const argsRange = rangeOf(argsText, "r[1]");
        expect((await service.getRefactoringEdits(argsUri, {
            kind: "extractRule",
            range: argsRange,
            name: "withArgs",
        })).reason).toContain("rule arguments");
    });

    it("Validates lexer rule names and keeps lexer commands", async () => {
        const text = "lexer grammar Lex;\nA: 'a' 'b' -> skip;\n";
        const uri = openGrammar("refactoring-extract-lexer-commands.spec.g4", text);
        const range = rangeOf(text, "'a'");

        const actions = await service.getCodeActions(uri, range);
        expect(commandArguments(actions[0])).toMatchObject({
            suggestedName: "EXTRACTED",
            lexerRule: true,
        });

        expect((await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range,
            name: "ab",
        })).reason).toContain("uppercase");
        expect((await service.getRefactoringEdits(uri, {
            kind: "extractRule",
            range,
            name: "1AB",
        })).reason).toContain("must start with a letter");

        const result = await service.getRefactoringEdits(uri, { kind: "extractRule", range, name: "AB" });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "lexer grammar Lex;\nA: AB 'b' -> skip;\n\nfragment AB: 'a';\n",
        );

        const parserText = "grammar Test;\nstart: a b;\na: A;\nb: B;\n";
        const parserUri = openGrammar("refactoring-extract-invalid-name.spec.g4", parserText);
        expect((await service.getRefactoringEdits(parserUri, {
            kind: "extractRule",
            range: rangeOf(parserText, "a b"),
            name: "1ab",
        })).reason).toContain("must start with a letter");
    });

    it("Parenthesizes inline bodies for alternatives, blocks and labeled references", async () => {
        const multiAltText = "grammar Test;\nstart: r?;\nr: a | b;\na: A;\nb: B;\n";
        const multiAltUri = openGrammar("refactoring-inline-multi-alt.spec.g4", multiAltText);
        const multiAlt = await service.getRefactoringEdits(multiAltUri, {
            kind: "inlineRule",
            position: positionOf(multiAltText, "r?"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(multiAltText, multiAltUri, multiAlt.edit)).toBe(
            "grammar Test;\nstart: (a | b)?;\na: A;\nb: B;\n",
        );

        const blockText = "grammar Test;\nstart: r;\nr: (a | b);\na: A;\nb: B;\n";
        const blockUri = openGrammar("refactoring-inline-block-body.spec.g4", blockText);
        const block = await service.getRefactoringEdits(blockUri, {
            kind: "inlineRule",
            position: positionOf(blockText, "r;"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(blockText, blockUri, block.edit)).toBe(
            "grammar Test;\nstart: (a | b);\na: A;\nb: B;\n",
        );

        const labeledText = "grammar Test;\nstart: x=r;\nr: a b;\na: A;\nb: B;\n";
        const labeledUri = openGrammar("refactoring-inline-label-ref.spec.g4", labeledText);
        const labeled = await service.getRefactoringEdits(labeledUri, {
            kind: "inlineRule",
            position: positionOf(labeledText, "x=r", 1, 2),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(labeledText, labeledUri, labeled.edit)).toBe(
            "grammar Test;\nstart: x=(a b);\na: A;\nb: B;\n",
        );

        const suffixText = "grammar Test;\nstart: (r | c)?;\nr: a;\na: A;\nc: C;\n";
        const suffixUri = openGrammar("refactoring-inline-block-suffix.spec.g4", suffixText);
        const suffix = await service.getRefactoringEdits(suffixUri, {
            kind: "inlineRule",
            position: positionOf(suffixText, "r |"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(suffixText, suffixUri, suffix.edit)).toBe(
            "grammar Test;\nstart: (a | c)?;\na: A;\nc: C;\n",
        );
    });

    it("Preserves caller alternative labels and handles positions without an inline target", async () => {
        const text = "grammar Test;\nstart: r #First | b #Second;\nr: a;\na: A;\nb: B;\n";
        const uri = openGrammar("refactoring-inline-caller-label.spec.g4", text);
        const result = await service.getRefactoringEdits(uri, {
            kind: "inlineRule",
            position: positionOf(text, "r #First"),
            allOccurrences: true,
        });
        expect(applyWorkspaceEdit(text, uri, result.edit)).toBe(
            "grammar Test;\nstart: a #First | b #Second;\na: A;\nb: B;\n",
        );

        const noneText = "grammar Test;\nstart: A;\nA: 'a';\n";
        const noneUri = openGrammar("refactoring-inline-no-target.spec.g4", noneText);
        const keywordPosition = positionOf(noneText, "grammar");
        expect(await service.getCodeActions(noneUri, {
            start: keywordPosition,
            end: keywordPosition,
        })).toEqual([]);
        expect((await service.getRefactoringEdits(noneUri, {
            kind: "inlineRule",
            position: keywordPosition,
        })).reason).toContain("No rule reference");

        const tokenPosition = positionOf(noneText, "A;");
        expect(await service.getCodeActions(noneUri, {
            start: tokenPosition,
            end: tokenPosition,
        })).toEqual([]);
    });

    it("Refuses inline targets with rule options, returns, locals, init actions and unsafe references", async () => {
        const cases: Array<{ fileName: string; text: string; cursor: string; reason: string; }> = [
            {
                fileName: "refactoring-inline-lexer-options.spec.g4",
                text: "lexer grammar Lex;\nA: B;\nB options { caseInsensitive=true; } : 'b';\n",
                cursor: "B;",
                reason: "local options",
            },
            {
                fileName: "refactoring-inline-locals.spec.g4",
                text: "grammar Test;\nstart: r;\nr locals [int x] : a;\na: A;\n",
                cursor: "r;",
                reason: "arguments, return values, locals or actions",
            },
            {
                fileName: "refactoring-inline-init.spec.g4",
                text: "grammar Test;\nstart: r;\nr\n    @init { int x; }\n    : a;\na: A;\n",
                cursor: "r;",
                reason: "arguments, return values, locals or actions",
            },
            {
                fileName: "refactoring-inline-ref-args.spec.g4",
                text: "grammar Test;\nstart: r[1] c;\nr: a;\na: A;\nc: C;\n",
                cursor: "r[1]",
                reason: "arguments or element options",
            },
            {
                fileName: "refactoring-inline-ref-options.spec.g4",
                text: "grammar Test;\nstart: r<x=1> c;\nr: a;\na: A;\nc: C;\n",
                cursor: "r<x=1>",
                reason: "arguments or element options",
            },
        ];

        for (const testCase of cases) {
            const uri = openGrammar(testCase.fileName, testCase.text);
            const position = positionOf(testCase.text, testCase.cursor);
            const actions = await service.getCodeActions(uri, { start: position, end: position });
            expect(actions.length, testCase.fileName).toBeGreaterThan(0);
            expect(actions[0].disabled?.reason, testCase.fileName).toContain(testCase.reason);
            expect((await service.getRefactoringEdits(uri, {
                kind: "inlineRule",
                position,
            })).reason, testCase.fileName).toContain(testCase.reason);
        }
    });

    it("Does not offer inline at a rule definition and keeps the rule when requested", async () => {
        const text = "grammar Test;\nstart: a;\nr: a;\na: A;\n";
        const uri = openGrammar("refactoring-inline-definition.spec.g4", text);
        const definition = positionOf(text, "r: a;");

        expect(await service.getCodeActions(uri, { start: definition, end: definition })).toEqual([]);
        expect((await service.getRefactoringEdits(uri, {
            kind: "inlineRule",
            position: definition,
        })).reason).toContain("No rule reference");

        const referencedText = "grammar Test;\nstart: r;\nr: a;\na: A;\n";
        const referencedUri = openGrammar("refactoring-inline-keep-rule.spec.g4", referencedText);
        const kept = await service.getRefactoringEdits(referencedUri, {
            kind: "inlineRule",
            position: positionOf(referencedText, "r;"),
            allOccurrences: true,
            keepRule: true,
        });
        expect(applyWorkspaceEdit(referencedText, referencedUri, kept.edit)).toBe(
            "grammar Test;\nstart: a;\nr: a;\na: A;\n",
        );
    });

    it("Left factors three-way, prefix-equal and nested block alternatives", async () => {
        const threeText = "grammar Test;\nstart: a b c | a b d | a b e;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n";
        const threeUri = openGrammar("refactoring-factor-three.spec.g4", threeText);
        const three = await service.getRefactoringEdits(threeUri, {
            kind: "leftFactor",
            position: positionOf(threeText, "a b c"),
        });
        expect(applyWorkspaceEdit(threeText, threeUri, three.edit)).toBe(
            "grammar Test;\nstart: a b (c | d | e);\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n",
        );

        const equalText = "grammar Test;\nstart: a b | a b c;\na: A;\nb: B;\nc: C;\n";
        const equalUri = openGrammar("refactoring-factor-equal.spec.g4", equalText);
        const equal = await service.getRefactoringEdits(equalUri, {
            kind: "leftFactor",
            position: positionOf(equalText, "a b |"),
        });
        expect(applyWorkspaceEdit(equalText, equalUri, equal.edit)).toBe(
            "grammar Test;\nstart: a b ( | c);\na: A;\nb: B;\nc: C;\n",
        );

        const nestedText = "grammar Test;\nstart: (a (b c | b d) | e);\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n";
        const nestedUri = openGrammar("refactoring-factor-nested.spec.g4", nestedText);
        const nested = await service.getRefactoringEdits(nestedUri, {
            kind: "leftFactor",
            position: positionOf(nestedText, "b c"),
        });
        expect(applyWorkspaceEdit(nestedText, nestedUri, nested.edit)).toBe(
            "grammar Test;\nstart: (a (b (c | d)) | e);\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n",
        );
    });

    it("Leaves labeled alternatives outside the group and does not factor non-contiguous alternatives", async () => {
        const labeledText = "grammar Test;\nstart: a b c | a b d | e #Other;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n";
        const labeledUri = openGrammar("refactoring-factor-label-outside.spec.g4", labeledText);
        const labeled = await service.getRefactoringEdits(labeledUri, {
            kind: "leftFactor",
            position: positionOf(labeledText, "a b c"),
        });
        expect(applyWorkspaceEdit(labeledText, labeledUri, labeled.edit)).toBe(
            "grammar Test;\nstart: a b (c | d) | e #Other;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n",
        );

        const contiguousText = "grammar Test;\nstart: a b c | x | a b d;\nx: X;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const contiguousUri = openGrammar("refactoring-factor-non-contiguous.spec.g4", contiguousText);
        const position = positionOf(contiguousText, "a b c");
        expect(await service.getCodeActions(contiguousUri, { start: position, end: position }, {
            only: ["refactor.rewrite"],
        })).toEqual([]);
        expect((await service.getRefactoringEdits(contiguousUri, {
            kind: "leftFactor",
            position,
        })).reason).toContain("No alternatives with a common prefix");
    });

    it("Left factors suffix prefixes, empty alternatives and lexer references via inlining", async () => {
        const suffixText = "grammar Test;\nstart: a? b c | a? b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const suffixUri = openGrammar("refactoring-factor-suffix.spec.g4", suffixText);
        const suffix = await service.getRefactoringEdits(suffixUri, {
            kind: "leftFactor",
            position: positionOf(suffixText, "a? b c"),
        });
        expect(applyWorkspaceEdit(suffixText, suffixUri, suffix.edit)).toBe(
            "grammar Test;\nstart: a? b (c | d);\na: A;\nb: B;\nc: C;\nd: D;\n",
        );

        const emptyText = "grammar Test;\nstart: | a b c | a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const emptyUri = openGrammar("refactoring-factor-empty-alt.spec.g4", emptyText);
        const empty = await service.getRefactoringEdits(emptyUri, {
            kind: "leftFactor",
            position: positionOf(emptyText, "a b c"),
        });
        expect(applyWorkspaceEdit(emptyText, emptyUri, empty.edit)).toBe(
            "grammar Test;\nstart: | a b (c | d);\na: A;\nb: B;\nc: C;\nd: D;\n",
        );

        const lexerText = "lexer grammar Lex;\nA: X 'c' | Y 'd';\nfragment X: 'a' 'b';\nfragment Y: 'a' 'b' 'e';\n";
        const lexerUri = openGrammar("refactoring-factor-lexer-expansion.spec.g4", lexerText);
        const lexer = await service.getRefactoringEdits(lexerUri, {
            kind: "leftFactor",
            position: positionOf(lexerText, "X 'c'"),
        });
        expect(applyWorkspaceEdit(lexerText, lexerUri, lexer.edit)).toBe(
            "lexer grammar Lex;\nA: 'a' 'b' ('c' | 'e' 'd');\nfragment X: 'a' 'b';\nfragment Y: 'a' 'b' 'e';\n",
        );
    });

    it("Refuses left factoring with actions or labels in the prefix and reports disabled code actions", async () => {
        const actionsText = "grammar Test;\nstart: { foo(); } a b c | { foo(); } a b d;\n";
        const actionsUri = openGrammar("refactoring-factor-prefix-action.spec.g4", actionsText);
        const actionsPosition = positionOf(actionsText, "a b c");
        const actions = await service.getCodeActions(actionsUri, {
            start: actionsPosition,
            end: actionsPosition,
        });
        const factorAction = actions.find((action) => {
            return action.kind === CodeActionKind.RefactorRewrite.toString();
        });
        expect(factorAction?.disabled?.reason).toContain("actions or predicates");
        expect((await service.getRefactoringEdits(actionsUri, {
            kind: "leftFactor",
            position: actionsPosition,
        })).reason).toContain("actions or predicates");

        const labelsText = "grammar Test;\nstart: x=a b c | x=a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const labelsUri = openGrammar("refactoring-factor-prefix-label.spec.g4", labelsText);
        const labelsPosition = positionOf(labelsText, "x=a b c");
        const labels = await service.getCodeActions(labelsUri, { start: labelsPosition, end: labelsPosition });
        const labelFactorAction = labels.find((action) => {
            return action.kind === CodeActionKind.RefactorRewrite.toString();
        });
        expect(labelFactorAction?.disabled?.reason).toContain("labels that would change their meaning");
    });

    it("Does not offer left factoring when rule references cannot be inlined", async () => {
        const text = "grammar Test;\nstart: x c | y d;\nx: a | b;\ny: a e;\na: A;\nb: B;\nc: C;\nd: D;\ne: E;\n";
        const uri = openGrammar("refactoring-factor-unexpandable.spec.g4", text);
        const position = positionOf(text, "x c");

        expect(await service.getCodeActions(uri, { start: position, end: position }, {
            only: ["refactor.rewrite"],
        })).toEqual([]);
        expect((await service.getRefactoringEdits(uri, {
            kind: "leftFactor",
            position,
        })).reason).toContain("No alternatives with a common prefix");
    });

    it("Reports left factoring improvements anchored at the block with a reason", async () => {
        const text = "grammar Test;\nstart: a b c | a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const uri = openGrammar("refactoring-improvement.spec.g4", text);

        const improvements = await service.getImprovements(uri);
        expect(improvements).toHaveLength(1);
        expect(improvements[0].title).toBe("Left factor alternatives");
        expect(improvements[0].description).toContain("prefix \"a b\"");
        expect(improvements[0].description).toContain("reduces lookahead");
        expect(improvements[0].range.start).toEqual({ line: 1, character: 7 });
        expect(applyWorkspaceEdit(text, uri, improvements[0].edit)).toBe(
            "grammar Test;\nstart: a b (c | d);\na: A;\nb: B;\nc: C;\nd: D;\n",
        );
    });

    it("Collects improvements for multiple blocks and mentions expanded rule references", async () => {
        const multipleText = "grammar Test;\nstart: a b c | a b d;\nother: p q x | p q y;\n";
        const multipleUri = openGrammar("refactoring-improvement-multiple.spec.g4", multipleText);
        const multiple = await service.getImprovements(multipleUri);
        expect(multiple).toHaveLength(2);
        expect(multiple[0].range).not.toEqual(multiple[1].range);
        expect(multiple.every((improvement) => {
            return improvement.title === "Left factor alternatives";
        })).toBe(true);

        const expandedText = "grammar Test;\nstart: x c | y d;\nx: a b;\ny: a b e;\na: A;\nb: B;\nc: C;\n"
            + "d: D;\ne: E;\n";
        const expandedUri = openGrammar("refactoring-improvement-expanded.spec.g4", expandedText);
        const expanded = await service.getImprovements(expandedUri);
        expect(expanded).toHaveLength(1);
        expect(expanded[0].description).toContain("after expanding rule references");
        expect(expanded[0].description).toContain("prefix \"a b\"");
    });

    it("Separates improvements from style refactorings and refusals", async () => {
        const styleText = "grammar Test;\nstart: r;\nr: a;\na: A;\n";
        const styleUri = openGrammar("refactoring-improvement-style.spec.g4", styleText);
        expect(await service.getImprovements(styleUri)).toEqual([]);

        const refusedText = "grammar Test;\nstart: x=a b c | x=a b d;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const refusedUri = openGrammar("refactoring-improvement-refused.spec.g4", refusedText);
        expect(await service.getImprovements(refusedUri)).toEqual([]);
    });

    it("Anchors left factoring code actions on the block start line", async () => {
        const text = "grammar Test;\nstart\n    : a b c\n    | a b d\n    ;\na: A;\nb: B;\nc: C;\nd: D;\n";
        const uri = openGrammar("refactoring-improvement-anchor.spec.g4", text);
        const improvements = await service.getImprovements(uri);
        expect(improvements).toHaveLength(1);
        expect(improvements[0].range.start.line).toBe(2);

        const firstAlt = positionOf(text, "a b c");
        const onAnchor = await service.getCodeActions(uri, { start: firstAlt, end: firstAlt }, {
            only: ["refactor.rewrite"],
        });
        expect(onAnchor).toHaveLength(1);
        expect(onAnchor[0].edit).toBeDefined();

        const secondAlt = positionOf(text, "| a b d", 1, 2);
        expect(await service.getCodeActions(uri, { start: secondAlt, end: secondAlt }, {
            only: ["refactor.rewrite"],
        })).toEqual([]);
    });

    it("Converts a precedence cascade to direct left recursion", async () => {
        const text = "grammar Test;\nexpr: term (PLUS term | MINUS term)*;\n"
            + "term: factor (STAR factor | SLASH factor)*;\n"
            + "factor: INT | OPEN expr CLOSE;\nINT: [0-9]+;\nPLUS: '+';\nMINUS: '-';\nSTAR: '*';\nSLASH: '/';\n"
            + "OPEN: '(';\nCLOSE: ')';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-to-lr.spec.g4", text);
        const position = positionOf(text, "term (PLUS");
        const actions = await service.getCodeActions(uri, { start: position, end: position }, {
            only: ["refactor.rewrite"],
        });
        const conversion = actions.find((action) => {
            return action.title === "Convert to left recursion";
        });
        expect(conversion?.edit).toBeDefined();
        expect(applyWorkspaceEdit(text, uri, conversion?.edit)).toBe(
            "grammar Test;\nexpr\n    : expr (STAR | SLASH) expr\n    | expr (PLUS | MINUS) expr\n    | factor\n    ;\n"
            + "factor: INT | OPEN expr CLOSE;\nINT: [0-9]+;\nPLUS: '+';\nMINUS: '-';\nSTAR: '*';\nSLASH: '/';\n"
            + "OPEN: '(';\nCLOSE: ')';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );
    });

    it("Converts a loop rule to left recursion and refuses unsafe merges", async () => {
        const text = "grammar Test;\nlist: ID (COMMA ID)*;\nID: [a-z]+;\nCOMMA: ',';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-loop-lr.spec.g4", text);
        const position = positionOf(text, "ID (COMMA");
        const actions = await service.getCodeActions(uri, { start: position, end: position }, {
            only: ["refactor.rewrite"],
        });
        const conversion = actions.find((action) => {
            return action.title === "Convert to left recursion";
        });
        expect(applyWorkspaceEdit(text, uri, conversion?.edit)).toBe(
            "grammar Test;\nlist\n    : list COMMA list\n    | ID\n    ;\nID: [a-z]+;\nCOMMA: ',';\n"
            + "WS: [ \\t\\r\\n]+ -> skip;\n",
        );

        const externalText = "grammar Test;\nexpr: term (PLUS term)*;\nother: term;\nterm: ID (STAR ID)*;\n"
            + "ID: [a-z]+;\nPLUS: '+';\nSTAR: '*';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const externalUri = openGrammar("refactoring-loop-lr-external.spec.g4", externalText);
        const externalPosition = positionOf(externalText, "term (PLUS");
        const externalActions = await service.getCodeActions(externalUri, {
            start: externalPosition,
            end: externalPosition,
        }, { only: ["refactor.rewrite"] });
        const refused = externalActions.find((action) => {
            return action.title === "Convert to left recursion";
        });
        expect(refused?.disabled?.reason).toContain("referenced outside the cascade");
    });

    it("Converts direct left recursion to a precedence cascade and to EBNF loops", async () => {
        const text = "grammar Test;\nexpr: expr STAR expr\n    | expr PLUS expr\n    | INT\n    ;\n"
            + "INT: [0-9]+;\nSTAR: '*';\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-from-lr.spec.g4", text);
        const position = positionOf(text, "expr STAR");
        const actions = await service.getCodeActions(uri, { start: position, end: position }, {
            only: ["refactor.rewrite"],
        });
        const cascade = actions.find((action) => {
            return action.title === "Convert to precedence cascade";
        });
        expect(applyWorkspaceEdit(text, uri, cascade?.edit)).toBe(
            "grammar Test;\nexpr\n    : expr_level1 (PLUS expr_level1)*\n    ;\n\n"
            + "expr_level1\n    : INT (STAR INT)*\n    ;\n"
            + "INT: [0-9]+;\nSTAR: '*';\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );

        const singleText = "grammar Test;\nexpr: expr PLUS expr\n    | INT\n    ;\nINT: [0-9]+;\nPLUS: '+';\n"
            + "WS: [ \\t\\r\\n]+ -> skip;\n";
        const singleUri = openGrammar("refactoring-loops-lr.spec.g4", singleText);
        const singlePosition = positionOf(singleText, "expr PLUS");
        expect(applyWorkspaceEdit(singleText, singleUri, (await service.getRefactoringEdits(singleUri, {
            kind: "toEbnfLoops",
            position: singlePosition,
        })).edit)).toBe(
            "grammar Test;\nexpr\n    : INT (PLUS INT)*\n    ;\nINT: [0-9]+;\nPLUS: '+';\n"
            + "WS: [ \\t\\r\\n]+ -> skip;\n",
        );
        expect((await service.getCodeActions(uri, { start: position, end: position })).find((action) => {
            return action.title === "Convert to EBNF loops";
        })?.disabled?.reason).toContain("multiple precedence levels");
        expect((await service.getRefactoringEdits(uri, {
            kind: "toEbnfLoops",
            position,
        })).reason).toContain("multiple precedence levels");
    });

    it("Reports indirect left recursion in conversions and the precedence table", async () => {
        const text = "grammar Test;\na: b X;\nb: a Y;\nX: 'x';\nY: 'y';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-indirect-lr.spec.g4", text);
        const position = positionOf(text, "b X");
        const actions = (await service.getCodeActions(uri, { start: position, end: position })).filter((action) => {
            return action.title.startsWith("Convert") || action.title === "Edit precedence table";
        });
        expect(actions).toHaveLength(3);
        expect(actions.every((action) => {
            return action.disabled?.reason.includes("Indirect left recursion") ?? false;
        })).toBe(true);
        expect((await service.getRefactoringEdits(uri, {
            kind: "toPrecedenceCascade",
            position,
        })).reason).toContain("Indirect left recursion");
        expect((await service.getPrecedenceTable(uri, position))?.reason).toContain("Indirect left recursion");
    });

    it("Converts direct right recursion to EBNF loops", async () => {
        const text = "grammar Test;\nlist: item COMMA list\n    | item\n    ;\nitem: ID;\n"
            + "ID: [a-z]+;\nCOMMA: ',';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-right-recursion.spec.g4", text);
        const position = positionOf(text, "item COMMA list");
        const actions = await service.getCodeActions(uri, { start: position, end: position }, {
            only: ["refactor.rewrite"],
        });
        const conversion = actions.find((action) => {
            return action.title === "Convert right recursion to EBNF loops";
        });
        expect(applyWorkspaceEdit(text, uri, conversion?.edit)).toBe(
            "grammar Test;\nlist\n    : (item COMMA)* item\n    ;\nitem: ID;\n"
            + "ID: [a-z]+;\nCOMMA: ',';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );

        const parseText = "grammar RefactoringRightRecursion;\nlist: item COMMA list | VALUE;\nitem: ID;\n"
            + "ID: [a-z]+;\nVALUE: [0-9]+;\nCOMMA: ',';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const parseUri = openGrammar("RefactoringRightRecursion.g4", parseText);
        const parsePosition = positionOf(parseText, "item COMMA list");
        const converted = applyWorkspaceEdit(parseText, parseUri, (await service.getRefactoringEdits(parseUri, {
            kind: "rightRecursionToLoops",
            position: parsePosition,
        })).edit);
        expect(converted).toBe(
            "grammar RefactoringRightRecursion;\nlist\n    : (item COMMA)* VALUE\n    ;\nitem: ID;\n"
            + "ID: [a-z]+;\nVALUE: [0-9]+;\nCOMMA: ',';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );

        let version = 2;
        const parseList = async (source: string, input: string) => {
            service.didClose({ uri: parseUri });
            service.didOpen({ uri: parseUri, languageId: "antlr", version: version++, text: source });

            return parseGrammarInput(service, parseUri, input, "list");
        };
        const originalParse = await parseList(parseText, "a,b,1");
        const convertedParse = await parseList(converted, "a,b,1");
        expect(originalParse.errors).toEqual([]);
        expect(convertedParse.errors).toEqual([]);
        expect(convertedParse.tokens).toEqual(originalParse.tokens);
        expect(convertedParse.tokens).toEqual(["a", ",", "b", ",", "1"]);

        const originalInvalid = await parseList(parseText, "a,b,");
        const convertedInvalid = await parseList(converted, "a,b,");
        expect(originalInvalid.errors.length).toBeGreaterThan(0);
        expect(convertedInvalid.errors.length).toBeGreaterThan(0);

        const multipleText = "grammar Test;\nvalue: ID value | INT | STRING;\n"
            + "ID: [a-z]+;\nINT: [0-9]+;\nSTRING: '\"' [a-z]* '\"';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const multipleUri = openGrammar("refactoring-right-recursion-multiple.spec.g4", multipleText);
        expect(applyWorkspaceEdit(multipleText, multipleUri, (await service.getRefactoringEdits(multipleUri, {
            kind: "rightRecursionToLoops",
            position: positionOf(multipleText, "ID value"),
        })).edit)).toBe(
            "grammar Test;\nvalue\n    : (ID)* (INT | STRING)\n    ;\n"
            + "ID: [a-z]+;\nINT: [0-9]+;\nSTRING: '\"' [a-z]* '\"';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );

        const labeledText = "grammar Test;\nlist: item COMMA list # Pair\n    | item # Single\n    ;\n"
            + "item: ID;\nID: [a-z]+;\nCOMMA: ',';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const labeledUri = openGrammar("refactoring-right-recursion-labeled.spec.g4", labeledText);
        const labeledPosition = positionOf(labeledText, "item COMMA list");
        expect((await service.getCodeActions(labeledUri, {
            start: labeledPosition,
            end: labeledPosition,
        })).find((action) => {
            return action.title === "Convert right recursion to EBNF loops";
        })?.disabled?.reason).toContain("Alternative labels");
        expect((await service.getRefactoringEdits(labeledUri, {
            kind: "rightRecursionToLoops",
            position: labeledPosition,
        })).reason).toContain("Alternative labels");

        const notRecursiveUri = openGrammar("refactoring-right-recursion-none.spec.g4",
            "grammar Test;\nstart: item item;\nitem: ID;\nID: [a-z]+;\nWS: [ \\t\\r\\n]+ -> skip;\n");
        expect((await service.getRefactoringEdits(notRecursiveUri, {
            kind: "rightRecursionToLoops",
            position: { line: 1, character: 8 },
        })).reason).toContain("not applicable");
    });

    it("Reports remove left recursion as an improvement", async () => {
        const text = "grammar Test;\nexpr: expr PLUS expr\n    | INT\n    ;\n"
            + "INT: [0-9]+;\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-remove-left-recursion.spec.g4", text);
        const improvements = await service.getImprovements(uri);
        expect(improvements).toHaveLength(1);
        expect(improvements[0].title).toBe("Remove left recursion");
        expect(improvements[0].description).toContain("parse tree shape");
        expect(improvements[0].range.start.line).toBe(1);
        expect(applyWorkspaceEdit(text, uri, improvements[0].edit)).toBe(
            "grammar Test;\nexpr\n    : INT (PLUS INT)*\n    ;\n"
            + "INT: [0-9]+;\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );

        const multipleText = "grammar Test;\nexpr: expr STAR expr\n    | expr PLUS expr\n    | INT\n    ;\n"
            + "INT: [0-9]+;\nSTAR: '*';\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const multipleUri = openGrammar("refactoring-remove-left-recursion-multiple.spec.g4", multipleText);
        expect((await service.getImprovements(multipleUri)).filter((improvement) => {
            return improvement.title === "Remove left recursion";
        })).toEqual([]);

        const indirectText = "grammar Test;\na: b X;\nb: a Y;\nX: 'x';\nY: 'y';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const indirectUri = openGrammar("refactoring-remove-left-recursion-indirect.spec.g4", indirectText);
        expect(await service.getImprovements(indirectUri)).toEqual([]);
    });

    it("Round trips precedence cascades through direct left recursion", async () => {
        const text = "grammar RefactoringRoundTrip;\nexpr: term (PLUS term | MINUS term)*;\n"
            + "term: factor (STAR factor | SLASH factor)*;\nfactor: INT | OPEN expr CLOSE;\n"
            + "INT: [0-9]+;\nPLUS: '+';\nMINUS: '-';\nSTAR: '*';\nSLASH: '/';\nOPEN: '(';\nCLOSE: ')';\n"
            + "WS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("RefactoringRoundTrip.g4", text);
        let version = 2;
        const convert = async (source: string, request: { kind: "toLeftRecursion" | "toPrecedenceCascade";
            position: IPosition; }): Promise<string> => {
            service.didChange({ uri, version: version++ }, [{ text: source }]);

            return applyWorkspaceEdit(source, uri, (await service.getRefactoringEdits(uri, request)).edit);
        };

        const converted = await convert(text, {
            kind: "toLeftRecursion",
            position: positionOf(text, "term (PLUS"),
        });
        const cascade = await convert(converted, {
            kind: "toPrecedenceCascade",
            position: positionOf(converted, "expr (STAR"),
        });
        const again = await convert(cascade, {
            kind: "toLeftRecursion",
            position: positionOf(cascade, "expr_level1 ((PLUS"),
        });
        expect(again.replaceAll(/\n+/g, "\n")).toBe(converted.replaceAll(/\n+/g, "\n"));
        expect(cascade).toContain("factor ((STAR | SLASH) factor)*");

        const parseExpression = async (source: string, input: string): Promise<string> => {
            service.didClose({ uri });
            service.didOpen({ uri, languageId: "antlr", version: version++, text: source });
            const parsed = await parseGrammarInput(service, uri, input, "expr");
            expect(parsed.errors).toEqual([]);

            return canonicalExpression(parsed.tree);
        };
        for (const input of ["1", "1+2*3", "1-2-3", "2*3+4", "(1+2)*3"]) {
            const original = await parseExpression(text, input);
            expect(await parseExpression(converted, input)).toBe(original);
            expect(await parseExpression(cascade, input)).toBe(original);
            expect(await parseExpression(again, input)).toBe(original);
        }
        expect(await parseExpression(text, "1-2-3")).toBe("((1 - 2) - 3)");
        expect(await parseExpression(text, "2+3*4")).toBe("(2 + (3 * 4))");
    });

    it("Reads and updates precedence tables", async () => {
        const text = "grammar Test;\nexpr: expr STAR expr | expr PLUS expr | INT;\nINT: [0-9]+;\n"
            + "STAR: '*';\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-precedence-table.spec.g4", text);
        const position = positionOf(text, "expr STAR");
        const table = await service.getPrecedenceTable(uri, position);
        expect(table).toMatchObject({
            ruleName: "expr",
            primary: "INT",
            directlyLeftRecursive: true,
            operators: [
                { operator: "STAR", arity: "infix", associativity: "left", level: 1 },
                { operator: "PLUS", arity: "infix", associativity: "left", level: 2 },
            ],
        });

        const updated = await service.getRefactoringEdits(uri, {
            kind: "precedenceTable",
            ruleName: "expr",
            primary: "INT",
            operators: [
                { operator: "CARET", arity: "infix", associativity: "right", level: 1, label: "Power" },
                { operator: "PLUS", arity: "infix", associativity: "left", level: 2 },
            ],
        });
        expect(applyWorkspaceEdit(text, uri, updated.edit)).toBe(
            "grammar Test;\nexpr\n    : <assoc=right> expr CARET expr # Power\n    | expr PLUS expr\n"
            + "    | INT\n    ;\nINT: [0-9]+;\nSTAR: '*';\nPLUS: '+';\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );

        const created = await service.getRefactoringEdits(uri, {
            kind: "precedenceTable",
            ruleName: "value",
            primary: "INT",
            position,
            operators: [{ operator: "STAR", arity: "infix", associativity: "left", level: 1 }],
        });
        expect(applyWorkspaceEdit(text, uri, created.edit)).toBe(
            "grammar Test;\nexpr: expr STAR expr | expr PLUS expr | INT;\n\n"
            + "value\n    : value STAR value\n    | INT\n    ;\nINT: [0-9]+;\nSTAR: '*';\nPLUS: '+';\n"
            + "WS: [ \\t\\r\\n]+ -> skip;\n",
        );

        expect((await service.getRefactoringEdits(uri, {
            kind: "precedenceTable",
            ruleName: "Expr",
            primary: "INT",
            operators: [{ operator: "STAR", arity: "infix", associativity: "left", level: 1 }],
        })).reason).toContain("lowercase");
        expect((await service.getRefactoringEdits(uri, {
            kind: "precedenceTable",
            ruleName: "expr",
            primary: "",
            operators: [{ operator: "STAR", arity: "infix", associativity: "left", level: 1 }],
        })).reason).toContain("primary alternative");
        expect((await service.getRefactoringEdits(uri, {
            kind: "precedenceTable",
            ruleName: "expr",
            primary: "INT",
            operators: [{ operator: "STAR", arity: "infix", associativity: "left", level: 0 }],
        })).reason).toContain("positive integers");
    });

    it("Reads and generates prefix, postfix and right-associative operators", async () => {
        const text = "grammar Test;\nexpr: MINUS expr | expr PLUS expr | INT;\n"
            + "MINUS: '-';\nPLUS: '+';\nINC: '++';\nCARET: '^';\nINT: [0-9]+;\nWS: [ \\t\\r\\n]+ -> skip;\n";
        const uri = openGrammar("refactoring-precedence-operators.spec.g4", text);
        const position = positionOf(text, "MINUS expr");
        const table = await service.getPrecedenceTable(uri, position);
        expect(table).toMatchObject({
            ruleName: "expr",
            primary: "INT",
            directlyLeftRecursive: true,
            operators: [
                { operator: "MINUS", arity: "prefix", associativity: "left", level: 1 },
                { operator: "PLUS", arity: "infix", associativity: "left", level: 2 },
            ],
        });

        const updated = await service.getRefactoringEdits(uri, {
            kind: "precedenceTable",
            ruleName: "expr",
            primary: "INT",
            operators: [
                { operator: "MINUS", arity: "prefix", associativity: "left", level: 2 },
                { operator: "INC", arity: "postfix", associativity: "left", level: 3 },
                { operator: "CARET", arity: "infix", associativity: "right", level: 1, label: "Power" },
            ],
        });
        expect(applyWorkspaceEdit(text, uri, updated.edit)).toBe(
            "grammar Test;\nexpr\n    : <assoc=right> expr CARET expr # Power\n    | MINUS expr\n"
            + "    | expr INC\n    | INT\n    ;\n"
            + "MINUS: '-';\nPLUS: '+';\nINC: '++';\nCARET: '^';\nINT: [0-9]+;\nWS: [ \\t\\r\\n]+ -> skip;\n",
        );
    });

    it("Reports code action shapes, filter hierarchy and missing documents", async () => {
        const text = "grammar Test;\nstart: r c;\nr: a;\na: A;\nc: C;\n";
        const uri = openGrammar("refactoring-shapes.spec.g4", text);
        const position = positionOf(text, "r c");
        const emptyRange = { start: position, end: position };

        const inlineActions = await service.getCodeActions(uri, emptyRange);
        expect(inlineActions).toHaveLength(2);
        expect(inlineActions[0].edit).toBeDefined();
        expect(inlineActions[0].command).toBeUndefined();

        const selection = rangeOf(text, "r c");
        const extractActions = await service.getCodeActions(uri, selection);
        expect(extractActions).toHaveLength(1);
        expect(extractActions[0].edit).toBeUndefined();
        expect(extractActions[0].command).toBeDefined();
        expect(extractActions[0].command?.command).toBe("antlr.refactor.extractRule");

        expect(await service.getCodeActions(uri, emptyRange, { only: ["refactor"] })).toHaveLength(2);
        expect(await service.getCodeActions(uri, selection, { only: ["refactor"] })).toHaveLength(1);
        expect(await service.getCodeActions(uri, emptyRange, { only: ["refactor.inline"] })).toHaveLength(2);
        expect(await service.getCodeActions(uri, emptyRange, { only: ["refactor.rewrite"] })).toEqual([]);

        const refusalText = "grammar Test;\nstart: r;\nr: x=a;\na: A;\n";
        const refusalUri = openGrammar("refactoring-shapes-refusal.spec.g4", refusalText);
        const refusalPosition = positionOf(refusalText, "r;");
        const refusalActions = await service.getCodeActions(refusalUri, {
            start: refusalPosition,
            end: refusalPosition,
        });
        expect(refusalActions[0].disabled).toBeDefined();
        expect(refusalActions[0].edit).toBeUndefined();
        expect(refusalActions[0].command).toBeUndefined();

        const missingUri = "file:///definitely/not/here/RefactorMissing.g4";
        expect(await service.getCodeActions(missingUri, selection)).toEqual([]);
        expect((await service.getRefactoringEdits(missingUri, {
            kind: "leftFactor",
            position,
        })).reason).toContain("not available");
    });
});
