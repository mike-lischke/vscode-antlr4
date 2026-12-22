/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "path";
import * as fs from "fs-extra";

import {
    window, DiagnosticSeverity, ExtensionContext, workspace, languages, commands, debug, Diagnostic, TextDocument,
    TextDocumentChangeEvent, TextEditor, TextEditorEdit, TextEditorSelectionChangeEvent,
    TextEditorSelectionChangeKind, TreeItem, ViewColumn, ConfigurationChangeEvent, Uri,
} from "vscode";
import type { DebugConfiguration, WorkspaceFolder } from "vscode";

import {
    DiagnosticSeverity as ServiceDiagnosticSeverity, IDiagnostic, IExtractRuleCommandArguments, IGenerationOptions,
    IImprovementCommandArguments, IPosition, IRange, IRuleAtPosition, RefactoringCommand,
} from "./language-service/api/index.js";
import type {
    IParserGenerationSettings, IPrecedenceAssistantState,
} from "./webview-scripts/types.js";
import type { IGrammarConversionSnapshot, IParseTreeNode } from "./types.js";
import { AnalysisScheduler } from "./language-service/analysis/AnalysisScheduler.js";
import { LocalAntlrLanguageService } from "./language-service/LocalAntlrLanguageService.js";
import { DebugService } from "./backend/DebugService.js";
import { GrammarBackend } from "./backend/GrammarBackend.js";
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
import { DebugParsingProvider } from "./frontend/webviews/DebugParsingProvider.js";
import { ParserGenerationProvider } from "./frontend/webviews/ParserGenerationProvider.js";
import { GrammarConversionActions } from "./frontend/GrammarConversionActions.js";
import { GrammarConversionReportProvider } from "./frontend/GrammarConversionReportProvider.js";

import { ChannelsProvider } from "./frontend/ChannelsProvider.js";
import { CodeActionProvider } from "./frontend/CodeActionProvider.js";
import { CodeLensProvider } from "./frontend/CodeLensProvider.js";
import { DismissedImprovements } from "./frontend/DismissedImprovements.js";
import { CompletionItemProvider } from "./frontend/CompletionItemProvider.js";
import { DefinitionProvider } from "./frontend/DefinitionProvider.js";
import { FormattingProvider } from "./frontend/FormattingProvider.js";
import { HoverProvider } from "./frontend/HoverProvider.js";
import { ImportsProvider } from "./frontend/ImportsProvider.js";
import { ImprovementsProvider } from "./frontend/ImprovementsProvider.js";
import { ModesProvider } from "./frontend/ModesProvider.js";
import { NavigationHighlighter } from "./frontend/NavigationHighlighter.js";
import { PrecedenceAssistantProvider } from "./frontend/webviews/PrecedenceAssistantProvider.js";
import { ReferenceProvider } from "./frontend/ReferenceProvider.js";
import { RefactoringActions } from "./frontend/RefactoringActions.js";
import { RenameProvider } from "./frontend/RenameProvider.js";
import { SymbolProvider } from "./frontend/SymbolProvider.js";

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

    private readonly service: LocalAntlrLanguageService;
    private readonly debugService: DebugService;
    private readonly dismissedImprovements: DismissedImprovements;
    private readonly navigationHighlighter = new NavigationHighlighter();
    private readonly progress = new ProgressIndicator();
    private activeAntlrDebugSession = false;
    private lastDebugConfiguration?: DebugConfiguration;
    private lastDebugWorkspaceFolder?: WorkspaceFolder;

    private readonly diagnosticCollection = languages.createDiagnosticCollection("antlr");

    private importsProvider: ImportsProvider;
    private improvementsProvider: ImprovementsProvider;
    private channelsProvider: ChannelsProvider;
    private modesProvider: ModesProvider;
    private actionsProvider: ActionsProvider;

    private parseTreeProvider: ParseTreeProvider;
    private debugParsingProvider: DebugParsingProvider;
    private debugInputProvider: DebugInputProvider;
    private codeLensProvider!: CodeLensProvider;
    private diagramProvider: RailroadDiagramProvider;
    private atnGraphProvider: ATNGraphProvider;
    private sentenceGenerationProvider: SentenceGenerationProvider;
    private parserGenerationProvider: ParserGenerationProvider;
    private precedenceAssistantProvider: PrecedenceAssistantProvider;
    private grammarConversionProvider: GrammarConversionReportProvider;
    private grammarConversionActions: GrammarConversionActions;

    public constructor(context: ExtensionContext) {
        Log.setChannel(outputChannel);
        Log.updateLogLevel(workspace.getConfiguration("antlr4").get<LogLevel>("log") ?? "none");

        this.service = new LocalAntlrLanguageService(new GrammarBackend(context.extensionPath));
        void this.service.initialize({
            initializationOptions: {
                baseDir: context.extensionPath,
            },
        });
        this.applyAnalysisSettings();
        this.debugService = new DebugService(context.extensionPath);
        this.dismissedImprovements = new DismissedImprovements(context);
        context.subscriptions.push(this.navigationHighlighter);

        this.importsProvider = new ImportsProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.imports", this.importsProvider));

        this.improvementsProvider = new ImprovementsProvider(this.service, this.dismissedImprovements);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.improvements", this.improvementsProvider));

        this.channelsProvider = new ChannelsProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.channels", this.channelsProvider));

        this.modesProvider = new ModesProvider(this.service);
        context.subscriptions.push(window.registerTreeDataProvider("antlr4.modes", this.modesProvider));

        this.actionsProvider = new ActionsProvider(this.service);
        this.actionsProvider.actionTree = window.createTreeView("antlr4.actions",
            { treeDataProvider: this.actionsProvider });

        this.parseTreeProvider = new ParseTreeProvider(this.service, context);

        this.debugParsingProvider = new DebugParsingProvider(context);
        context.subscriptions.push(window.registerWebviewViewProvider("antlr4.debugParsing",
            this.debugParsingProvider));

        this.debugInputProvider = new DebugInputProvider(context);
        context.subscriptions.push(window.registerWebviewViewProvider("antlr4.debugInput",
            this.debugInputProvider));

        this.diagramProvider = new RailroadDiagramProvider(this.service, context);
        this.atnGraphProvider = new ATNGraphProvider(this.service, context);
        this.sentenceGenerationProvider = new SentenceGenerationProvider(this.service, context);
        this.parserGenerationProvider = new ParserGenerationProvider(this.service, context,
            (uri: Uri, settings: IParserGenerationSettings) => {
                return this.generateGrammar(uri, settings);
            });
        context.subscriptions.push(window.registerWebviewViewProvider("antlr4.parserGeneration",
            this.parserGenerationProvider, { webviewOptions: { retainContextWhenHidden: true } }));

        this.precedenceAssistantProvider = new PrecedenceAssistantProvider(this.service, context);
        context.subscriptions.push(window.registerWebviewViewProvider("antlr4.precedenceAssistant",
            this.precedenceAssistantProvider, { webviewOptions: { retainContextWhenHidden: true } }));

        this.grammarConversionProvider = new GrammarConversionReportProvider();
        this.grammarConversionActions = new GrammarConversionActions(this.service, this.grammarConversionProvider);
        const conversionTree = window.createTreeView("antlr4.conversionReport", {
            treeDataProvider: this.grammarConversionProvider,
        });
        this.grammarConversionProvider.attachTreeView(conversionTree);
        context.subscriptions.push(conversionTree, this.grammarConversionProvider);

        this.registerEventHandlers(context);
        this.addProvidersAndCommands(context);

        // Initialize certain providers.
        const editor = window.activeTextEditor;
        if (editor && FrontendUtils.isGrammarFile(editor.document)) {
            void FrontendUtils.updateVsCodeContext(this.service, editor.document);
            this.updateTreeProviders(editor.document);
        }

        this.parserGenerationProvider.updateForEditor(editor);
        this.precedenceAssistantProvider.updateForEditor(editor);

        // Load cached ATN layouts for each open document.
        for (const document of workspace.textDocuments) {
            if (FrontendUtils.isGrammarFile(document)) {
                this.service.didOpen({
                    uri: document.uri.toString(),
                    languageId: document.languageId,
                    version: document.version,
                    text: document.getText(),
                });
                const antlrPath = path.join(path.dirname(document.fileName), ".antlr");
                ATNGraphProvider.addStatesForGrammar(antlrPath, document.fileName);
                this.restoreWebviews(document.uri);
            }
        }
    }

    private static labelOf(item: TreeItem): string | undefined {
        if (typeof item.label === "string") {
            return item.label;
        }

        return item.label?.label;
    }

    private static isLegacyGrammarUri(uri: Uri): boolean {
        const extension = path.extname(uri.fsPath).toLowerCase();

        return extension === ".g" || extension === ".g2" || extension === ".g3";
    }

    /**
     * Returns the current children of a sidebar view. Used by the integration tests to inspect view contents.
     *
     * @param viewId The contributed view id.
     * @param parentLabel The optional label of a root item whose children are requested.
     *
     * @returns The tree items provided for the view.
     */
    public async getTreeViewItems(viewId: string, parentLabel?: string): Promise<TreeItem[]> {
        switch (viewId) {
            case "antlr4.improvements": {
                return this.improvementsProvider.getChildren();
            }

            case "antlr4.actions": {
                const roots = (await this.actionsProvider.getChildren()) ?? [];
                if (parentLabel === undefined) {
                    return roots;
                }

                const parent = roots.find((item) => {
                    return ExtensionHost.labelOf(item) === parentLabel;
                });

                return parent ? (await this.actionsProvider.getChildren(parent)) ?? [] : [];
            }

            default: {
                return [];
            }
        }
    }

    /**
     * Returns the current state of the precedence assistant for integration tests.
     *
     * @returns The assistant state.
     */
    public getPrecedenceAssistantState(): IPrecedenceAssistantState {
        return this.precedenceAssistantProvider.currentState;
    }

    /**
     * Returns the current state of the conversion report view for integration tests.
     *
     * @returns The conversion state, if a conversion was performed.
     */
    public getGrammarConversionState(): IGrammarConversionSnapshot | undefined {
        return this.grammarConversionProvider.current;
    }

    /**
     * Sets the debug input value for integration tests.
     *
     * @param value The test input to remember.
     * @param notify Whether automatic listeners should be notified about the change.
     */
    public setDebugInput(value: string, notify = true): void {
        this.debugInputProvider.setInput(value, notify);
    }

    /**
     * Returns the last generated parse tree webview HTML for integration tests.
     *
     * @returns The generated webview HTML.
     */
    public getParseTreeWebviewHtml(): string {
        return this.parseTreeProvider.lastWebviewHtml;
    }

    /**
     * Returns the parse tree data last sent to the parse tree webview for integration tests.
     *
     * @returns The parse tree root node.
     */
    public getParseTreeData(): IParseTreeNode | undefined {
        return this.parseTreeProvider.lastParseTree;
    }

    /**
     * Returns the parse tree node currently selected for stack trace synchronization for integration tests.
     *
     * @returns The selected parse tree node id.
     */
    public getParseTreeSelection(): number | undefined {
        return this.parseTreeProvider.selectedParseTreeNodeId;
    }

    /**
     * Simulates selecting a parse tree node for integration tests.
     *
     * @param nodeId The parse tree node id to select.
     */
    public selectParseTreeNode(nodeId: number): void {
        this.parseTreeProvider.selectParseTreeNode(nodeId);
    }

    private addProvidersAndCommands(context: ExtensionContext): void {
        context.subscriptions.push(languages.registerHoverProvider(ExtensionHost.antlrSelector,
            new HoverProvider(this.service)));
        context.subscriptions.push(languages.registerDefinitionProvider(ExtensionHost.antlrSelector,
            new DefinitionProvider(this.service)));
        context.subscriptions.push(languages.registerDocumentSymbolProvider(ExtensionHost.antlrSelector,
            new SymbolProvider(this.service)));
        this.codeLensProvider = new CodeLensProvider(this.service, this.dismissedImprovements);
        context.subscriptions.push(languages.registerCodeLensProvider(ExtensionHost.antlrSelector,
            this.codeLensProvider));
        context.subscriptions.push(languages.registerCompletionItemProvider(ExtensionHost.antlrSelector,
            new CompletionItemProvider(this.service), " ", ":", "@", "<", "{", "["));
        context.subscriptions.push(languages.registerDocumentRangeFormattingEditProvider(ExtensionHost.antlrSelector,
            new FormattingProvider(this.service)));
        context.subscriptions.push(languages.registerRenameProvider(ExtensionHost.antlrSelector,
            new RenameProvider(this.service)));
        context.subscriptions.push(languages.registerReferenceProvider(ExtensionHost.antlrSelector,
            new ReferenceProvider(this.service)));
        context.subscriptions.push(languages.registerCodeActionsProvider(ExtensionHost.antlrSelector,
            new CodeActionProvider(this.service), { providedCodeActionKinds: CodeActionProvider.providedKinds }));

        const refactoringActions = new RefactoringActions(this.service, this.dismissedImprovements, () => {
            this.refreshImprovements();
        });
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.ExtractRule,
            (args: IExtractRuleCommandArguments) => {
                return refactoringActions.extractRule(args);
            }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.ExtractRulesToGrammar, () => {
            return refactoringActions.extractRulesToGrammar();
        }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.SplitGrammar, () => {
            return refactoringActions.splitGrammar();
        }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.CombineGrammar, () => {
            return refactoringActions.combineGrammar();
        }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.InlineImports, () => {
            return refactoringActions.inlineImports();
        }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.ShowImprovements,
            (args: IImprovementCommandArguments) => {
                return refactoringActions.showImprovements(args);
            }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.ResetImprovements, () => {
            refactoringActions.resetImprovements();
        }));
        context.subscriptions.push(commands.registerCommand(RefactoringCommand.ShowPrecedenceAssistant,
            (args?: { uri?: string; position?: IPosition; }): Promise<void> => {
                return this.showPrecedenceAssistant(args);
            }));

        // The single RRD diagram command.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.rrd.singleRule",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                void this.showRailroadDiagram(textEditor, false);
            }),
        );

        // The full RRD diagram command.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.rrd.allRules",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                void this.showRailroadDiagram(textEditor, true);
            }),
        );

        // The ATN graph command.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.atn.singleRule",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                void this.showATNGraph(textEditor);
            }),
        );

        // Sentence generation.
        context.subscriptions.push(commands.registerTextEditorCommand("antlr.tools.generateSentences",
            (textEditor: TextEditor, _edit: TextEditorEdit) => {
                void this.showSentenceGeneration(textEditor);
            }),
        );

        // Opens the parser generation view for the given grammar.
        context.subscriptions.push(commands.registerCommand("antlr.generate", async (uri?: unknown) => {
            const document = uri instanceof Uri
                ? await workspace.openTextDocument(uri)
                : window.activeTextEditor?.document;
            if (document && FrontendUtils.isGrammarFile(document)) {
                await this.parserGenerationProvider.showForDocument(document);
            }
        }));

        // Generates with the current per-grammar settings without opening the view (used by tests and automation).
        context.subscriptions.push(commands.registerCommand("antlr.parserGeneration.generate",
            async (uri?: unknown) => {
                const document = uri instanceof Uri
                    ? await workspace.openTextDocument(uri)
                    : window.activeTextEditor?.document;
                if (document && FrontendUtils.isGrammarFile(document)) {
                    await this.parserGenerationProvider.generateForDocument(document);
                }
            }));

        // Opens the conversion panel for a legacy ANTLR v2/v3 grammar (.g, .g2 or .g3).
        context.subscriptions.push(commands.registerCommand("antlr.convertToAntlrNg", async (uri?: unknown) => {
            let sourceUri: Uri | undefined;
            if (uri instanceof Uri) {
                sourceUri = uri;
            } else {
                const activeUri = window.activeTextEditor?.document.uri;
                if (activeUri && ExtensionHost.isLegacyGrammarUri(activeUri)) {
                    sourceUri = activeUri;
                } else if (activeUri && path.extname(activeUri.fsPath).toLowerCase() === ".g4") {
                    void window.showInformationMessage(
                        "antlr-ng (.g4) grammars already use the target syntax. Export to other notations will be "
                        + "available separately.",
                    );

                    return;
                } else {
                    const selection = await window.showOpenDialog({
                        canSelectMany: false,
                        filters: { "ANTLR Grammar": ["g", "g2", "g3"] },
                        openLabel: "Convert To antlr-ng",
                    });
                    sourceUri = selection?.[0];
                }
            }

            if (!sourceUri) {
                return;
            }

            if (!ExtensionHost.isLegacyGrammarUri(sourceUri)) {
                void window.showInformationMessage("Convert To antlr-ng supports .g, .g2 and .g3 grammar files.");

                return;
            }

            await this.grammarConversionActions.convert(sourceUri);
        }));

        context.subscriptions.push(commands.registerCommand("antlr.conversion.write", () => {
            return this.grammarConversionActions.write();
        }));

        context.subscriptions.push(commands.registerCommand("antlr.conversion.showDiff", () => {
            return this.grammarConversionActions.showDiff();
        }));

        context.subscriptions.push(commands.registerCommand("antlr.conversion.clear", () => {
            this.grammarConversionActions.clear();
        }));

        context.subscriptions.push(commands.registerCommand("antlr.conversion.revealReportEntry",
            (sourceUri?: unknown, line?: unknown): Promise<void> | undefined => {
                if (typeof sourceUri === "string" && typeof line === "number") {
                    return this.grammarConversionActions.revealReportEntry(sourceUri, line);
                }

                return undefined;
            }));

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

        context.subscriptions.push(commands.registerCommand("antlr.revealGrammarRange",
            (range?: IRange, improvement?: boolean): Promise<void> | undefined => {
                const editor = window.activeTextEditor;
                if (editor && range) {
                    return this.navigationHighlighter.highlight(editor, range, improvement === true);
                }

                return undefined;
            }));
    }

    private registerEventHandlers(context: ExtensionContext): void {
        context.subscriptions.push(this.service.onDidChangeDiagnostics((event) => {
            this.applyDiagnostics(event.uri, event.diagnostics);
        }));

        context.subscriptions.push(this.service.onDidChangeAnalysis((event) => {
            // Diagnostics are already published via onDidChangeDiagnostics. Model-dependent UI is refreshed
            // only when the deferred model phase finished.
            if (event.phase === "diagnostics") {
                return;
            }

            const document = workspace.textDocuments.find((candidate) => {
                return candidate.uri.toString() === event.uri;
            });
            if (document) {
                const editor = this.findEditor(document);
                if (editor) {
                    this.diagramProvider.update(editor);
                }

                this.codeLensProvider.refresh();
                this.updateTreeProviders(document);
                void this.validateImprovementMarker(event.uri);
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
                const antlrPath = path.join(path.dirname(document.fileName), ".antlr");
                ATNGraphProvider.addStatesForGrammar(antlrPath, document.fileName);
                this.restoreWebviews(document.uri);
            }
        }));

        context.subscriptions.push(workspace.onDidCloseTextDocument((document: TextDocument) => {
            if (FrontendUtils.isGrammarFile(document)) {
                this.closeWebviews(document.uri);
                this.parserGenerationProvider.documentClosed(document.uri);
                this.precedenceAssistantProvider.documentClosed(document.uri);
                this.service.didClose({ uri: document.uri.toString() });
                this.diagnosticCollection.set(document.uri, []);
            }
        }));

        context.subscriptions.push(workspace.onDidChangeTextDocument((event: TextDocumentChangeEvent) => {
            if (event.contentChanges.length > 0 && FrontendUtils.isGrammarFile(event.document)) {
                this.service.didChange({ uri: event.document.uri.toString(), version: event.document.version }, [
                    { text: event.document.getText() },
                ]);
            }
        }));

        context.subscriptions.push(workspace.onDidSaveTextDocument((document: TextDocument) => {
            if (this.debugParsingProvider.updateOnGrammarSave && FrontendUtils.isGrammarFile(document)) {
                void this.autoUpdateFromSavedGrammar(document.uri);
            }
        }));

        context.subscriptions.push(this.debugInputProvider.onDidChangeInput(() => {
            if (this.debugParsingProvider.updateOnInputChange) {
                this.startAutoDebugRun();
            }
        }));

        context.subscriptions.push(debug.onDidStartDebugSession((session) => {
            if (session.type === "antlr-debug") {
                this.activeAntlrDebugSession = true;
                this.lastDebugConfiguration = { ...session.configuration };
                this.lastDebugWorkspaceFolder = session.workspaceFolder;
            }
        }));
        context.subscriptions.push(debug.onDidTerminateDebugSession((session) => {
            if (session.type === "antlr-debug") {
                this.activeAntlrDebugSession = false;
                this.parseTreeProvider.setLoading(false);
            }
        }));

        context.subscriptions.push(debug.onDidChangeActiveStackItem((item) => {
            if (item && "frameId" in item && item.session.type === "antlr-debug") {
                this.parseTreeProvider.highlightStackFrame(item.frameId);
            }
        }));

        context.subscriptions.push(window.onDidChangeTextEditorSelection((event: TextEditorSelectionChangeEvent) => {
            if (FrontendUtils.isGrammarFile(event.textEditor.document)) {
                this.diagramProvider.update(event.textEditor);
                this.atnGraphProvider.update(event.textEditor, false);
                this.actionsProvider.update(event.textEditor);
                this.precedenceAssistantProvider.updateForEditor(event.textEditor);
                if (event.kind === TextEditorSelectionChangeKind.Command) {
                    void this.highlightOutlineSelection(event);
                }
            }
        }));

        context.subscriptions.push(window.onDidChangeActiveTextEditor((textEditor: TextEditor | undefined) => {
            if (textEditor) {
                void FrontendUtils.updateVsCodeContext(this.service, textEditor.document);
                this.updateTreeProviders(textEditor.document);
                this.parserGenerationProvider.updateForEditor(textEditor);
                this.precedenceAssistantProvider.updateForEditor(textEditor);
                if (FrontendUtils.isGrammarFile(textEditor.document)) {
                    this.restoreWebviews(textEditor.document.uri);
                }
            }
        }));

        context.subscriptions.push(workspace.onDidChangeConfiguration((event: ConfigurationChangeEvent) => {
            if (event.affectsConfiguration("antlr4")) {
                const level = workspace.getConfiguration("antlr4").get<LogLevel>("log") ?? "none";
                Log.updateLogLevel(level);
            }

            if (event.affectsConfiguration("antlr4.analysis")) {
                this.applyAnalysisSettings();
            }

            if (event.affectsConfiguration("antlr4.referencesCodeLens")
                || event.affectsConfiguration("antlr4.improvementsCodeLens")
                || event.affectsConfiguration("antlr4.leftRecursionPredicatesCodeLens")) {
                this.codeLensProvider.refresh();
            }
        }));
    }

    private hasActiveAntlrDebugSession(): boolean {
        return this.activeAntlrDebugSession;
    }

    private async autoUpdateFromSavedGrammar(uri: Uri): Promise<void> {
        const sessionGrammar = this.parseTreeProvider.sessionGrammar;
        if (!sessionGrammar || !this.parseTreeProvider.hasOpenParseTree || this.hasActiveAntlrDebugSession()) {
            return;
        }

        if (uri.toString() !== sessionGrammar.toString()) {
            try {
                const dependencies = await this.service.getDependencies(sessionGrammar.toString());
                if (!dependencies.includes(uri.toString()) || this.hasActiveAntlrDebugSession()
                    || this.parseTreeProvider.sessionGrammar?.toString() !== sessionGrammar.toString()) {
                    return;
                }
            } catch {
                return;
            }
        }

        this.startAutoDebugRun();
    }

    private startAutoDebugRun(): void {
        const configuration = this.lastDebugConfiguration;
        if (!configuration || this.hasActiveAntlrDebugSession() || !this.parseTreeProvider.hasOpenParseTree
            || this.debugInputProvider.currentInput.length === 0) {
            return;
        }

        this.activeAntlrDebugSession = true;
        this.parseTreeProvider.setLoading(true);
        const autoConfiguration: DebugConfiguration = { ...configuration, autoRefresh: true };
        void debug.startDebugging(this.lastDebugWorkspaceFolder, autoConfiguration, {
            suppressDebugView: true,
            suppressDebugToolbar: true,
            suppressDebugStatusbar: true,
            suppressSaveBeforeStart: true,
        }).then((started) => {
            if (!started) {
                this.activeAntlrDebugSession = false;
                this.parseTreeProvider.setLoading(false);
            }
        }, () => {
            this.activeAntlrDebugSession = false;
            this.parseTreeProvider.setLoading(false);
        });
    }

    private applyAnalysisSettings(): void {
        const configuration = workspace.getConfiguration("antlr4.analysis");
        this.service.configure({
            diagnosticsDebounce: configuration.get<number>("diagnosticsDebounce",
                AnalysisScheduler.diagnosticsDebounce),
            modelDebounce: configuration.get<number>("modelDebounce", AnalysisScheduler.defaultDebounce),
        });
    }

    private async ruleAtCursor(textEditor: TextEditor): Promise<IRuleAtPosition | undefined> {
        const caret = textEditor.selection.active;

        return this.service.getRuleAtPosition(textEditor.document.uri.toString(),
            { line: caret.line, character: caret.character });
    }

    private async showRailroadDiagram(textEditor: TextEditor, fullList: boolean): Promise<void> {
        if (!fullList) {
            const ruleAtPosition = await this.ruleAtCursor(textEditor);
            this.diagramProvider.setRule(ruleAtPosition?.name, ruleAtPosition?.index);
        }

        this.diagramProvider.showWebview(textEditor.document.uri, {
            title: "RRD: " + path.basename(textEditor.document.fileName),
            fullList,
        });
    }

    private async showATNGraph(textEditor: TextEditor): Promise<void> {
        const ruleAtPosition = await this.ruleAtCursor(textEditor);
        this.atnGraphProvider.setRule(ruleAtPosition?.name, ruleAtPosition?.index);
        this.atnGraphProvider.showWebview(textEditor.document.uri, {
            title: "ATN: " + path.basename(textEditor.document.fileName),
        });
    }

    private async showSentenceGeneration(textEditor: TextEditor): Promise<void> {
        const ruleAtPosition = await this.ruleAtCursor(textEditor);

        this.sentenceGenerationProvider.setRule(ruleAtPosition?.name);
        this.sentenceGenerationProvider.showWebview(textEditor.document.uri, {
            title: "Sentences: " + path.basename(textEditor.document.uri.fsPath),
        });
    }

    private async showPrecedenceAssistant(args?: { uri?: string; position?: IPosition; }): Promise<void> {
        let document: TextDocument | undefined;
        const requestedUri = args?.uri;
        if (requestedUri) {
            const uri = Uri.parse(requestedUri);
            document = workspace.textDocuments.find((candidate) => {
                return candidate.uri.toString() === uri.toString();
            });
            document ??= await workspace.openTextDocument(uri);
            if (window.activeTextEditor?.document !== document) {
                await window.showTextDocument(document, ViewColumn.Active, false);
            }
        } else {
            document = window.activeTextEditor?.document;
        }

        if (!document || !FrontendUtils.isGrammarFile(document)) {
            void window.showInformationMessage("Open a grammar file to edit its precedence table.");

            return;
        }

        const position = args?.position ?? window.activeTextEditor?.selection.active ?? { line: 0, character: 0 };
        await this.precedenceAssistantProvider.showForDocument(document, position);
    }

    /**
     * Restores the webviews that were open for the given grammar before.
     *
     * @param uri The URI of the grammar document.
     */
    private restoreWebviews(uri: Uri): void {
        this.diagramProvider.restoreWebview(uri);
        this.atnGraphProvider.restoreWebview(uri);
        this.sentenceGenerationProvider.restoreWebview(uri);
    }

    /**
     * Closes all webviews for the given grammar while keeping them remembered for a later restore.
     *
     * @param uri The URI of the grammar document.
     */
    private closeWebviews(uri: Uri): void {
        this.diagramProvider.closeWebview(uri);
        this.atnGraphProvider.closeWebview(uri);
        this.sentenceGenerationProvider.closeWebview(uri);
        this.parseTreeProvider.closeWebview(uri);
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
     * Generates parser files for the given grammar with the given settings.
     *
     * @param uri The URI of the grammar document to generate.
     * @param settings The parser generation settings to use.
     */
    private async generateGrammar(uri: Uri, settings: IParserGenerationSettings): Promise<void> {
        const document = await workspace.openTextDocument(uri);
        const basePath = path.dirname(document.fileName);
        let outputDir = settings.outputDir.trim();
        if (!outputDir) {
            outputDir = basePath;
        } else if (!path.isAbsolute(outputDir)) {
            outputDir = path.join(basePath, outputDir);
        }

        try {
            fs.ensureDirSync(outputDir);
        } catch (error) {
            const message = "Cannot create output folder: "
                + (error instanceof Error ? error.message : String(error));
            void window.showErrorMessage(message);
            throw new Error(message, { cause: error });
        }

        const options: IGenerationOptions = {
            baseDir: basePath,
            libDir: settings.importDir.trim(),
            outputDir,
            listeners: settings.listeners,
            visitors: settings.visitors,
            language: settings.language.trim(),
            package: settings.package.trim(),
        };

        this.progress.startAnimation();
        try {
            await this.service.generate(document.uri.toString(), options);
            if (window.activeTextEditor?.document.fileName === document.fileName) {
                this.atnGraphProvider.update(window.activeTextEditor, true);
            }
            this.updateTreeProviders(document);
        } catch (reason: unknown) {
            Log.error([reason]);
            void window.showErrorMessage("Parser generation failed: "
                + (reason instanceof Error ? reason.message : String(reason)));
            this.processOpenGrammarDiagnostics();
            throw reason instanceof Error ? reason : new Error(String(reason));
        } finally {
            this.progress.stopAnimation();
        }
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

    /** Refreshes the improvement code lenses and view and revalidates the navigation marker. */
    private refreshImprovements(): void {
        this.codeLensProvider.refresh();
        const document = window.activeTextEditor?.document;
        this.improvementsProvider.refresh(document);
        if (document) {
            void this.validateImprovementMarker(document.uri.toString());
        }
    }

    /**
     * Removes the navigation marker if the improvement it points to is no longer reported.
     *
     * @param uri The URI of the grammar whose improvements changed.
     */
    private async validateImprovementMarker(uri: string): Promise<void> {
        if (this.navigationHighlighter.improvementMarkerUri !== uri) {
            return;
        }

        const improvements = this.dismissedImprovements.filter(Uri.parse(uri),
            await this.service.getImprovements(uri));
        this.navigationHighlighter.clearIfImprovementMissing(improvements);
    }

    /**
     * Applies the navigation marker when the selection change was caused by activating an entry in the Outline view.
     * The Outline view is a built-in view without a command hook, but it selects the range of the activated symbol.
     *
     * @param event The selection change event.
     */
    private async highlightOutlineSelection(event: TextEditorSelectionChangeEvent): Promise<void> {
        if (event.selections.length !== 1) {
            return;
        }

        const selection = event.selections[0];
        const symbols = await this.service.getDocumentSymbols(event.textEditor.document.uri.toString());
        const matchesSymbol = symbols.some((symbol) => {
            if (!symbol.definition) {
                return false;
            }

            const range = symbol.definition.range;
            if (selection.start.line !== range.start.line
                || selection.start.character !== range.start.character) {
                return false;
            }

            return selection.isEmpty
                || (selection.end.line === range.end.line && selection.end.character === range.end.character);
        });
        if (!matchesSymbol || !event.textEditor.selection.isEqual(selection)) {
            return;
        }

        await this.navigationHighlighter.highlight(event.textEditor, {
            start: { line: selection.start.line, character: selection.start.character },
            end: { line: selection.end.line, character: selection.end.character },
        });
    }

    private updateTreeProviders(document: TextDocument | undefined): void {
        this.improvementsProvider.refresh(document);
        this.importsProvider.refresh(document);
        this.channelsProvider.refresh(document);
        this.modesProvider.refresh(document);
        this.actionsProvider.refresh(document);
    }
}
