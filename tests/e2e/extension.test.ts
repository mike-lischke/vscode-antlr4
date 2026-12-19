/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import * as vscode from "vscode";

import { E2eUtils } from "./E2eUtils.js";

const extensionId = "mike-lischke.vscode-antlr4";
const sampleGrammar = "Sample.g4";

describe("antlr-ng extension integration", () => {
    let extension: vscode.Extension<unknown>;

    before(async () => {
        const found = vscode.extensions.getExtension(extensionId);
        assert.ok(found, `Extension ${extensionId} was not found`);
        extension = found;
        await extension.activate();
    });

    afterEach(async () => {
        await E2eUtils.closeWebviewTabs();
        E2eUtils.removeFixturePath("generated");
        E2eUtils.removeFixturePath(".antlr");
        E2eUtils.removeFixturePath(".e2e-tmp");
    });

    it("Activates the extension and registers its commands", async () => {
        assert.strictEqual(extension.isActive, true);

        const commands = await vscode.commands.getCommands(true);
        for (const command of [
            "antlr.generate",
            "antlr.rrd.allRules",
            "antlr.rrd.singleRule",
            "antlr.atn.singleRule",
            "antlr.tools.generateSentences",
        ]) {
            assert.ok(commands.includes(command), `Expected command ${command} to be registered`);
        }
    });

    it("Reports antlr-ng diagnostics for a broken grammar", async () => {
        const document = await E2eUtils.openGrammar("Broken.g4");
        const diagnostics = await E2eUtils.waitForDiagnostics(document.uri, (items) => {
            return items.some((item) => {
                return item.source === "antlr-ng" && item.message.includes("reference to undefined rule");
            });
        });

        const diagnostic = diagnostics.find((item) => {
            return item.source === "antlr-ng" && item.message.includes("reference to undefined rule: missingRule");
        });
        assert.ok(diagnostic);
        assert.strictEqual(diagnostic.severity, vscode.DiagnosticSeverity.Error);
        assert.strictEqual(diagnostic.range.start.line, 2);
        assert.strictEqual(diagnostic.range.start.character, 7);
        assert.strictEqual(diagnostic.range.end.character, 18);
    });

    it("Clears diagnostics after an in-memory edit", async () => {
        const temporaryDirectory = E2eUtils.fixturePath(".e2e-tmp");
        fs.mkdirSync(temporaryDirectory, { recursive: true });
        const grammarPath = path.join(temporaryDirectory, "Reactive.g4");
        fs.writeFileSync(grammarPath, [
            "grammar Reactive;",
            "",
            "start: missingRule;",
            "ID: [a-z]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ].join("\n"), "utf8");

        const document = await vscode.workspace.openTextDocument(vscode.Uri.file(grammarPath));
        await vscode.window.showTextDocument(document);
        try {
            await E2eUtils.waitForDiagnostics(document.uri, (items) => {
                return items.some((item) => {
                    return item.severity === vscode.DiagnosticSeverity.Error;
                });
            });

            const edit = new vscode.WorkspaceEdit();
            edit.replace(document.uri, new vscode.Range(2, 7, 2, 18), "ID");
            assert.strictEqual(await vscode.workspace.applyEdit(edit), true);

            await E2eUtils.waitForDiagnostics(document.uri, (items) => {
                return items.every((item) => {
                    return item.severity !== vscode.DiagnosticSeverity.Error;
                });
            });
            assert.ok(document.getText().includes("start: ID;"));
        } finally {
            await E2eUtils.closeDocument(document);
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
    });

    it("Provides symbols, hover, definition, references, rename and completion", async () => {
        const document = await E2eUtils.openGrammar(sampleGrammar);
        const uri = document.uri;
        const position = new vscode.Position(7, 7);

        const symbols = await E2eUtils.waitFor("document symbols", async () => {
            const result = await vscode.commands.executeCommand<vscode.SymbolInformation[] | undefined>(
                "vscode.executeDocumentSymbolProvider", uri);

            return result && result.length > 0 ? result : undefined;
        }, () => {
            return true;
        });
        const names = symbols.map((symbol) => {
            return symbol.name;
        });
        for (const name of ["start", "expression", "ID", "NUMBER", "PLUS", "WS"]) {
            assert.ok(names.includes(name), `Expected document symbol ${name}`);
        }

        const startSymbol = symbols.find((symbol) => {
            return symbol.name === "start";
        });
        assert.ok(startSymbol);
        assert.strictEqual(startSymbol.location.range.start.line, 2);
        assert.strictEqual(startSymbol.location.range.start.character, 0);

        const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
            "vscode.executeHoverProvider", uri, position);
        assert.ok(hovers.length > 0);
        const hoverText = hovers.map((hover) => {
            return E2eUtils.hoverText(hover);
        }).join("\n");
        assert.ok(hoverText.includes("Lexer Rule"), `Unexpected hover text: ${hoverText}`);
        assert.ok(hoverText.includes("ID: [a-zA-Z_] [a-zA-Z0-9_]*;"));

        const definitions = await vscode.commands.executeCommand<Array<vscode.Location | vscode.LocationLink>>(
            "vscode.executeDefinitionProvider", uri, position);
        assert.ok(definitions.length > 0);
        const definition = definitions[0];
        let definitionUri: vscode.Uri;
        let definitionRange: vscode.Range;
        if ("targetUri" in definition) {
            definitionUri = definition.targetUri;
            definitionRange = definition.targetSelectionRange ?? definition.targetRange;
        } else {
            definitionUri = definition.uri;
            definitionRange = definition.range;
        }
        assert.strictEqual(definitionUri.fsPath, document.uri.fsPath);
        assert.strictEqual(definitionRange.start.line, 10);
        assert.strictEqual(definitionRange.start.character, 0);

        const references = await vscode.commands.executeCommand<vscode.Location[]>(
            "vscode.executeReferenceProvider", uri, position);
        assert.strictEqual(references.length, 2);
        const referenceLines = references.map((reference) => {
            return reference.range.start.line;
        }).sort((lhs, rhs) => {
            return lhs - rhs;
        });
        assert.deepStrictEqual(referenceLines, [7, 10]);

        const renameEdit = await vscode.commands.executeCommand<vscode.WorkspaceEdit | undefined>(
            "vscode.executeDocumentRenameProvider", uri, position, "identifier");
        assert.ok(renameEdit);
        const renameEntries = renameEdit.entries();
        assert.strictEqual(renameEntries.length, 1);
        const [renameUri, edits] = renameEntries[0];
        assert.strictEqual(renameUri.fsPath, document.uri.fsPath);
        const renamedLines = edits.map((edit) => {
            return edit.range.start.line;
        }).sort((lhs, rhs) => {
            return lhs - rhs;
        });
        assert.deepStrictEqual(renamedLines, [7, 10]);
        assert.ok(edits.every((edit) => {
            return edit.newText === "identifier";
        }));

        const completionResult = await vscode.commands.executeCommand<
            vscode.CompletionList | vscode.CompletionItem[] | undefined>(
            "vscode.executeCompletionItemProvider", uri, position);
        assert.ok(completionResult);
        const completionItems = Array.isArray(completionResult) ? completionResult : completionResult.items;
        const labels = completionItems.map((item) => {
            return typeof item.label === "string" ? item.label : item.label.label;
        });
        for (const label of ["ID", "NUMBER", "PLUS", "start", "expression"]) {
            assert.ok(labels.includes(label), `Expected completion item ${label}`);
        }
    });

    it("Formats a grammar range through the formatting provider", async () => {
        const temporaryDirectory = E2eUtils.fixturePath(".e2e-tmp");
        fs.mkdirSync(temporaryDirectory, { recursive: true });
        const grammarPath = path.join(temporaryDirectory, "Unformatted.g4");
        fs.copyFileSync(E2eUtils.fixturePath("Unformatted.g4"), grammarPath);

        const document = await vscode.workspace.openTextDocument(vscode.Uri.file(grammarPath));
        await vscode.window.showTextDocument(document);
        try {
            const end = document.positionAt(document.getText().length);
            const fullRange = new vscode.Range(0, 0, end.line, end.character);
            const edits = await vscode.commands.executeCommand<vscode.TextEdit[]>(
                "vscode.executeFormatRangeProvider", document.uri, fullRange, { tabSize: 4, insertSpaces: true });
            assert.ok(edits.length > 0);

            const workspaceEdit = new vscode.WorkspaceEdit();
            for (const edit of edits) {
                workspaceEdit.replace(document.uri, edit.range, edit.newText);
            }
            assert.strictEqual(await vscode.workspace.applyEdit(workspaceEdit), true);
            assert.strictEqual(document.getText(),
                "grammar Unformatted;\nstart: ID | NUMBER;\nID: [a-z]+;\nNUMBER: [0-9]+;\n" +
                "WS: [ \\t\\r\\n]+ -> skip;");
        } finally {
            await E2eUtils.closeDocument(document);
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
    });

    it("Provides code lenses for grammar rules", async () => {
        const document = await E2eUtils.openGrammar(sampleGrammar);
        const lenses = await E2eUtils.waitFor("code lenses", async () => {
            const result = await vscode.commands.executeCommand<vscode.CodeLens[] | undefined>(
                "vscode.executeCodeLensProvider", document.uri);

            return result && result.length > 0 ? result : undefined;
        }, () => {
            return true;
        });

        const lensLines = lenses.map((lens) => {
            return lens.range.start.line;
        }).sort((lhs, rhs) => {
            return lhs - rhs;
        });
        assert.deepStrictEqual(lensLines, [2, 4, 10, 11, 12, 13]);
    });

    it("Opens the parser generation view without generating immediately", async () => {
        const grammarPath = E2eUtils.createTempGrammar("ViewOpen", [
            "options {",
            "    language = TypeScript;",
            "}",
            "",
        ]);
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        try {
            await vscode.commands.executeCommand("antlr.generate", document.uri);

            assert.strictEqual(fs.existsSync(E2eUtils.fixturePath(".e2e-tmp", "ViewOpenParser.ts")), false);
        } finally {
            await E2eUtils.closeDocument(document);
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
    });

    it("Generates parser files through the parser generation command", async () => {
        const grammarPath = E2eUtils.createTempGrammar("CommandGenerate", [
            "options {",
            "    language = TypeScript;",
            "}",
            "",
        ]);
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        try {
            await vscode.commands.executeCommand("antlr.generate", document.uri);
            await vscode.commands.executeCommand("antlr.parserGeneration.generate", document.uri);

            const parserPath = E2eUtils.fixturePath(".e2e-tmp", "CommandGenerateParser.ts");
            const lexerPath = E2eUtils.fixturePath(".e2e-tmp", "CommandGenerateLexer.ts");
            assert.ok(fs.existsSync(parserPath), "Expected generated parser file");
            assert.ok(fs.existsSync(lexerPath), "Expected generated lexer file");
            assert.ok(fs.readFileSync(parserPath, "utf8").includes("export class CommandGenerateParser"));
        } finally {
            await E2eUtils.closeDocument(document);
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
    });

    it("Generates parser files from the active editor without an explicit URI", async () => {
        const grammarPath = E2eUtils.createTempGrammar("ActiveGenerate", [
            "options {",
            "    language = TypeScript;",
            "}",
            "",
        ]);
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        try {
            await vscode.commands.executeCommand("antlr.parserGeneration.generate");

            assert.ok(fs.existsSync(E2eUtils.fixturePath(".e2e-tmp", "ActiveGenerateParser.ts")));
        } finally {
            await E2eUtils.closeDocument(document);
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
    });

    it("Opens the railroad diagram webview for all rules", async () => {
        const document = await E2eUtils.openGrammar(sampleGrammar);
        const editor = await vscode.window.showTextDocument(document);
        editor.selection = new vscode.Selection(2, 3, 2, 3);

        await vscode.commands.executeCommand("antlr.rrd.allRules");
        const tab = await E2eUtils.waitForWebviewTab("RRD: Sample.g4");
        assert.ok(tab.input instanceof vscode.TabInputWebview);
    });

    it("Closes webviews when a grammar closes and restores them when it is reopened", async () => {
        const temporaryDirectory = E2eUtils.fixturePath(".e2e-tmp");
        fs.mkdirSync(temporaryDirectory, { recursive: true });
        const grammarPath = path.join(temporaryDirectory, "CloseRestore.g4");
        fs.writeFileSync(grammarPath, [
            "grammar CloseRestore;",
            "",
            "start: ID;",
            "ID: [a-z]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ].join("\n"), "utf8");

        try {
            const uri = vscode.Uri.file(grammarPath);
            await vscode.commands.executeCommand("vscode.open", uri);
            const editor = vscode.window.activeTextEditor;
            assert.ok(editor, "Expected the grammar editor to be active");
            const document = editor.document;
            assert.strictEqual(document.languageId, "antlr");
            editor.selection = new vscode.Selection(2, 3, 2, 3);

            await vscode.commands.executeCommand("antlr.rrd.allRules");
            const tab = await E2eUtils.waitForWebviewTab("RRD: CloseRestore.g4");
            assert.ok(tab.input instanceof vscode.TabInputWebview);

            await E2eUtils.closeDocument(document);
            await E2eUtils.waitFor("webview tab to close", () => {
                return vscode.window.tabGroups.all.flatMap((group) => {
                    return group.tabs;
                }).filter((candidate) => {
                    return candidate.label === "RRD: CloseRestore.g4"
                        && candidate.input instanceof vscode.TabInputWebview;
                }).length;
            }, (count) => {
                return count === 0;
            });

            await vscode.commands.executeCommand("vscode.open", uri);
            const restoredTab = await E2eUtils.waitForWebviewTab("RRD: CloseRestore.g4");
            assert.ok(restoredTab.input instanceof vscode.TabInputWebview);
        } finally {
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
    });

    it("Opens the single-rule railroad diagram for the rule at the cursor", async () => {
        const document = await E2eUtils.openGrammar(sampleGrammar);
        const editor = await vscode.window.showTextDocument(document);
        editor.selection = new vscode.Selection(5, 6, 5, 6);

        await vscode.commands.executeCommand("antlr.rrd.singleRule");
        const tab = await E2eUtils.waitForWebviewTab("RRD: Sample.g4");
        assert.ok(tab.input instanceof vscode.TabInputWebview);
    });

    it("Opens the ATN graph for the rule at the cursor", async () => {
        const document = await E2eUtils.openGrammar(sampleGrammar);
        const editor = await vscode.window.showTextDocument(document);
        editor.selection = new vscode.Selection(5, 6, 5, 6);

        await vscode.commands.executeCommand("antlr.atn.singleRule");
        const tab = await E2eUtils.waitForWebviewTab("ATN: Sample.g4");
        assert.ok(tab.input instanceof vscode.TabInputWebview);
    });

    it("Opens sentence generation for the rule at the cursor", async () => {
        const document = await E2eUtils.openGrammar(sampleGrammar);
        const editor = await vscode.window.showTextDocument(document);
        editor.selection = new vscode.Selection(5, 6, 5, 6);

        await vscode.commands.executeCommand("antlr.tools.generateSentences");
        const tab = await E2eUtils.waitForWebviewTab("Sentences: Sample.g4");
        assert.ok(tab.input instanceof vscode.TabInputWebview);
    });
});
