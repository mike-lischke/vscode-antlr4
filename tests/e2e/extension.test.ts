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

interface IExtensionTestApi {
    getTreeViewItems(viewId: string, parentLabel?: string): Promise<vscode.TreeItem[]>;
    getPrecedenceAssistantState(): {
        ruleName: string;
        primary: string;
        operators: Array<{ operator: string; arity: string; associativity: string; level: number }>;
        directlyLeftRecursive: boolean;
        reason?: string;
    };
    showWhatsNewIfNeeded(): Promise<boolean>;
    resetWhatsNewState(): Promise<void>;
}

describe("antlr-ng extension integration", () => {
    let extension: vscode.Extension<unknown>;
    let testApi: IExtensionTestApi | undefined;

    const isRecord = (value: unknown): value is Record<string, unknown> => {
        return typeof value === "object" && value !== null;
    };

    const labelOf = (item: vscode.TreeItem): string => {
        return typeof item.label === "string" ? item.label : item.label?.label ?? "";
    };

    const viewItems = (viewId: string, parentLabel?: string): Promise<vscode.TreeItem[]> => {
        const api = testApi;
        assert.ok(api, "Expected the extension test API");

        return api.getTreeViewItems(viewId, parentLabel);
    };

    const executeTreeItemCommand = async (item: vscode.TreeItem): Promise<void> => {
        const command = item.command;
        assert.ok(command);
        const args = (command.arguments ?? []) as unknown[];
        await vscode.commands.executeCommand(command.command, ...args);
    };

    before(async () => {
        const found = vscode.extensions.getExtension(extensionId);
        assert.ok(found, `Extension ${extensionId} was not found`);
        extension = found;
        const exported: unknown = await extension.activate();
        assert.ok(isRecord(exported) && "getTreeViewItems" in exported, "Expected the extension test API");
        testApi = exported as unknown as IExtensionTestApi;
    });

    afterEach(async () => {
        await E2eUtils.closeWebviewTabs();
        E2eUtils.removeFixturePath("generated");
        E2eUtils.removeFixturePath(".antlr");
        E2eUtils.removeFixturePath(".e2e-tmp");
    });

    it("Associates legacy grammar and interpreter data files with separate languages", async () => {
        const directory = E2eUtils.fixturePath(".e2e-tmp");
        fs.mkdirSync(directory, { recursive: true });
        const legacyPath = path.join(directory, "Legacy.g");
        const interpPath = path.join(directory, "Legacy.interp");
        fs.writeFileSync(legacyPath, "grammar Legacy;\nstart: ID;\nID: [a-z]+;\n", "utf8");
        fs.writeFileSync(interpPath, "token literal names:\nnull\n", "utf8");

        try {
            const legacy = await vscode.workspace.openTextDocument(vscode.Uri.file(legacyPath));
            assert.strictEqual(legacy.languageId, "antlr-legacy");
            const interp = await vscode.workspace.openTextDocument(vscode.Uri.file(interpPath));
            assert.strictEqual(interp.languageId, "antlr-interp");
        } finally {
            E2eUtils.removeFixturePath(".e2e-tmp");
        }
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
            "antlr.refactor.showPrecedenceAssistant",
            "antlr.refactor.splitGrammar",
            "antlr.refactor.combineGrammar",
            "antlr.refactor.inlineImports",
            "antlr.refactor.extractRulesToGrammar",
            "antlr.showWhatsNew",
        ]) {
            assert.ok(commands.includes(command), `Expected command ${command} to be registered`);
        }
    });

    it("Shows the What's New page once per extension version", async () => {
        const api = testApi;
        assert.ok(api, "Expected the extension test API");
        await api.resetWhatsNewState();
        try {
            assert.strictEqual(await api.showWhatsNewIfNeeded(), true);
            await E2eUtils.waitForWebviewTab("What's New");
            await E2eUtils.closeWebviewTabs();

            assert.strictEqual(await api.showWhatsNewIfNeeded(), false);
            const tabs = vscode.window.tabGroups.all.flatMap((group) => {
                return group.tabs;
            });
            assert.ok(!tabs.some((tab) => {
                return tab.label === "What's New" && tab.input instanceof vscode.TabInputWebview;
            }));

            await vscode.commands.executeCommand("antlr.showWhatsNew");
            await E2eUtils.waitForWebviewTab("What's New");
        } finally {
            await E2eUtils.closeWebviewTabs();
            await api.resetWhatsNewState();
        }
    });

    it("Splits and recombines a grammar through the refactoring commands", async () => {
        const grammarPath = E2eUtils.createGrammarFile("SplitE2e", [
            "grammar SplitE2e;",
            "start: 'a' ID;",
            "ID: [a-z]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
        const lexerPath = E2eUtils.fixturePath(".e2e-tmp", "SplitE2eLexer.g4");
        const parserPath = E2eUtils.fixturePath(".e2e-tmp", "SplitE2eParser.g4");
        await E2eUtils.openResource(vscode.Uri.file(grammarPath));

        await vscode.commands.executeCommand("antlr.refactor.splitGrammar");
        await E2eUtils.waitFor("split grammar files", () => {
            return fs.existsSync(lexerPath) && fs.existsSync(parserPath);
        }, (exists) => {
            return exists;
        });
        assert.strictEqual(fs.existsSync(grammarPath), true);
        assert.ok(fs.readFileSync(lexerPath, "utf8").includes("lexer grammar SplitE2eLexer;"));
        assert.ok(fs.readFileSync(parserPath, "utf8").includes("parser grammar SplitE2eParser;"));
        const splitActiveDocument = vscode.window.activeTextEditor?.document.uri.fsPath;
        assert.strictEqual(splitActiveDocument, parserPath);

        await E2eUtils.openResource(vscode.Uri.file(parserPath));
        await vscode.commands.executeCommand("antlr.refactor.combineGrammar");
        const combinedPath = E2eUtils.fixturePath(".e2e-tmp", "SplitE2e_2.g4");
        await E2eUtils.waitFor("combined grammar file", () => {
            return fs.existsSync(combinedPath);
        }, (exists) => {
            return exists;
        });
        assert.strictEqual(fs.existsSync(grammarPath), true);
        assert.strictEqual(fs.existsSync(lexerPath), true);
        assert.strictEqual(fs.existsSync(parserPath), true);
        assert.ok(fs.readFileSync(combinedPath, "utf8").includes("grammar SplitE2e_2;"));
        const combinedActiveDocument = vscode.window.activeTextEditor?.document.uri.fsPath;
        assert.strictEqual(combinedActiveDocument, combinedPath);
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
        assert.deepStrictEqual(lensLines, [2, 4, 4, 5, 10, 11, 12, 13]);

        const recursionLens = lenses.find((lens) => {
            return lens.range.start.line === 5;
        });
        assert.strictEqual(recursionLens?.command?.title, "precpred(_ctx, 3)");
        const improvementLens = lenses.find((lens) => {
            return lens.command?.command === "antlr.refactor.showImprovements"
                && lens.range.start.line === 4;
        });
        assert.ok(improvementLens);
    });

    it("Shows a placeholder in the improvements view for grammars without improvements", async () => {
        const grammarPath = E2eUtils.createTempGrammar("NoImprovements");
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        try {
            const items = await E2eUtils.waitFor("improvements view placeholder", () => {
                return viewItems("antlr4.improvements");
            }, (items) => {
                return items.length === 1 && labelOf(items[0]) === "No improvements found";
            });

            assert.strictEqual(items[0].collapsibleState, vscode.TreeItemCollapsibleState.None);
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });

    it("Lists improvements in the sidebar and navigates when clicking an entry", async () => {
        E2eUtils.createGrammarFile("ImprovementsView", [
            "grammar ImprovementsView;",
            "start: item EOF;",
            "item: ID PLUS NUMBER | ID MINUS NUMBER;",
            "ID: [a-z]+;",
            "PLUS: '+';",
            "MINUS: '-';",
            "NUMBER: [0-9]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
        const document = await E2eUtils.openGrammar(".e2e-tmp", "ImprovementsView.g4");
        try {
            const items = await E2eUtils.waitFor("improvements view entries", () => {
                return viewItems("antlr4.improvements");
            }, (items) => {
                return items.some((item) => {
                    return labelOf(item) === "item";
                });
            });

            const item = items.find((entry) => {
                return labelOf(entry) === "item";
            });
            assert.ok(item);
            assert.strictEqual(item.description, "1 improvement");
            assert.ok(typeof item.tooltip === "string" && item.tooltip.includes("share the prefix \"ID\""));
            assert.strictEqual(item.command?.command, "antlr.revealGrammarRange");
            assert.strictEqual(item.command.arguments?.[1], true);

            await executeTreeItemCommand(item);

            const editor = vscode.window.activeTextEditor;
            assert.ok(editor);
            assert.strictEqual(editor.document.uri.toString(), document.uri.toString());
            assert.strictEqual(editor.selection.isEmpty, true);
            assert.strictEqual(editor.selection.active.line, 2);
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });

    it("Lists parser actions and predicates in the actions view without generated entries", async () => {
        E2eUtils.createGrammarFile("ActionsView", [
            "grammar ActionsView;",
            "start: expr EOF;",
            "expr: expr PLUS expr { report(); }",
            "    | { flag() }? expr",
            "    | NUMBER",
            "    ;",
            "NUMBER: [0-9]+;",
            "PLUS: '+';",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
        const document = await E2eUtils.openGrammar(".e2e-tmp", "ActionsView.g4");
        try {
            const roots = await E2eUtils.waitFor("actions view roots", () => {
                return viewItems("antlr4.actions");
            }, (items) => {
                return items.some((item) => {
                    return labelOf(item) === "Parser Actions";
                });
            });
            assert.ok(roots.some((item) => {
                return labelOf(item) === "Parser Predicates";
            }));

            const parserActions = await viewItems("antlr4.actions", "Parser Actions");
            assert.strictEqual(parserActions.length, 1);
            assert.ok(labelOf(parserActions[0]).includes("{ report(); }"));

            const parserPredicates = await viewItems("antlr4.actions", "Parser Predicates");
            assert.strictEqual(parserPredicates.length, 1);
            assert.ok(labelOf(parserPredicates[0]).includes("{ flag() }"));

            await executeTreeItemCommand(parserActions[0]);

            const editor = vscode.window.activeTextEditor;
            assert.ok(editor);
            assert.strictEqual(editor.document.uri.toString(), document.uri.toString());
            assert.strictEqual(editor.selection.isEmpty, true);
            assert.strictEqual(editor.selection.active.line, 2);
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });

    it("Replaces the removed symbol views with the improvements view", () => {
        const packageJson: unknown = extension.packageJSON;
        assert.ok(isRecord(packageJson) && isRecord(packageJson.contributes));
        const { views, menus } = packageJson.contributes;
        assert.ok(isRecord(views) && Array.isArray(views["antlr4-view"]));

        const viewIds = views["antlr4-view"].map((view) => {
            return isRecord(view) && typeof view.id === "string" ? view.id : "";
        });
        assert.ok(viewIds.includes("antlr4.improvements"));
        assert.ok(!viewIds.includes("antlr4.parserSymbols"));
        assert.ok(!viewIds.includes("antlr4.lexerSymbols"));

        assert.ok(isRecord(menus) && Array.isArray(menus["view/title"]));
        assert.ok(menus["view/title"].some((entry) => {
            return isRecord(entry)
                && entry.command === "antlr.refactor.resetImprovements"
                && entry.when === "view == antlr4.improvements";
        }));
    });

    it("Places the parsing view above the debug input view", () => {
        const packageJson: unknown = extension.packageJSON;
        assert.ok(isRecord(packageJson) && isRecord(packageJson.contributes));
        const { views } = packageJson.contributes;
        assert.ok(isRecord(views) && Array.isArray(views.debug));

        const viewIds = views.debug.map((view) => {
            return isRecord(view) && typeof view.id === "string" ? view.id : "";
        });
        const parsingIndex = viewIds.indexOf("antlr4.debugParsing");
        const inputIndex = viewIds.indexOf("antlr4.debugInput");
        assert.ok(parsingIndex >= 0);
        assert.ok(inputIndex >= 0);
        assert.ok(parsingIndex < inputIndex);

        for (const viewId of ["antlr4.debugParsing", "antlr4.debugInput"]) {
            const view: unknown = views.debug.find((candidate: unknown) => {
                return isRecord(candidate) && candidate.id === viewId;
            });
            assert.ok(isRecord(view) && view.when === "antlr4.isDebugging");
        }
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

    it("Opens the precedence assistant for the rule at the cursor", async () => {
        const grammarPath = E2eUtils.createGrammarFile("PrecedenceAssistant", [
            "grammar PrecedenceAssistant;",
            "",
            "expr: expr STAR expr | expr PLUS expr | INT;",
            "INT: [0-9]+;",
            "STAR: '*';",
            "PLUS: '+';",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
        const document = await E2eUtils.openResource(vscode.Uri.file(grammarPath));
        try {
            const editor = await vscode.window.showTextDocument(document);
            editor.selection = new vscode.Selection(2, 3, 2, 3);

            await vscode.commands.executeCommand("antlr.refactor.showPrecedenceAssistant");
            const api = testApi;
            assert.ok(api, "Expected the extension test API");
            const state = await E2eUtils.waitFor("precedence assistant state", () => {
                return api.getPrecedenceAssistantState();
            }, (value) => {
                return value.ruleName === "expr" && value.operators.length === 2;
            });

            assert.strictEqual(state.primary, "INT");
            assert.strictEqual(state.directlyLeftRecursive, true);
            assert.deepStrictEqual(state.operators.map((operator) => {
                return operator.operator;
            }), ["STAR", "PLUS"]);
            assert.deepStrictEqual(state.operators.map((operator) => {
                return operator.level;
            }), [1, 2]);

            const commands = await vscode.commands.getCommands(true);
            assert.ok(commands.includes("antlr4.precedenceAssistant.focus"));
        } finally {
            await E2eUtils.closeDocument(document);
        }
    });
});
