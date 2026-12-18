/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";
import * as fs from "fs-extra";

import {
    window, DiagnosticSeverity, ExtensionContext, workspace, languages, commands, debug, Diagnostic, TextDocument,
    TextDocumentChangeEvent, TextEditor, TextEditorEdit, TextEditorRevealType, TextEditorSelectionChangeEvent,
    Selection, ViewColumn, ConfigurationChangeEvent, Uri,
} from "vscode";

import {
    DiagnosticSeverity as ServiceDiagnosticSeverity, IDiagnostic, IGenerationOptions, IRange,
} from "./language-service/api/index.js";
import { LocalAntlrLanguageService } from "./language-service/LocalAntlrLanguageService.js";
import { LocalDebugService } from "./backend/DebugService.js";
import { FrontendUtils } from "./frontend/FrontendUtils.js";
import { toVSCodeRange } from "./frontend/frontend-utilities.js";
import { ProgressIndicator } from "./frontend/ProgressIndicator.js";
import { AntlrDebugAdapterFactory } from "./AntlrDebugAdapterFactory.js";
import { AntlrDebugConfigurationProvider } from "./AntlrDebugConfigurationProvider.js";
import { ActionsProvider } from "./frontend/ActionsProvider.js";

import { ATNGraphProvider } from "./frontend/webviews/ATNGraphProvider.js";
import { RailroadDiagramProvider } from "./frontend/webviews/RailroadDiagramProvider.js";
import { SentenceGenerationProvider } from "./frontend/webviews/SentenceGenerationProvider.js";
import { ParseTreeProvider } from "./frontend/webviews/ParseTreeProvider.js";
import { DebugInputProvider } from "./frontend/webviews/DebugInputProvider.js";

import { ChannelsProvider } from "./frontend/ChannelsProvider.js";
import { AntlrCodeLensProvider } from "./frontend/CodeLensProvider.js";
import { AntlrCompletionItemProvider } from "./frontend/CompletionItemProvider.js";
import { AntlrDefinitionProvider } from "./frontend/DefinitionProvider.js";
import { AntlrFormattingProvider } from "./frontend/FormattingProvider.js";
import { AntlrHoverProvider } from "./frontend/HoverProvider.js";
import { ImportsProvider } from "./frontend/ImportsProvider.js";
import { LexerSymbolsProvider } from "./frontend/LexerSymbolsProvider.js";
import { ModesProvider } from "./frontend/ModesProvider.js";
import { ParserSymbolsProvider } from "./frontend/ParserSymbolsProvider.js";
import { AntlrReferenceProvider } from "./frontend/ReferenceProvider.js";
import { AntlrRenameProvider } from "./frontend/RenameProvider.js";
import { AntlrSymbolProvider } from "./frontend/SymbolProvider.js";

import { Log, LogLevel } from "./backend/Log.js";

const outputChannel = window.createOutputChannel("antlr-ng Output");

/** This is the main extension class. */
export class ExtensionHost {
    private static readonly diagnosticSeverityMap = new Map<ServiceDiagnosticSeverity, DiagnosticSeverity>([
        [ServiceDiagnosticSeverity.Hint, DiagnosticSeverity.Hint],
        [ServiceDiagnosticSeverity.Information, DiagnosticSeverity.Information],
        [ServiceDiagnosticSeverity.Warning, DiagnosticSeverity.Warning],
        [ServiceDiagnosticSeverity.Error, DiagnosticSeverity.Error],
    ]);

    private static readonly antlrSelector = { language: "antlr", scheme: "file" };

    private readonly importDir: string | undefined;
    private readonly service: LocalAntlrLanguageService;
    private readonly debugService: LocalDebugService;
    private readonly progress = new ProgressIndicator();

    private readonly diagnosticCollection = languages.createDiagnosticCollection("antlr");

    private importsProvider: ImportsProvider;
    private lexerSymbolsProvider: LexerSymbolsProvider;
    private parserSymbolsProvider: ParserSymbolsProvider;
    private channelsProvider: ChannelsProvider;
    private modesProvider: ModesProvider;
    private actionsProvider: ActionsProvider;

    private parseTreeProvider: ParseTreeProvider;
    private debugInputProvider: DebugInputProvider;
    private codeLensProvider!: AntlrCodeLensProvider;
    private diagramProvider: RailroadDiagramProvider;
    private atnGraphProvider: ATNGraphProvider;
    private sentenceGenerationProvider: SentenceGenerationProvider;

    private changeTimers = new Map<string, ReturnType<typeof setTimeout>>(); // Keyed by file name.

    public constructor(context: ExtensionContext) {
        Log.setChannel(outputChannel);
        Log.updateLogLevel(workspace.getConfiguration("antlr4").get<LogLevel>("log") ?? "none");

        this.importDir = workspace.getConfiguration("antlr4.generation").get<string>("importDir");
        this.service = new LocalAntlrLanguageService();
        void this.service.initialize({
            initializationOptions: {
                baseDir: context.extensionPath,
                importDir: this.importDir ?? "",
            },
        });
        this.debugService = new LocalDebugService(context.extensionPath, this.importDir ?? "");

        this.importsProvider = new ImportsProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.imports", this.importsProvider));

        this.lexerSymbolsProvider = new LexerSymbolsProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.lexerSymbols", this.lexerSymbolsProvider));

        this.parserSymbolsProvider = new ParserSymbolsProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.parserSymbols", this.parserSymbolsProvider));

        this.channelsProvider = new ChannelsProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.channels", this.channelsProvider));

        this.modesProvider = new ModesProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.modes", this.modesProvider));

        this.actionsProvider = new ActionsProvider(this.service);
        this.actionsProvider.actionTree = window.createTreeView("antlr4.actions",
            { treeDataProvider: this.actionsProvider });

        this.parseTreeProvider = new ParseTreeProvider(this.service, context);

        this.debugInputProvider = new DebugInputProvider(context);
        context.subscriptions.push(window.registerWebviewViewProvider("antlr4.debugInput",
            this.debugInputProvider));

        this.diagramProvider = new RailroadDiagramProvider(this.service, context);
        this.atnGraphProvider = new ATNGraphProvider(this.service, context);
        this.sentenceGenerationProvider = new SentenceGenerationProvider(this.service, context);

        this.registerEventHandlers(context);
        this.addProvidersAndCommands(context);

        // Initialize certain providers.
        const editor = window.activeTextEditor;
        if (editor && FrontendUtils.isGrammarFile(editor.document)) {
            void FrontendUtils.updateVsCodeContext(this.service, editor.document);
            this.updateTreeProviders(editor.document);
        }

        // Load interpreter + cache data for each open document, if there's any.
        const doNotGenerate = workspace.getConfiguration("antlr4.generation").mode === "none";

        for (const document of workspace.textDocuments) {
            if (FrontendUtils.isGrammarFile(document)) {
                this.service.didOpen({
                    uri: document.uri.toString(),
                    languageId: document.languageId,
                    version: document.version,
                    text: document.getText(),
                });
                const antlrPath = path.join(path.dirname(document.fileName), ".antlr");
                void this.initializeDocument(document, antlrPath, !doNotGenerate).catch((error: unknown) => {
                    Log.error([error]);
                });
            }
        }
    }

    private addProvidersAndCommands(context: ExtensionContext): void {
        context.subscriptions.push(languages.registerHoverProvider(ExtensionHost.antlrSelector,
            new AntlrHoverProvider(this.service)));
        context.subscriptions.push(languages.registerDefinitionProvider(ExtensionHost.antlrSelector,
            new AntlrDefinitionProvider(this.service)));
        context.subscriptions.push(languages.registerDocumentSymbolProvider(ExtensionHost.antlrSelector,
            new AntlrSymbolProvider(this.service)));
        this.codeLensProvider = new AntlrCodeLensProvider(this.service);
        context.subscriptions.push(languages.registerCodeLensProvider(ExtensionHost.antlrSelector,
            this.codeLensProvider));
        context.subscriptions.push(languages.registerCompletionItemProvider(ExtensionHost.antlrSelector,
            new AntlrCompletionItemProvider(this.service), " ", ":", "@", "<", "{", "["));
        context.subscriptions.push(languages.registerDocumentRangeFormattingEditProvider(ExtensionHost.antlrSelector,
            new AntlrFormattingProvider(this.service)));
        context.subscriptions.push(languages.registerRenameProvider(ExtensionHost.antlrSelector,
            new AntlrRenameProvider(this.service)));
        context.subscriptions.push(languages.registerReferenceProvider(ExtensionHost.antlrSelector,
            new AntlrReferenceProvider(this.service)));

        // The single RRD diagram command.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.rrd.singleRule",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                this.diagramProvider.showWebview(textEditor.document.uri, {
                    title: "RRD: " + path.basename(textEditor.document.fileName),
                    fullList: false,
                });
            }),
        );

        // The full RRD diagram command.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.rrd.allRules",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                this.diagramProvider.showWebview(textEditor.document.uri, {
                    title: "RRD: " + path.basename(textEditor.document.fileName),
                    fullList: true,
                });
            }),
        );

        // The ATN graph command.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.atn.singleRule",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                this.atnGraphProvider.showWebview(textEditor.document.uri, {
                    title: "ATN: " + path.basename(textEditor.document.fileName),
                });
            }),
        );

        // Sentence generation.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.tools.generateSentences",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                void this.showSentenceGeneration(textEditor);
            }),
        );

        // Debugging support.
        context.subscriptions.push(
            debug.registerDebugConfigurationProvider("antlr-debug",
                new AntlrDebugConfigurationProvider()),
            debug.registerDebugAdapterDescriptorFactory("antlr-debug",
                new AntlrDebugAdapterFactory(this.debugService, this.service, this.parseTreeProvider,
                    this.debugInputProvider)),
        );

        // Helper commands.
        context.subscriptions.push(commands.registerCommand("antlr.openGrammar", (grammar: string) => {
            void workspace.openTextDocument(Uri.parse(grammar)).then((document) => {
                return window.showTextDocument(document, ViewColumn.Active, false);
            });
        }));

        context.subscriptions.push(commands.registerCommand("antlr.selectGrammarRange", (range?: IRange) => {
            if (window.activeTextEditor && range) {
                const vsRange = toVSCodeRange(range);
                window.activeTextEditor.selection = new Selection(vsRange.start, vsRange.end);
                window.activeTextEditor.revealRange(vsRange, TextEditorRevealType.InCenterIfOutsideViewport);
            }
        }));
    }

    private registerEventHandlers(context: ExtensionContext): void {
        context.subscriptions.push(this.service.onDidChangeDiagnostics((event) => {
            this.applyDiagnostics(event.uri, event.diagnostics);
        }));

        context.subscriptions.push(this.service.onDidChangeAnalysis((event) => {
            const document = workspace.textDocuments.find((candidate) => {
                return candidate.uri.toString() === event.uri;
            });
            if (document) {
                const editor = this.findEditor(document);
                if (editor) {
                    this.diagramProvider.update(editor);
                }

                this.codeLensProvider.refresh();
                void FrontendUtils.updateVsCodeContext(this.service, document);
            }
        }));

        context.subscriptions.push(workspace.onDidOpenTextDocument((document: TextDocument) => {
            if (FrontendUtils.isGrammarFile(document)) {
                this.service.didOpen({
                    uri: document.uri.toString(),
                    languageId: document.languageId,
                    version: document.version,
                    text: document.getText(),
                });
                this.regenerateBackgroundData(document);
            }
        }));

        context.subscriptions.push(workspace.onDidCloseTextDocument((document: TextDocument) => {
            if (FrontendUtils.isGrammarFile(document)) {
                const timer = this.changeTimers.get(document.fileName);
                if (timer) {
                    clearTimeout(timer);
                    this.changeTimers.delete(document.fileName);
                }

                this.service.didClose({ uri: document.uri.toString() });
                this.diagnosticCollection.set(document.uri, []);
            }
        }));

        context.subscriptions.push(workspace.onDidChangeTextDocument((event: TextDocumentChangeEvent) => {
            if (event.contentChanges.length > 0 && FrontendUtils.isGrammarFile(event.document)) {

                const fileName = event.document.fileName;
                this.service.didChange({ uri: event.document.uri.toString(), version: event.document.version }, [
                    { text: event.document.getText() },
                ]);

                const timer = this.changeTimers.get(fileName);
                if (timer) {
                    clearTimeout(timer);
                }

                this.changeTimers.set(fileName, setTimeout(() => {
                    this.changeTimers.delete(fileName);
                    this.regenerateBackgroundData(event.document);
                }, 300));
            }
        }));

        context.subscriptions.push(workspace.onDidSaveTextDocument((document: TextDocument) => {
            if (FrontendUtils.isGrammarFile(document)) {
                const timer = this.changeTimers.get(document.fileName);
                if (timer) {
                    clearTimeout(timer);
                    this.changeTimers.delete(document.fileName);
                }

                this.regenerateBackgroundData(document);
            }
        }));

        context.subscriptions.push(window.onDidChangeTextEditorSelection((event: TextEditorSelectionChangeEvent) => {
            if (FrontendUtils.isGrammarFile(event.textEditor.document)) {
                this.diagramProvider.update(event.textEditor);
                this.atnGraphProvider.update(event.textEditor, false);
                this.actionsProvider.update(event.textEditor);
            }
        }));

        context.subscriptions.push(window.onDidChangeActiveTextEditor((textEditor: TextEditor | undefined) => {
            if (textEditor) {
                void FrontendUtils.updateVsCodeContext(this.service, textEditor.document);
                this.updateTreeProviders(textEditor.document);
            }
        }));

        context.subscriptions.push(workspace.onDidChangeConfiguration((event: ConfigurationChangeEvent) => {
            if (event.affectsConfiguration("antlr4")) {
                const level = workspace.getConfiguration("antlr4").get<LogLevel>("log") ?? "none";
                Log.updateLogLevel(level);
            }
        }));
    }

    private async initializeDocument(document: TextDocument, antlrPath: string,
        generateIfNeeded: boolean): Promise<void> {
        try {
            await this.service.generate(document.uri.toString(), {
                outputDir: antlrPath,
                loadOnly: true,
                generateIfNeeded,
            });

            ATNGraphProvider.addStatesForGrammar(antlrPath, document.fileName);
        } catch (error) {
            Log.error([error]);
        }
    }

    private async showSentenceGeneration(textEditor: TextEditor): Promise<void> {
        const caret = textEditor.selection.active;
        const ruleAtPosition = await this.service.getRuleAtPosition(textEditor.document.uri.toString(),
            { line: caret.line, character: caret.character });

        this.sentenceGenerationProvider.setRule(ruleAtPosition?.name);
        this.sentenceGenerationProvider.showWebview(textEditor.document.uri, {
            title: "Sentences: " + path.basename(textEditor.document.uri.fsPath),
        });
    }

    private findEditor(document: TextDocument): TextEditor | undefined {
        if (window.activeTextEditor?.document.fileName === document.fileName) {
            return window.activeTextEditor;
        }

        return window.visibleTextEditors.find((editor) => {
            return editor.document.fileName === document.fileName;
        });
    }

    /**
     * Convert diagnostic information for the given file to show in vscode.
     *
     * @param uri The document URI for which this should happen.
     * @param diagnostics The diagnostics to show.
     */
    private applyDiagnostics(uri: string, diagnostics: IDiagnostic[]): void {
        const entries: Diagnostic[] = [];
        for (const entry of diagnostics) {
            const diagnostic = new Diagnostic(toVSCodeRange(entry.range), entry.message,
                ExtensionHost.diagnosticSeverityMap.get(entry.severity));
            diagnostic.source = entry.source;
            if (entry.code !== undefined) {
                diagnostic.code = entry.code;
            }
            entries.push(diagnostic);
        }
        this.diagnosticCollection.set(Uri.parse(uri), entries);
    }

    /**
     * For certain services we have to (re)generate files from grammars in the background:
     * - syntactic + semantic grammar analysis by the ANTLR tool
     * - generate interpreter data (for debugging + web views)
     *
     * @param document For which to generate the data.
     */
    private regenerateBackgroundData(document: TextDocument): void {
        if (workspace.getConfiguration("antlr4.generation").mode === "none") {
            return;
        }

        const externalMode = workspace.getConfiguration("antlr4.generation").mode === "external";

        this.progress.startAnimation();
        const basePath = path.dirname(document.fileName);
        const antlrPath = path.join(basePath, ".antlr");

        // In internal mode we generate files with the default target language into our .antlr folder.
        // In external mode the files are generated into the given output folder (or the folder where the
        // main grammar is). In this case we have to move the interpreter data to our .antlr folder.
        let outputDir = antlrPath;
        if (externalMode) {
            outputDir = workspace.getConfiguration("antlr4.generation").outputDir as string;
            if (!outputDir) {
                outputDir = basePath;
            } else {
                if (!path.isAbsolute(outputDir)) {
                    outputDir = path.join(basePath, outputDir);
                }
            }
        }

        try {
            fs.ensureDirSync(outputDir);
        } catch (error) {
            this.progress.stopAnimation();
            void window.showErrorMessage("Cannot create output folder: " + (error as string));

            return;
        }

        const options: IGenerationOptions = {
            baseDir: basePath,
            libDir: this.importDir,
            outputDir,
            listeners: false,
            visitors: false,
            language: workspace.getConfiguration("antlr4.generation").get<string>("language"),
            package: workspace.getConfiguration("antlr4.generation").get<string>("package"),
        };

        if (externalMode) {
            options.listeners = workspace.getConfiguration("antlr4.generation").get<boolean>("listeners");
            options.visitors = workspace.getConfiguration("antlr4.generation").get<boolean>("visitors");
        }

        const result = this.service.generate(document.uri.toString(), options);
        result.then(() => {
            // Finally move interpreter files to our internal folder and reload that.
            if (externalMode && antlrPath !== outputDir) {
                try {
                    const files = fs.readdirSync(outputDir);
                    for (const file of files) {
                        if (file.endsWith(".interp")) {
                            const sourceFile = path.join(outputDir, file);
                            fs.moveSync(sourceFile, path.join(antlrPath, file), { overwrite: true });
                        }
                    }
                } catch (reason) {
                    this.progress.stopAnimation();
                    Log.error([reason]);
                }
            }

            this.service.generate(document.uri.toString(), { outputDir: antlrPath, loadOnly: true }).then(() => {
                if (window.activeTextEditor?.document.fileName === document.fileName) {
                    this.atnGraphProvider.update(window.activeTextEditor, true);
                }
                this.updateTreeProviders(document);

                this.progress.stopAnimation();
            }).catch((reason: unknown) => {
                this.progress.stopAnimation();
                Log.error([reason]);
            });

        }).catch((reason: unknown) => {
            this.progress.stopAnimation();
            Log.error([reason]);
            this.processOpenGrammarDiagnostics();
        });
    }

    private processOpenGrammarDiagnostics(): void {
        for (const textDocument of workspace.textDocuments) {
            if (FrontendUtils.isGrammarFile(textDocument)) {
                void this.service.getDiagnostics(textDocument.uri.toString()).then((diagnostics) => {
                    this.applyDiagnostics(textDocument.uri.toString(), diagnostics);
                });
            }
        }
    }

    /**
     * Updates all used tree providers for the given document.
     *
     * @param document The source for the updates.
     */
    private updateTreeProviders(document: TextDocument | undefined): void {
        this.lexerSymbolsProvider.refresh(document);
        this.parserSymbolsProvider.refresh(document);
        this.importsProvider.refresh(document);
        this.channelsProvider.refresh(document);
        this.modesProvider.refresh(document);
        this.actionsProvider.refresh(document);
    }
}
