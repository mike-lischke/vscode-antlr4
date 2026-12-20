/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ParserRuleContext } from "antlr4ng";

import type {
    ICombineGrammarRequest, IExtractRulesToGrammarRequest, IRefactoringResult, ISplitGrammarRequest, ITextEdit,
    IWorkspaceEdit,
} from "../api/types.js";
import { GrammarSyntaxParser, grammarRules, grammarTokens } from "../syntax/GrammarSyntaxParser.js";
import { GrammarSyntaxHelpers } from "./GrammarSyntaxHelpers.js";
import type { IOffsetEdit, IRefactoringContext, IRefactoringFileLoader } from "./RefactoringTypes.js";

interface ICommentAttachment {
    leading: string[];
    trailing: string[];
    following: string[];
}

interface ICommentToken {
    start: number;
    end: number;
    text: string;
}

interface IElementWhitespace {
    leading: string;
    trailing: string;
}

interface IOptionEntry {
    name: string;
    value: string;
    raw: string;
    comments: ICommentAttachment;
}

interface INameEntry {
    name: string;
    comments: ICommentAttachment;
}

interface IActionEntry {
    scope: string;
    name: string;
    block: string;
    raw: string;
    explicitScope: boolean;
    context: ParserRuleContext;
    comments: ICommentAttachment;
    leadingRaw: string;
    trailingRaw: string;
}

interface IImportEntry {
    reference: string;
    isPath: boolean;
    display: string;
}

interface IRuleEntry {
    name: string;
    lexer: boolean;
    fragment: boolean;
    spec: ParserRuleContext;
    text: string;
}

interface IModeEntry {
    name: string;
    context: ParserRuleContext;
    rules: IRuleEntry[];
}

interface IGrammarSections {
    kind: "parser" | "lexer" | "combined";
    name: string;
    declarationSemicolon: number;
    declarationContext?: ParserRuleContext;
    headerComments: string[];
    headerRaw: string;
    preambleComments: string[];
    preambleContext?: ParserRuleContext;
    preambleRaw: string;
    elementWhitespace: Map<ParserRuleContext, IElementWhitespace>;
    attachments: Map<ParserRuleContext, ICommentAttachment>;
    optionsContexts: ParserRuleContext[];
    options: IOptionEntry[];
    tokens: string[];
    channels: string[];
    tokenEntries: INameEntry[];
    channelEntries: INameEntry[];
    actions: IActionEntry[];
    imports: IImportEntry[];
    importContexts: ParserRuleContext[];
    rules: IRuleEntry[];
    tokensContext?: ParserRuleContext;
    channelsContext?: ParserRuleContext;
    modes: IModeEntry[];
}

interface IImportedGrammar {
    uri: string;
    context: IRefactoringContext;
    sections: IGrammarSections;
}

interface IImportCollectionResult {
    imports: IImportedGrammar[];
    reason?: string;
}

interface ISplitParts {
    name: string;
    generatedRules: string[];
    literalNames: Map<string, string>;
}

const literalPunctuationNames: Record<string, string> = {
    "+": "PLUS",
    "-": "MINUS",
    "*": "STAR",
    "/": "SLASH",
    "%": "PERCENT",
    "=": "EQUALS",
    "!": "BANG",
    "?": "QUESTION",
    ".": "DOT",
    ",": "COMMA",
    ":": "COLON",
    ";": "SEMI",
    "|": "PIPE",
    "^": "CARET",
    "&": "AMPERSAND",
    "~": "TILDE",
    "<": "LT",
    ">": "GT",
    "(": "LPAREN",
    ")": "RPAREN",
    "[": "LBRACK",
    "]": "RBRACK",
    "{": "LBRACE",
    "}": "RBRACE",
    "'": "SQUOTE",
    "\"": "DQUOTE",
    "\\": "BACKSLASH",
    "#": "HASH",
    "@": "AT",
    "$": "DOLLAR",
    "_": "UNDERSCORE",
    " ": "SPACE",
};

const escapeNames: Record<string, string> = {
    "n": "NEWLINE",
    "r": "CR",
    "t": "TAB",
    "b": "BACKSPACE",
    "f": "FORM_FEED",
    "\\": "BACKSLASH",
    "'": "SQUOTE",
    "\"": "DQUOTE",
    "0": "NUL",
};

/** Implements refactorings that split, combine and merge complete grammars. */
export class GrammarCompositionRefactoring {
    /**
     * Splits a combined grammar into a lexer and a parser grammar.
     *
     * @param context The refactoring context of the combined grammar.
     * @param request The split request.
     * @param loader Access to additional grammar files.
     *
     * @returns The multi-file workspace edit or a refusal reason.
     */
    public static applySplit(context: IRefactoringContext, request: ISplitGrammarRequest,
        loader?: IRefactoringFileLoader): IRefactoringResult {
        const sections = GrammarCompositionRefactoring.parseSections(context);
        if (sections.kind !== "combined") {
            return { reason: "Only a combined grammar can be split into a lexer and a parser grammar." };
        }

        if (sections.imports.length > 0) {
            return { reason: "Inline the grammar imports before splitting the grammar." };
        }

        const ending = GrammarSyntaxHelpers.lineEnding(context.text);
        const grammarName = sections.name;
        let lexerName = request.lexerName ?? `${grammarName}Lexer`;
        let parserName = request.parserName ?? `${grammarName}Parser`;
        const nameError = GrammarCompositionRefactoring.validateGrammarNames(lexerName, parserName);
        if (nameError) {
            return { reason: nameError };
        }

        const directory = path.dirname(fileURLToPath(context.uri));
        const reservedNames = new Set<string>();
        lexerName = GrammarCompositionRefactoring.uniqueGrammarName(lexerName, directory, loader, reservedNames);
        parserName = GrammarCompositionRefactoring.uniqueGrammarName(parserName, directory, loader, reservedNames);
        const lexerUri = pathToFileURL(path.join(directory, `${lexerName}.g4`)).toString();
        const parserUri = pathToFileURL(path.join(directory, `${parserName}.g4`)).toString();

        const parts = GrammarCompositionRefactoring.splitLiteralParts(context, sections, request);
        if (parts.reason) {
            return { reason: parts.reason };
        }

        const lexerRules = sections.rules.filter((rule) => {
            return rule.lexer;
        });
        const parserRules = sections.rules.filter((rule) => {
            return !rule.lexer;
        });
        const generatedRules = parts.generatedRules;
        const literalNames = parts.literalNames;

        const lexerOptions = sections.options.filter((option) => {
            return option.name !== "superClass" && option.name !== "TokenLabelType"
                && option.name !== "tokenVocab";
        });
        const parserOptions: IOptionEntry[] = [{
            name: "tokenVocab",
            value: lexerName,
            raw: "",
            comments: GrammarCompositionRefactoring.emptyAttachment(),
        }];
        for (const option of sections.options) {
            if (option.name !== "tokenVocab" && option.name !== "caseInsensitive") {
                parserOptions.push(option);
            }
        }

        const lexerActions = sections.actions.filter((action) => {
            return action.explicitScope && action.scope === "lexer";
        });
        const parserActions = sections.actions.filter((action) => {
            return !action.explicitScope || action.scope !== "lexer";
        });
        const firstOptionsContext = sections.optionsContexts.length > 0
            ? sections.optionsContexts[0]
            : undefined;
        const lastOptionsContext = sections.optionsContexts.length > 0
            ? sections.optionsContexts[sections.optionsContexts.length - 1]
            : undefined;
        const rawOptionsLeading = firstOptionsContext
            ? sections.elementWhitespace.get(firstOptionsContext)?.leading ?? ""
            : "";
        const optionsTrailing = lastOptionsContext
            ? sections.elementWhitespace.get(lastOptionsContext)?.trailing ?? ""
            : "";

        // A preamble before shared prequel constructs belongs to the lexer part, while one before a parser rule or
        // action stays with the parser. When moved to the lexer, strip it from the first construct so it is not
        // duplicated in the lexer or copied to the parser.
        const lexerPreamble = GrammarCompositionRefactoring.lexerOwnsPreamble(sections);
        const splitLeading = (target: ParserRuleContext | undefined, rawLeading: string,
            fallback: string): string => {
            if (!target || !lexerPreamble) {
                return rawLeading;
            }

            const leading = GrammarCompositionRefactoring.stripPreambleLeading(sections, target, rawLeading);

            return leading !== rawLeading && leading.length === 0 ? fallback : leading;
        };
        const splitChunk = (target: ParserRuleContext, core: string, fallback: string): string => {
            const whitespace = sections.elementWhitespace.get(target);
            const leading = splitLeading(target, whitespace?.leading ?? "", fallback);

            return `${leading}${core}${whitespace?.trailing ?? ""}`;
        };
        const optionsPart = (options: IOptionEntry[], fallback: string): string => {
            const rendered = GrammarCompositionRefactoring.renderOptions(options, ending);
            if (rendered.length === 0) {
                return "";
            }

            const leading = splitLeading(firstOptionsContext, rawOptionsLeading, fallback);

            return `${leading}${rendered}${optionsTrailing || ending}`;
        };
        const tokensPart = (): string => {
            if (!sections.tokensContext) {
                return "";
            }

            return splitChunk(sections.tokensContext,
                GrammarSyntaxHelpers.contextText(context.text, sections.tokensContext), "");
        };
        const channelsPart = (): string => {
            if (!sections.channelsContext) {
                return "";
            }

            return splitChunk(sections.channelsContext,
                GrammarSyntaxHelpers.contextText(context.text, sections.channelsContext), "");
        };
        const generatedSegment = generatedRules.length > 0
            ? `${ending}${generatedRules.join(ending)}${ending}`
            : "";

        const lexerDeclaration = GrammarCompositionRefactoring.declarationText(sections,
            `lexer grammar ${lexerName};`, ending) + (lexerPreamble ? sections.preambleRaw : "");
        const lexerParts = [
            lexerDeclaration,
            optionsPart(lexerOptions, ""),
            tokensPart(),
            channelsPart(),
            ...lexerActions.map((action) => {
                return splitChunk(action.context, action.raw, "");
            }),
            generatedSegment,
            ...lexerRules.map((rule) => {
                return splitChunk(rule.spec, rule.text, "");
            }),
            ...sections.modes.map((mode) => {
                return splitChunk(mode.context, GrammarCompositionRefactoring.modeText(context.text, mode), "");
            }),
        ];
        const parserPreamble = parserRules.length > 0
            ? GrammarCompositionRefactoring.extractParserPreamble(context, sections, parserRules[0])
            : undefined;
        const parserRuleTexts = parserRules.map((rule, index) => {
            const core = GrammarCompositionRefactoring.rewriteRuleLiterals(context.text, rule, literalNames);
            if (index === 0 && parserPreamble) {
                const whitespace = sections.elementWhitespace.get(rule.spec);
                let leading = parserPreamble.remainingLeading;
                if (leading.length > 0 && !leading.startsWith("\n") && !leading.startsWith("\r")) {
                    leading = ending + leading;
                }

                return `${leading}${core}${whitespace?.trailing ?? ""}`;
            }

            return splitChunk(rule.spec, core, ending);
        });
        const parserParts = [
            GrammarCompositionRefactoring.declarationText(sections, `parser grammar ${parserName};`, ending),
            parserPreamble?.preamble ?? "",
            optionsPart(parserOptions, parserPreamble ? "" : ending),
            ...parserActions.map((action) => {
                return splitChunk(action.context, action.raw, ending);
            }),
            ...parserRuleTexts,
        ];

        const edit: IWorkspaceEdit = {
            changes: {},
            creates: {
                [lexerUri]: GrammarCompositionRefactoring.assembleRaw(lexerParts),
                [parserUri]: GrammarCompositionRefactoring.assembleRaw(parserParts),
            },
        };

        return { edit };
    }

    /**
     * Combines a lexer grammar and a parser grammar into a combined grammar.
     *
     * @param context The refactoring context of the parser or lexer grammar.
     * @param request The combine request.
     * @param loader Access to additional grammar files.
     *
     * @returns The multi-file workspace edit or a refusal reason.
     */
    public static applyCombine(context: IRefactoringContext, request: ICombineGrammarRequest,
        loader?: IRefactoringFileLoader): IRefactoringResult {
        if (!loader) {
            return { reason: "The grammar files needed to combine the grammars are not available." };
        }

        const source = GrammarCompositionRefactoring.parseSections(context);
        if (source.kind === "combined") {
            return { reason: "The grammar is already a combined grammar." };
        }

        let parserContext: IRefactoringContext;
        let lexerContext: IRefactoringContext;
        if (request.parserUri !== undefined) {
            const parserText = loader.read(request.parserUri);
            const parsed = parserText !== undefined
                ? GrammarCompositionRefactoring.parseGrammar(request.parserUri, parserText)
                : undefined;
            if (!parsed) {
                return { reason: "The parser grammar could not be read." };
            }

            parserContext = parsed;
        } else if (source.kind === "parser") {
            parserContext = context;
        } else {
            return { reason: "Open the parser grammar or specify the parser grammar file." };
        }

        const parser = GrammarCompositionRefactoring.parseSections(parserContext);
        if (parser.kind !== "parser") {
            return { reason: "The selected parser file is not a parser grammar." };
        }

        if (request.lexerUri !== undefined) {
            const lexerText = loader.read(request.lexerUri);
            const parsed = lexerText !== undefined
                ? GrammarCompositionRefactoring.parseGrammar(request.lexerUri, lexerText)
                : undefined;
            if (!parsed) {
                return { reason: "The lexer grammar could not be read." };
            }

            lexerContext = parsed;
        } else if (source.kind === "lexer") {
            lexerContext = context;
        } else {
            const vocabName = GrammarCompositionRefactoring.optionValue(parser.options, "tokenVocab");
            if (!vocabName) {
                return { reason: "The parser grammar has no tokenVocab option. Specify the lexer grammar." };
            }

            const lexerUri = loader.resolveGrammar(parserContext.uri, vocabName.replace(/^['"]|['"]$/g, ""), false);
            if (!lexerUri) {
                return { reason: `Cannot find the lexer grammar '${vocabName}'.` };
            }

            const lexerText = loader.read(lexerUri);
            const parsed = lexerText !== undefined
                ? GrammarCompositionRefactoring.parseGrammar(lexerUri, lexerText)
                : undefined;
            if (!parsed) {
                return { reason: `The lexer grammar '${vocabName}' could not be read.` };
            }

            lexerContext = parsed;
        }

        const lexer = GrammarCompositionRefactoring.parseSections(lexerContext);
        if (lexer.kind !== "lexer") {
            return { reason: "The selected lexer file is not a lexer grammar." };
        }

        if (parser.imports.length > 0 || lexer.imports.length > 0) {
            return { reason: "Inline the grammar imports before combining the grammars." };
        }

        if (lexer.modes.length > 0) {
            return { reason: "The lexer grammar defines modes, which cannot be combined into a combined grammar." };
        }

        if (lexer.channels.length > 0 || parser.channels.length > 0) {
            return { reason: "Custom channels are not supported in combined grammars." };
        }

        const baseCombinedName = request.name ?? GrammarCompositionRefactoring.combinedGrammarName(parser.name,
            lexer.name);
        if (!GrammarCompositionRefactoring.isGrammarName(baseCombinedName)) {
            return { reason: `'${baseCombinedName}' is not a valid grammar name.` };
        }

        const parserDirectory = path.dirname(fileURLToPath(parserContext.uri));
        const combinedName = GrammarCompositionRefactoring.uniqueGrammarName(baseCombinedName, parserDirectory,
            loader, new Set<string>());

        const mergedOptions = GrammarCompositionRefactoring.mergeOptions(parser.options, lexer.options);
        if (mergedOptions.reason) {
            return { reason: mergedOptions.reason };
        }

        const tokens = GrammarCompositionRefactoring.mergeNameEntries(lexer.tokenEntries, parser.tokenEntries);
        const channels = GrammarCompositionRefactoring.mergeNameEntries(lexer.channelEntries, parser.channelEntries);
        const actions = GrammarCompositionRefactoring.combineActions(parser.actions, lexer.actions);
        const ending = GrammarSyntaxHelpers.lineEnding(parserContext.text);
        const optionsWhitespace = GrammarCompositionRefactoring.primaryWhitespace(lexer, parser,
            lexer.optionsContexts, parser.optionsContexts);
        const optionsBody = [
            GrammarCompositionRefactoring.renderOptions(mergedOptions.options, ending),
            ...mergedOptions.orphanComments,
        ].filter((part) => {
            return part.length > 0;
        }).join(ending);
        const optionsPart = optionsBody.length > 0
            ? `${optionsWhitespace.leading}${optionsBody}${optionsWhitespace.trailing || ending}`
            : "";
        const tokensWhitespace = GrammarCompositionRefactoring.primaryWhitespace(lexer, parser,
            lexer.tokensContext ? [lexer.tokensContext] : [], parser.tokensContext ? [parser.tokensContext] : []);
        let tokensBody: string;
        if (parser.tokenEntries.length === 0 && lexer.tokensContext) {
            tokensBody = GrammarSyntaxHelpers.contextText(lexerContext.text, lexer.tokensContext);
        } else if (lexer.tokenEntries.length === 0 && parser.tokensContext) {
            tokensBody = GrammarSyntaxHelpers.contextText(parserContext.text, parser.tokensContext);
        } else {
            tokensBody = GrammarCompositionRefactoring.renderNameSection("tokens", tokens, ending);
        }

        const tokensPart = tokensBody.length > 0
            ? `${tokensWhitespace.leading}${tokensBody}${tokensWhitespace.trailing || ending}`
            : "";
        const channelsWhitespace = GrammarCompositionRefactoring.primaryWhitespace(lexer, parser,
            lexer.channelsContext ? [lexer.channelsContext] : [],
            parser.channelsContext ? [parser.channelsContext] : []);
        let channelsBody: string;
        if (parser.channelEntries.length === 0 && lexer.channelsContext) {
            channelsBody = GrammarSyntaxHelpers.contextText(lexerContext.text, lexer.channelsContext);
        } else if (lexer.channelEntries.length === 0 && parser.channelsContext) {
            channelsBody = GrammarSyntaxHelpers.contextText(parserContext.text, parser.channelsContext);
        } else {
            channelsBody = GrammarCompositionRefactoring.renderNameSection("channels", channels, ending);
        }

        const channelsPart = channelsBody.length > 0
            ? `${channelsWhitespace.leading}${channelsBody}${channelsWhitespace.trailing || ending}`
            : "";
        const parserRuleParts = parser.rules.map((rule, index) => {
            const prefix = index === 0 ? parser.preambleRaw : "";

            return prefix + GrammarCompositionRefactoring.combineElementChunk(parser, rule.spec, rule.text);
        });
        if (parser.rules.length === 0 && parser.preambleRaw.length > 0) {
            parserRuleParts.push(parser.preambleRaw);
        }

        const parts = [
            GrammarCompositionRefactoring.combinedDeclarationText(parser, lexer, `grammar ${combinedName};`, ending),
            optionsPart,
            tokensPart,
            channelsPart,
            ...actions.map((action) => {
                let leading = action.leadingRaw;
                if (parser.preambleContext === action.context) {
                    leading = GrammarCompositionRefactoring.stripPreambleLeading(parser, action.context, leading);
                } else if (lexer.preambleContext === action.context) {
                    leading = GrammarCompositionRefactoring.stripPreambleLeading(lexer, action.context, leading);
                }

                return `${leading}${action.raw}${action.trailingRaw}`;
            }),
            ...lexer.rules.map((rule) => {
                return GrammarCompositionRefactoring.combineElementChunk(lexer, rule.spec, rule.text);
            }),
            ...parserRuleParts,
        ];
        const combinedText = GrammarCompositionRefactoring.assembleRaw(parts);
        const outputUri = pathToFileURL(path.join(parserDirectory, `${combinedName}.g4`)).toString();
        const edit: IWorkspaceEdit = {
            changes: {},
            creates: {
                [outputUri]: combinedText,
            },
        };

        const result: IRefactoringResult = { edit };
        if (mergedOptions.warnings.length > 0) {
            result.warnings = mergedOptions.warnings;
        }

        return result;
    }

    /**
     * Inlines all imports of a grammar recursively.
     *
     * @param context The refactoring context of the importing grammar.
     * @param loader Access to imported grammar files.
     *
     * @returns The workspace edit or a refusal reason.
     */
    public static applyInlineImports(context: IRefactoringContext,
        loader?: IRefactoringFileLoader): IRefactoringResult {
        if (!loader) {
            return { reason: "The grammar files needed to inline the imports are not available." };
        }

        const rootSections = GrammarCompositionRefactoring.parseSections(context);
        if (rootSections.imports.length === 0) {
            return { reason: "The grammar has no imports to inline." };
        }

        const rootDefaultScope = rootSections.kind === "lexer" ? "lexer" : "parser";
        const collected = GrammarCompositionRefactoring.collectImportedGrammars(context, rootSections, loader);
        if (collected.reason) {
            return { reason: collected.reason };
        }

        const imports = collected.imports;
        const ending = GrammarSyntaxHelpers.lineEnding(context.text);
        const rootRuleNames = new Set<string>();
        for (const rule of rootSections.rules) {
            rootRuleNames.add(rule.name);
        }

        for (const mode of rootSections.modes) {
            for (const rule of mode.rules) {
                rootRuleNames.add(rule.name);
            }
        }

        const addedTokens: string[] = [];
        const tokens = [...rootSections.tokens];
        const channels = [...rootSections.channels];
        for (const imported of imports) {
            for (const token of imported.sections.tokens) {
                if (!tokens.includes(token)) {
                    tokens.push(token);
                    addedTokens.push(token);
                }
            }

            for (const channel of imported.sections.channels) {
                if (!channels.includes(channel)) {
                    channels.push(channel);
                }
            }
        }

        const actionMap = new Map<string, IActionEntry>();
        for (const action of rootSections.actions) {
            actionMap.set(GrammarCompositionRefactoring.actionKey(action), { ...action });
        }

        const newActions: IActionEntry[] = [];
        for (const imported of imports) {
            for (const action of imported.sections.actions) {
                const effectiveAction: IActionEntry = {
                    ...action,
                    scope: action.explicitScope ? action.scope : rootDefaultScope,
                };
                const key = GrammarCompositionRefactoring.actionKey(effectiveAction);
                const existing = actionMap.get(key);
                if (existing) {
                    existing.block = GrammarCompositionRefactoring.mergeActionBlocks([existing.block, action.block]);
                } else {
                    const added: IActionEntry = {
                        ...action,
                        scope: effectiveAction.scope,
                    };
                    actionMap.set(key, added);
                    newActions.push(added);
                }
            }
        }

        const modeMap = new Map<string, { name: string; context?: ParserRuleContext; rules: IRuleEntry[] }>();
        for (const mode of rootSections.modes) {
            modeMap.set(mode.name, { name: mode.name, context: mode.context, rules: [] });
        }

        const newModes: Array<{ name: string; rules: IRuleEntry[] }> = [];
        const addedRules: IRuleEntry[] = [];
        for (const imported of imports) {
            for (const mode of imported.sections.modes) {
                let target = modeMap.get(mode.name);
                if (!target) {
                    target = { name: mode.name, rules: [] };
                    modeMap.set(mode.name, target);
                    newModes.push(target);
                }

                for (const rule of mode.rules) {
                    if (!rootRuleNames.has(rule.name)) {
                        rootRuleNames.add(rule.name);
                        target.rules.push(rule);
                    }
                }
            }

            for (const rule of imported.sections.rules) {
                if (!rootRuleNames.has(rule.name)) {
                    rootRuleNames.add(rule.name);
                    addedRules.push(rule);
                }
            }
        }

        const edits: IOffsetEdit[] = [];
        for (const importContext of rootSections.importContexts) {
            edits.push(GrammarCompositionRefactoring.lineRemovalEdit(context.text, importContext));
        }

        if (rootSections.tokensContext) {
            if (addedTokens.length > 0) {
                edits.push({
                    start: GrammarSyntaxHelpers.startOffset(rootSections.tokensContext),
                    end: GrammarSyntaxHelpers.endOffset(rootSections.tokensContext),
                    newText: GrammarCompositionRefactoring.renderTokens(tokens),
                });
            }
        } else if (tokens.length > 0) {
            GrammarCompositionRefactoring.addInsert(edits, rootSections.declarationSemicolon,
                GrammarCompositionRefactoring.prequelInsertion(context.text, rootSections.declarationSemicolon,
                    [GrammarCompositionRefactoring.renderTokens(tokens)], ending));
        }

        if (rootSections.channelsContext) {
            if (channels.length > rootSections.channels.length) {
                edits.push({
                    start: GrammarSyntaxHelpers.startOffset(rootSections.channelsContext),
                    end: GrammarSyntaxHelpers.endOffset(rootSections.channelsContext),
                    newText: GrammarCompositionRefactoring.renderChannels(channels),
                });
            }
        } else if (channels.length > 0) {
            GrammarCompositionRefactoring.addInsert(edits, rootSections.declarationSemicolon,
                GrammarCompositionRefactoring.prequelInsertion(context.text, rootSections.declarationSemicolon,
                    [GrammarCompositionRefactoring.renderChannels(channels)], ending));
        }

        const newPrequelParts: string[] = [];
        for (const action of newActions) {
            newPrequelParts.push(action.raw);
        }

        if (newPrequelParts.length > 0) {
            GrammarCompositionRefactoring.addInsert(edits, rootSections.declarationSemicolon,
                GrammarCompositionRefactoring.prequelInsertion(context.text, rootSections.declarationSemicolon,
                    newPrequelParts, ending));
        }

        for (const action of rootSections.actions) {
            const merged = actionMap.get(GrammarCompositionRefactoring.actionKey(action));
            if (merged && merged.block !== action.block) {
                const blockContext = GrammarSyntaxHelpers.childContext(action.context, grammarRules.RULE_actionBlock);
                if (blockContext) {
                    edits.push({
                        start: GrammarSyntaxHelpers.startOffset(blockContext),
                        end: GrammarSyntaxHelpers.endOffset(blockContext),
                        newText: merged.block,
                    });
                }
            }
        }

        if (addedRules.length > 0) {
            const ruleTexts = addedRules.map((rule) => {
                return rule.text;
            });
            if (rootSections.rules.length > 0) {
                const lastRule = rootSections.rules[rootSections.rules.length - 1];
                const offset = GrammarSyntaxHelpers.endOffset(lastRule.spec);
                GrammarCompositionRefactoring.addInsert(edits, offset,
                    `${ending}${ending}${ruleTexts.join(`${ending}${ending}`)}`);
            } else if (rootSections.modes.length > 0) {
                const offset = GrammarSyntaxHelpers.startOffset(rootSections.modes[0].context);
                const insertion = `${ruleTexts.join(`${ending}${ending}`)}${ending}${ending}`;
                GrammarCompositionRefactoring.addInsert(edits, offset, insertion);
            } else {
                const insertion = GrammarCompositionRefactoring.appendText(context.text,
                    ruleTexts.join(`${ending}${ending}`), ending);
                GrammarCompositionRefactoring.addInsert(edits, context.text.length, insertion);
            }
        }

        for (const mode of rootSections.modes) {
            const target = modeMap.get(mode.name);
            if (target && target.rules.length > 0) {
                const ruleTexts = target.rules.map((rule) => {
                    return rule.text;
                });
                GrammarCompositionRefactoring.addInsert(edits, GrammarSyntaxHelpers.endOffset(mode.context),
                    `${ending}${ending}${ruleTexts.join(`${ending}${ending}`)}`);
            }
        }

        const appendedModes: string[] = [];
        for (const mode of newModes) {
            if (mode.rules.length === 0) {
                continue;
            }

            const ruleTexts = mode.rules.map((rule) => {
                return rule.text;
            });
            appendedModes.push(`mode ${mode.name};${ending}${ruleTexts.join(`${ending}${ending}`)}`);
        }

        if (appendedModes.length > 0) {
            const modeText = appendedModes.join(`${ending}${ending}`);
            if (rootSections.modes.length > 0) {
                const lastExistingMode = rootSections.modes[rootSections.modes.length - 1];
                GrammarCompositionRefactoring.addInsert(edits, GrammarSyntaxHelpers.endOffset(lastExistingMode.context),
                    `${ending}${ending}${modeText}`);
            } else {
                const insertion = GrammarCompositionRefactoring.appendText(context.text, modeText, ending);
                GrammarCompositionRefactoring.addInsert(edits, context.text.length, insertion);
            }
        }

        return { edit: GrammarCompositionRefactoring.buildWorkspaceEdit(context, edits) };
    }

    /**
     * Moves selected rules into a new imported grammar.
     *
     * @param context The refactoring context of the source grammar.
     * @param request The extraction request.
     * @param loader Access to grammar files.
     *
     * @returns The multi-file workspace edit or a refusal reason.
     */
    public static applyExtractRules(context: IRefactoringContext, request: IExtractRulesToGrammarRequest,
        loader?: IRefactoringFileLoader): IRefactoringResult {
        if (request.rules.length === 0) {
            return { reason: "Select at least one rule to move." };
        }

        const sections = GrammarCompositionRefactoring.parseSections(context);
        const ruleByName = new Map<string, IRuleEntry>();
        for (const rule of sections.rules) {
            ruleByName.set(rule.name, rule);
        }

        const selected: IRuleEntry[] = [];
        const seen = new Set<string>();
        for (const name of request.rules) {
            if (seen.has(name)) {
                continue;
            }

            seen.add(name);
            const rule = ruleByName.get(name);
            if (!rule) {
                let inMode = false;
                for (const mode of sections.modes) {
                    if (mode.rules.some((candidate) => {
                        return candidate.name === name;
                    })) {
                        inMode = true;
                        break;
                    }
                }

                if (inMode) {
                    return { reason: `Rule '${name}' is defined in a lexer mode and cannot be moved.` };
                }

                return { reason: `Rule '${name}' is not defined in this grammar.` };
            }

            selected.push(rule);
        }

        const hasParserRules = selected.some((rule) => {
            return !rule.lexer;
        });
        const hasLexerRules = selected.some((rule) => {
            return rule.lexer;
        });
        let targetType: "parser" | "lexer" | "combined";
        if (hasParserRules && hasLexerRules) {
            targetType = "combined";
        } else if (hasParserRules) {
            targetType = "parser";
        } else {
            targetType = "lexer";
        }

        if (request.grammarType === undefined && targetType === "parser" && sections.kind === "combined") {
            const usesLiterals = selected.some((rule) => {
                return GrammarCompositionRefactoring.ruleReferences(rule).literals.length > 0;
            });
            if (usesLiterals) {
                targetType = "combined";
            }
        }

        if (request.grammarType !== undefined && request.grammarType !== targetType) {
            return { reason: `The selected rules require a ${targetType} grammar.` };
        }

        if (sections.kind === "parser" && targetType !== "parser") {
            return { reason: "A parser grammar can only import parser grammars." };
        }

        if (sections.kind === "lexer" && targetType !== "lexer") {
            return { reason: "A lexer grammar can only import lexer grammars." };
        }

        const grammarName = request.grammarName;
        if (!GrammarCompositionRefactoring.isGrammarName(grammarName)) {
            return { reason: `'${grammarName}' is not a valid grammar name.` };
        }

        if (grammarName === sections.name) {
            return { reason: "The new grammar must have a different name than the source grammar." };
        }

        if (sections.kind === "combined" && (grammarName === `${sections.name}Lexer`
            || grammarName === `${sections.name}Parser`)) {
            return { reason: `A combined grammar cannot import '${grammarName}' because the name clashes.` };
        }

        const directory = path.dirname(fileURLToPath(context.uri));
        const targetUri = pathToFileURL(path.join(directory, `${grammarName}.g4`)).toString();
        if (loader?.exists(targetUri)) {
            return { reason: `A file named '${grammarName}.g4' already exists.` };
        }

        const selectedNames = new Set(selected.map((rule) => {
            return rule.name;
        }));

        for (const rule of selected) {
            const references = GrammarCompositionRefactoring.ruleReferences(rule);
            for (const reference of references.parser) {
                if (!selectedNames.has(reference)) {
                    return {
                        reason: `Rule '${rule.name}' references rule '${reference}', which is not part of the `
                            + "selection.",
                    };
                }
            }

            if (rule.lexer) {
                for (const reference of references.lexer) {
                    if (!selectedNames.has(reference)) {
                        return {
                            reason: `Lexer rule '${rule.name}' references rule '${reference}', which is not part `
                                + "of the selection.",
                        };
                    }
                }
            }

            if (!rule.lexer && targetType === "parser" && sections.kind === "combined"
                && references.literals.length > 0) {
                return {
                    reason: `Rule '${rule.name}' uses string literal tokens and cannot be moved to a parser `
                        + "grammar.",
                };
            }
        }

        const selectedOrder = sections.rules.filter((rule) => {
            return selectedNames.has(rule.name);
        });
        const ending = GrammarSyntaxHelpers.lineEnding(context.text);
        const declaration = targetType === "parser"
            ? `parser grammar ${grammarName};`
            : targetType === "lexer"
                ? `lexer grammar ${grammarName};`
                : `grammar ${grammarName};`;
        const targetRules = selectedOrder.map((rule) => {
            return rule.text;
        });
        const targetOptions: IOptionEntry[] = [];
        const caseInsensitive = GrammarCompositionRefactoring.optionValue(sections.options, "caseInsensitive");
        if (caseInsensitive !== undefined && targetType !== "parser") {
            targetOptions.push({
                name: "caseInsensitive",
                value: caseInsensitive,
                raw: "",
                comments: GrammarCompositionRefactoring.emptyAttachment(),
            });
        }

        const targetParts = [
            declaration,
            GrammarCompositionRefactoring.renderOptions(targetOptions, ending),
            ...targetRules,
        ];
        const targetText = GrammarCompositionRefactoring.renderGrammar(targetParts, ending);

        const edits: IOffsetEdit[] = [];
        for (const rule of selectedOrder) {
            edits.push(GrammarCompositionRefactoring.lineRemovalEdit(context.text, rule.spec));
        }

        if (sections.importContexts.length > 0) {
            const importContext = sections.importContexts[0];
            const semicolon = GrammarSyntaxHelpers.terminalNode(importContext, grammarTokens.SEMI);
            if (semicolon) {
                edits.push({
                    start: semicolon.symbol.start,
                    end: semicolon.symbol.stop + 1,
                    newText: `, ${grammarName};`,
                });
            } else {
                edits.push(GrammarCompositionRefactoring.lineRemovalEdit(context.text, importContext));
                GrammarCompositionRefactoring.addInsert(edits, sections.declarationSemicolon,
                    GrammarCompositionRefactoring.importInsertion(context.text, sections.declarationSemicolon,
                        grammarName, ending));
            }
        } else {
            GrammarCompositionRefactoring.addInsert(edits, sections.declarationSemicolon,
                GrammarCompositionRefactoring.importInsertion(context.text, sections.declarationSemicolon,
                    grammarName, ending));
        }

        const edit = GrammarCompositionRefactoring.buildWorkspaceEdit(context, edits);
        edit.creates = { [targetUri]: targetText };

        return { edit };
    }

    private static parseGrammar(uri: string, text: string): IRefactoringContext | undefined {
        try {
            const syntax = new GrammarSyntaxParser();
            syntax.setText(text);

            return { uri, text, syntax, tree: syntax.parse() };
        } catch {
            return undefined;
        }
    }

    private static parseSections(context: IRefactoringContext): IGrammarSections {
        const { tree, text } = context;
        const grammarDecl = GrammarSyntaxHelpers.childContext(tree, grammarRules.RULE_grammarDecl);
        const grammarType = grammarDecl
            ? GrammarSyntaxHelpers.childContext(grammarDecl, grammarRules.RULE_grammarType)
            : undefined;
        let kind: "parser" | "lexer" | "combined" = "combined";
        if (grammarType) {
            if (GrammarSyntaxHelpers.terminalNode(grammarType, grammarTokens.LEXER)) {
                kind = "lexer";
            } else if (GrammarSyntaxHelpers.terminalNode(grammarType, grammarTokens.PARSER)) {
                kind = "parser";
            }
        }

        let name = "";
        if (grammarDecl) {
            const identifier = GrammarSyntaxHelpers.childContext(grammarDecl, grammarRules.RULE_identifier);
            if (identifier) {
                name = GrammarSyntaxHelpers.identifierText(identifier);
            }
        }

        const declarationSemicolon = grammarDecl
            ? GrammarSyntaxHelpers.terminalNode(grammarDecl, grammarTokens.SEMI)?.symbol.stop ?? -1
            : -1;
        const sections: IGrammarSections = {
            kind,
            name,
            declarationSemicolon: declarationSemicolon >= 0 ? declarationSemicolon + 1 : 0,
            declarationContext: grammarDecl,
            headerComments: [],
            headerRaw: "",
            preambleComments: [],
            preambleRaw: "",
            elementWhitespace: new Map(),
            attachments: new Map(),
            optionsContexts: [],
            options: [],
            tokens: [],
            channels: [],
            tokenEntries: [],
            channelEntries: [],
            actions: [],
            imports: [],
            importContexts: [],
            rules: [],
            modes: [],
        };

        const comments = GrammarCompositionRefactoring.collectComments(context);
        const prequelContexts: ParserRuleContext[] = [];
        const defaultScope = kind === "lexer" ? "lexer" : "parser";
        const prequels = GrammarSyntaxHelpers.childContexts(tree, grammarRules.RULE_prequelConstruct);
        for (const prequel of prequels) {
            const child = prequel.children[0];
            if (!(child instanceof ParserRuleContext)) {
                continue;
            }

            prequelContexts.push(child);
            switch (child.ruleIndex) {
                case grammarRules.RULE_optionsSpec: {
                    sections.optionsContexts.push(child);
                    sections.options.push(...GrammarCompositionRefactoring.parseOptions(text, child, comments));
                    break;
                }

                case grammarRules.RULE_delegateGrammars: {
                    sections.importContexts.push(child);
                    sections.imports.push(...GrammarCompositionRefactoring.parseImports(text, child));
                    break;
                }

                case grammarRules.RULE_tokensSpec: {
                    sections.tokensContext ??= child;
                    const entries = GrammarCompositionRefactoring.parseNameEntries(child, text, comments);
                    sections.tokenEntries.push(...entries);
                    sections.tokens.push(...entries.map((entry) => {
                        return entry.name;
                    }));
                    break;
                }

                case grammarRules.RULE_channelsSpec: {
                    sections.channelsContext ??= child;
                    const entries = GrammarCompositionRefactoring.parseNameEntries(child, text, comments);
                    sections.channelEntries.push(...entries);
                    sections.channels.push(...entries.map((entry) => {
                        return entry.name;
                    }));
                    break;
                }

                case grammarRules.RULE_action_: {
                    const action = GrammarCompositionRefactoring.parseAction(text, child, defaultScope);
                    if (action) {
                        sections.actions.push(action);
                    }

                    break;
                }

                default:
                    break;
            }
        }

        const rulesContext = GrammarSyntaxHelpers.childContext(tree, grammarRules.RULE_rules);
        if (rulesContext) {
            for (const ruleSpec of GrammarSyntaxHelpers.childContexts(rulesContext, grammarRules.RULE_ruleSpec)) {
                const rule = GrammarCompositionRefactoring.parseRule(text, ruleSpec);
                if (rule) {
                    sections.rules.push(rule);
                }
            }
        }

        for (const modeContext of GrammarSyntaxHelpers.childContexts(tree, grammarRules.RULE_modeSpec)) {
            const identifier = GrammarSyntaxHelpers.childContext(modeContext, grammarRules.RULE_identifier);
            const modeRules: IRuleEntry[] = [];
            for (const ruleSpec of GrammarSyntaxHelpers.childContexts(modeContext,
                grammarRules.RULE_lexerRuleSpec)) {
                const rule = GrammarCompositionRefactoring.parseRule(text, ruleSpec);
                if (rule) {
                    modeRules.push(rule);
                }
            }

            sections.modes.push({
                name: identifier ? GrammarSyntaxHelpers.identifierText(identifier) : "",
                context: modeContext,
                rules: modeRules,
            });
        }

        const elements: Array<{ context: ParserRuleContext; start: number; end: number; }> = [];
        if (grammarDecl) {
            elements.push({
                context: grammarDecl,
                start: GrammarSyntaxHelpers.startOffset(grammarDecl),
                end: GrammarSyntaxHelpers.endOffset(grammarDecl),
            });
        }

        for (const prequelContext of prequelContexts) {
            elements.push({
                context: prequelContext,
                start: GrammarSyntaxHelpers.startOffset(prequelContext),
                end: GrammarSyntaxHelpers.endOffset(prequelContext),
            });
        }

        for (const rule of sections.rules) {
            elements.push({
                context: rule.spec,
                start: GrammarSyntaxHelpers.startOffset(rule.spec),
                end: GrammarSyntaxHelpers.endOffset(rule.spec),
            });
        }

        for (const mode of sections.modes) {
            elements.push({
                context: mode.context,
                start: GrammarSyntaxHelpers.startOffset(mode.context),
                end: GrammarSyntaxHelpers.endOffset(mode.context),
            });
        }

        const sortedElements = [...elements].sort((left, right) => {
            return left.start - right.start;
        });
        const leadingTexts: string[] = [];
        const trailingTexts: string[] = [];
        if (sortedElements.length > 0) {
            leadingTexts[0] = text.substring(0, sortedElements[0].start);
            for (let i = 0; i < sortedElements.length; i++) {
                const current = sortedElements[i];
                if (i === sortedElements.length - 1) {
                    trailingTexts[i] = text.substring(current.end);
                } else {
                    const next = sortedElements[i + 1];
                    const newline = text.indexOf("\n", current.end);
                    const afterLine = newline < 0 ? text.length : newline + 1;
                    if (next.start < afterLine) {
                        trailingTexts[i] = "";
                        leadingTexts[i + 1] = text.substring(current.end, next.start);
                    } else {
                        trailingTexts[i] = text.substring(current.end, afterLine);
                        leadingTexts[i + 1] = text.substring(afterLine, next.start);
                    }
                }
            }
        }
        sections.headerRaw = leadingTexts.length > 0 ? leadingTexts[0] : text;

        let commentsForAttachment = comments;
        if (grammarDecl) {
            const declarationStart = GrammarSyntaxHelpers.startOffset(grammarDecl);
            const declarationEnd = GrammarSyntaxHelpers.endOffset(grammarDecl);
            const nextElement = sortedElements.find((element) => {
                return element.context !== grammarDecl && element.start > declarationStart;
            });
            if (nextElement) {
                const gapComments = comments.filter((comment) => {
                    return comment.start >= declarationEnd && comment.end <= nextElement.start;
                });
                const blocks = GrammarCompositionRefactoring.commentBlocks(text, gapComments);
                const preambleBlocks: Array<{ start: number; end: number; }> = [];
                let lastPreambleBlock = -1;
                blocks.forEach((block, index) => {
                    const nextStart = index + 1 < blocks.length ? blocks[index + 1].start : nextElement.start;
                    if (GrammarCompositionRefactoring.hasBlankLine(text, block.end, nextStart)) {
                        sections.preambleComments.push(block.text);
                        preambleBlocks.push(block);
                        lastPreambleBlock = index;
                    }
                });
                if (preambleBlocks.length > 0) {
                    commentsForAttachment = comments.filter((comment) => {
                        return !preambleBlocks.some((block) => {
                            return comment.start >= block.start && comment.end <= block.end;
                        });
                    });

                    const declarationLineEnd = text.indexOf("\n", declarationEnd);
                    const declarationLineAfter = declarationLineEnd < 0 ? text.length : declarationLineEnd + 1;
                    let preambleEnd = nextElement.start;
                    if (lastPreambleBlock < blocks.length - 1) {
                        const newline = text.indexOf("\n", blocks[lastPreambleBlock].end);
                        preambleEnd = newline < 0 ? text.length : newline + 1;
                    }

                    if (declarationLineAfter <= nextElement.start) {
                        sections.preambleRaw = text.substring(declarationLineAfter,
                            Math.min(preambleEnd, nextElement.start));
                        sections.preambleContext = nextElement.context;
                    }
                }
            }
        }

        sortedElements.forEach((element, index) => {
            sections.elementWhitespace.set(element.context, {
                leading: element.context === grammarDecl ? "" : leadingTexts[index] ?? "",
                trailing: trailingTexts[index] ?? "",
            });
        });

        const attached = GrammarCompositionRefactoring.attachComments(text, elements, commentsForAttachment);
        sections.headerComments = attached.header;
        sections.attachments = attached.attachments;
        for (const action of sections.actions) {
            action.comments = GrammarCompositionRefactoring.cloneAttachment(
                attached.attachments.get(action.context) ?? GrammarCompositionRefactoring.emptyAttachment(),
            );
            const whitespace = sections.elementWhitespace.get(action.context);
            action.leadingRaw = whitespace?.leading ?? "";
            action.trailingRaw = whitespace?.trailing ?? "";
        }

        return sections;
    }

    private static parseOptions(text: string, spec: ParserRuleContext, comments: ICommentToken[]): IOptionEntry[] {
        const result: IOptionEntry[] = [];
        const optionContexts = GrammarSyntaxHelpers.childContexts(spec, grammarRules.RULE_option);
        const specStart = GrammarSyntaxHelpers.startOffset(spec);
        const specEnd = GrammarSyntaxHelpers.endOffset(spec);
        const localComments = comments.filter((comment) => {
            return comment.start >= specStart && comment.end <= specEnd;
        });
        const elements = optionContexts.map((option) => {
            return {
                context: option,
                start: GrammarSyntaxHelpers.startOffset(option),
                end: GrammarSyntaxHelpers.endOffset(option),
            };
        });
        const attached = GrammarCompositionRefactoring.attachComments(text, elements, localComments);
        optionContexts.forEach((option, index) => {
            const identifier = GrammarSyntaxHelpers.childContext(option, grammarRules.RULE_identifier);
            const value = GrammarSyntaxHelpers.childContext(option, grammarRules.RULE_optionValue);
            if (identifier && value) {
                const attachment = GrammarCompositionRefactoring.cloneAttachment(
                    attached.attachments.get(option) ?? GrammarCompositionRefactoring.emptyAttachment(),
                );
                if (index === 0) {
                    attachment.leading.unshift(...attached.header);
                }

                result.push({
                    name: GrammarSyntaxHelpers.identifierText(identifier),
                    value: GrammarSyntaxHelpers.contextText(text, value).trim(),
                    raw: GrammarSyntaxHelpers.contextText(text, option).trim(),
                    comments: attachment,
                });
            }
        });

        return result;
    }

    private static parseImports(text: string, delegateGrammars: ParserRuleContext): IImportEntry[] {
        const result: IImportEntry[] = [];
        const delegates = GrammarSyntaxHelpers.childContexts(delegateGrammars, grammarRules.RULE_delegateGrammar);
        for (const delegate of delegates) {
            const literal = GrammarSyntaxHelpers.terminalNode(delegate, grammarTokens.STRING_LITERAL);
            if (literal) {
                const raw = literal.symbol.text ?? "";
                const decoded = GrammarCompositionRefactoring.unquoteStringLiteral(raw);
                result.push({
                    reference: decoded,
                    isPath: true,
                    display: decoded,
                });

                continue;
            }

            const identifiers = GrammarSyntaxHelpers.childContexts(delegate, grammarRules.RULE_identifier);
            if (identifiers.length > 0) {
                const identifier = identifiers[identifiers.length - 1];
                const name = GrammarSyntaxHelpers.identifierText(identifier);
                result.push({
                    reference: name,
                    isPath: false,
                    display: name,
                });
            }
        }

        return result;
    }

    private static parseNameEntries(context: ParserRuleContext, text: string,
        comments: ICommentToken[]): INameEntry[] {
        const result: INameEntry[] = [];
        const idList = GrammarSyntaxHelpers.childContext(context, grammarRules.RULE_idList);
        if (!idList) {
            return result;
        }

        const identifiers = GrammarSyntaxHelpers.childContexts(idList, grammarRules.RULE_identifier);
        const specStart = GrammarSyntaxHelpers.startOffset(context);
        const specEnd = GrammarSyntaxHelpers.endOffset(context);
        const localComments = comments.filter((comment) => {
            return comment.start >= specStart && comment.end <= specEnd;
        });
        const elements = identifiers.map((identifier) => {
            return {
                context: identifier,
                start: GrammarSyntaxHelpers.startOffset(identifier),
                end: GrammarSyntaxHelpers.endOffset(identifier),
            };
        });
        const attached = GrammarCompositionRefactoring.attachComments(text, elements, localComments);
        identifiers.forEach((identifier, index) => {
            const attachment = GrammarCompositionRefactoring.cloneAttachment(
                attached.attachments.get(identifier) ?? GrammarCompositionRefactoring.emptyAttachment(),
            );
            if (index === 0) {
                attachment.leading.unshift(...attached.header);
            }

            result.push({
                name: GrammarSyntaxHelpers.identifierText(identifier),
                comments: attachment,
            });
        });

        return result;
    }

    private static parseAction(text: string, actionContext: ParserRuleContext, defaultScope: string):
        IActionEntry | undefined {
        const blockContext = GrammarSyntaxHelpers.childContext(actionContext, grammarRules.RULE_actionBlock);
        const nameContext = GrammarSyntaxHelpers.childContext(actionContext, grammarRules.RULE_identifier);
        if (!blockContext || !nameContext) {
            return undefined;
        }

        const colon = GrammarSyntaxHelpers.terminalNode(actionContext, grammarTokens.COLONCOLON);
        const scopeContext = GrammarSyntaxHelpers.childContext(actionContext, grammarRules.RULE_actionScopeName);
        const explicitScope = colon !== undefined && scopeContext !== undefined;
        let scope = defaultScope;
        if (colon && scopeContext) {
            scope = GrammarSyntaxHelpers.contextText(text, scopeContext).trim();
        }

        return {
            scope,
            name: GrammarSyntaxHelpers.identifierText(nameContext),
            block: GrammarSyntaxHelpers.contextText(text, blockContext),
            raw: GrammarSyntaxHelpers.contextText(text, actionContext),
            explicitScope,
            context: actionContext,
            comments: GrammarCompositionRefactoring.emptyAttachment(),
            leadingRaw: "",
            trailingRaw: "",
        };
    }

    private static parseRule(text: string, spec: ParserRuleContext): IRuleEntry | undefined {
        if (spec.ruleIndex === grammarRules.RULE_ruleSpec) {
            const child = GrammarSyntaxHelpers.childContext(spec, grammarRules.RULE_parserRuleSpec)
                ?? GrammarSyntaxHelpers.childContext(spec, grammarRules.RULE_lexerRuleSpec);
            if (!child) {
                return undefined;
            }

            spec = child;
        }

        const lexer = spec.ruleIndex === grammarRules.RULE_lexerRuleSpec;
        const terminals = GrammarSyntaxHelpers.collectTerminals(spec);
        const nameToken = terminals.find((terminal) => {
            return terminal.symbol.type === (lexer ? grammarTokens.TOKEN_REF : grammarTokens.RULE_REF);
        });
        if (!nameToken) {
            return undefined;
        }

        return {
            name: nameToken.symbol.text ?? "",
            lexer,
            fragment: lexer && GrammarSyntaxHelpers.terminalNode(spec, grammarTokens.FRAGMENT) !== undefined,
            spec,
            text: GrammarSyntaxHelpers.contextText(text, spec),
        };
    }

    private static splitLiteralParts(context: IRefactoringContext, sections: IGrammarSections,
        request: ISplitGrammarRequest): ISplitParts & { reason?: string; } {
        const usedNames = new Set<string>();
        for (const token of sections.tokens) {
            usedNames.add(token);
        }

        for (const rule of sections.rules) {
            if (rule.lexer) {
                usedNames.add(rule.name);
            }
        }

        for (const mode of sections.modes) {
            for (const rule of mode.rules) {
                usedNames.add(rule.name);
            }
        }

        const aliases = GrammarCompositionRefactoring.literalAliases(context.text, sections);
        const parserRules = sections.rules.filter((rule) => {
            return !rule.lexer;
        });
        const literalNames = new Map<string, string>();
        const generatedRules: string[] = [];
        const overrides = request.literalTokenNames ?? {};
        let literalIndex = 0;
        for (const rule of parserRules) {
            const terminals = GrammarSyntaxHelpers.collectTerminals(rule.spec);
            for (const terminal of terminals) {
                if (terminal.symbol.type !== grammarTokens.STRING_LITERAL) {
                    continue;
                }

                const literal = terminal.symbol.text ?? "";
                if (literalNames.has(literal)) {
                    continue;
                }

                const existingAlias = aliases.get(literal);
                if (existingAlias !== undefined) {
                    literalNames.set(literal, existingAlias);

                    continue;
                }

                const rawContent = GrammarCompositionRefactoring.unquoteStringLiteral(literal);
                const override = GrammarCompositionRefactoring.literalOverride(overrides, literal, rawContent);
                let name: string;
                if (override !== undefined) {
                    if (!/^[A-Z][A-Za-z0-9_]*$/.test(override)) {
                        return {
                            reason: `'${override}' is not a valid lexer token name for literal ${literal}.`,
                            name: "",
                            generatedRules: [],
                            literalNames: new Map(),
                        };
                    }

                    if (usedNames.has(override)) {
                        return {
                            reason: `The token name '${override}' is already used in the grammar.`,
                            name: "",
                            generatedRules: [],
                            literalNames: new Map(),
                        };
                    }

                    name = override;
                } else {
                    const base = GrammarCompositionRefactoring.derivedTokenName(literal, literalIndex);
                    name = GrammarCompositionRefactoring.uniqueName(base, usedNames);
                }

                usedNames.add(name);
                literalIndex++;
                literalNames.set(literal, name);
                generatedRules.push(`${name} : ${literal};`);
            }
        }

        return { name: sections.name, generatedRules, literalNames };
    }

    private static literalAliases(text: string, sections: IGrammarSections): Map<string, string> {
        const result = new Map<string, string>();
        for (const rule of sections.rules) {
            if (!rule.lexer || rule.fragment) {
                continue;
            }

            const block = GrammarSyntaxHelpers.childContext(rule.spec, grammarRules.RULE_lexerRuleBlock);
            if (!block) {
                continue;
            }

            const body = GrammarSyntaxHelpers.contextText(text, block).trim();
            const match = /^('(?:[^'\\]|\\.)*')\s*(?:(?:\{[^{}]*\})|(?:->[^;]*))?$/.exec(body);
            if (match && !result.has(match[1])) {
                result.set(match[1], rule.name);
            }
        }

        return result;
    }

    private static rewriteRuleLiterals(text: string, rule: IRuleEntry, names: Map<string, string>): string {
        const ruleStart = GrammarSyntaxHelpers.startOffset(rule.spec);
        const terminals = GrammarSyntaxHelpers.collectTerminals(rule.spec).filter((terminal) => {
            return terminal.symbol.type === grammarTokens.STRING_LITERAL;
        });
        if (terminals.length === 0) {
            return rule.text;
        }

        const edits = terminals.map((terminal): IOffsetEdit => {
            const literal = terminal.symbol.text ?? "";

            return {
                start: terminal.symbol.start - ruleStart,
                end: terminal.symbol.stop + 1 - ruleStart,
                newText: names.get(literal) ?? literal,
            };
        }).sort((left, right) => {
            return right.start - left.start;
        });
        let result = rule.text;
        for (const edit of edits) {
            result = result.substring(0, edit.start) + edit.newText + result.substring(edit.end);
        }

        return result;
    }

    private static derivedTokenName(literal: string, fallbackIndex: number): string {
        const content = GrammarCompositionRefactoring.unquoteStringLiteral(literal);
        const parts: string[] = [];
        let index = 0;
        while (index < content.length) {
            const char = content[index];
            if (char === "\\" && index + 1 < content.length) {
                const next = content[index + 1];
                if (next === "u" && index + 5 < content.length) {
                    const hex = content.substring(index + 2, index + 6);
                    const value = Number.parseInt(hex, 16);
                    if (!Number.isNaN(value)) {
                        parts.push(`U${value.toString(16).toUpperCase()}`);
                        index += 6;

                        continue;
                    }
                }

                const escapeName = escapeNames[next];
                if (escapeName) {
                    parts.push(escapeName);
                    index += 2;

                    continue;
                }

                return `T__${fallbackIndex}`;
            }

            if (/[A-Za-z0-9_]/.test(char)) {
                let word = char;
                index++;
                while (index < content.length && /[A-Za-z0-9_]/.test(content[index])) {
                    word += content[index];
                    index++;
                }

                parts.push(word.toUpperCase());

                continue;
            }

            const punctuationName = literalPunctuationNames[char];
            if (!punctuationName) {
                return `T__${fallbackIndex}`;
            }

            parts.push(punctuationName);
            index++;
        }

        if (parts.length === 0) {
            return `T__${fallbackIndex}`;
        }

        let name = parts.join("_");
        if (/^[0-9]/.test(name)) {
            name = `T__${name}`;
        }

        if (!/^[A-Z][A-Z0-9_]*$/.test(name)) {
            return `T__${fallbackIndex}`;
        }

        return name;
    }

    private static uniqueName(base: string, usedNames: Set<string>): string {
        let candidate = base;
        let counter = 2;
        while (usedNames.has(candidate)) {
            candidate = `${base}_${counter}`;
            counter++;
        }

        return candidate;
    }

    private static uniqueGrammarName(base: string, directory: string, loader: IRefactoringFileLoader | undefined,
        reserved: Set<string>): string {
        const conflicts = (candidate: string): boolean => {
            if (reserved.has(candidate.toLowerCase())) {
                return true;
            }

            if (!loader) {
                return false;
            }

            const uri = pathToFileURL(path.join(directory, `${candidate}.g4`)).toString();

            return loader.exists(uri);
        };

        let candidate = base;
        let counter = 2;
        while (conflicts(candidate)) {
            candidate = `${base}_${counter}`;
            counter++;
        }

        reserved.add(candidate.toLowerCase());

        return candidate;
    }

    private static unquoteStringLiteral(literal: string): string {
        if (literal.length >= 2 && literal.startsWith("'") && literal.endsWith("'")) {
            return literal.substring(1, literal.length - 1);
        }

        if (literal.length >= 2 && literal.startsWith("\"") && literal.endsWith("\"")) {
            return literal.substring(1, literal.length - 1);
        }

        return literal;
    }

    private static literalOverride(overrides: Record<string, string>, literal: string,
        rawContent: string): string | undefined {
        if (Object.prototype.hasOwnProperty.call(overrides, literal)) {
            return overrides[literal];
        }

        if (Object.prototype.hasOwnProperty.call(overrides, rawContent)) {
            return overrides[rawContent];
        }

        return undefined;
    }

    private static validateGrammarNames(lexerName: string, parserName: string): string | undefined {
        if (!GrammarCompositionRefactoring.isGrammarName(lexerName)) {
            return `'${lexerName}' is not a valid grammar name.`;
        }

        if (!GrammarCompositionRefactoring.isGrammarName(parserName)) {
            return `'${parserName}' is not a valid grammar name.`;
        }

        return undefined;
    }

    private static isGrammarName(name: string): boolean {
        return /^[A-Za-z][A-Za-z0-9_]*$/.test(name);
    }

    private static combinedGrammarName(parserName: string, lexerName: string): string {
        if (parserName.endsWith("Parser") && parserName.length > "Parser".length) {
            return parserName.substring(0, parserName.length - "Parser".length);
        }

        if (lexerName.endsWith("Lexer") && lexerName.length > "Lexer".length) {
            return lexerName.substring(0, lexerName.length - "Lexer".length);
        }

        return parserName;
    }

    private static optionValue(options: IOptionEntry[], name: string): string | undefined {
        const option = options.find((candidate) => {
            return candidate.name === name;
        });

        return option?.value;
    }

    private static cloneOption(option: IOptionEntry): IOptionEntry {
        return {
            name: option.name,
            value: option.value,
            raw: option.raw,
            comments: GrammarCompositionRefactoring.cloneAttachment(option.comments),
        };
    }

    private static mergeOptions(parserOptions: IOptionEntry[], lexerOptions: IOptionEntry[]): {
        options: IOptionEntry[];
        warnings: string[];
        orphanComments: string[];
        reason?: string;
    } {
        const result: IOptionEntry[] = [];
        const warnings: string[] = [];
        const orphanComments: string[] = [];
        const map = new Map<string, IOptionEntry>();
        for (const option of parserOptions) {
            if (option.name === "tokenVocab") {
                orphanComments.push(...GrammarCompositionRefactoring.flattenAttachmentComments(option.comments));

                continue;
            }

            const copy = GrammarCompositionRefactoring.cloneOption(option);
            map.set(option.name, copy);
            result.push(copy);
        }

        for (const option of lexerOptions) {
            if (option.name === "tokenVocab" || option.name === "contextSuperClass") {
                orphanComments.push(...GrammarCompositionRefactoring.flattenAttachmentComments(option.comments));

                continue;
            }

            if (option.name === "superClass" || option.name === "TokenLabelType") {
                warnings.push(
                    `The lexer option '${option.name}' cannot be preserved in a combined grammar and was omitted.`,
                );
                orphanComments.push(...GrammarCompositionRefactoring.flattenAttachmentComments(option.comments));

                continue;
            }

            const existing = map.get(option.name);
            if (existing) {
                if (existing.value !== option.value) {
                    return {
                        options: [],
                        warnings: [],
                        orphanComments: [],
                        reason: `The parser and lexer grammars define conflicting values for option '${option.name}'.`,
                    };
                }

                existing.comments.following.push(
                    ...GrammarCompositionRefactoring.flattenAttachmentComments(option.comments),
                );

                continue;
            }

            const copy = GrammarCompositionRefactoring.cloneOption(option);
            map.set(option.name, copy);
            result.push(copy);
        }

        return { options: result, warnings, orphanComments };
    }

    private static cloneNameEntry(entry: INameEntry): INameEntry {
        return {
            name: entry.name,
            comments: GrammarCompositionRefactoring.cloneAttachment(entry.comments),
        };
    }

    private static mergeNameEntries(first: INameEntry[], second: INameEntry[]): INameEntry[] {
        const result = first.map((entry) => {
            return GrammarCompositionRefactoring.cloneNameEntry(entry);
        });
        const map = new Map<string, INameEntry>();
        for (const entry of result) {
            map.set(entry.name, entry);
        }

        for (const entry of second) {
            const existing = map.get(entry.name);
            if (existing) {
                existing.comments.following.push(
                    ...GrammarCompositionRefactoring.flattenAttachmentComments(entry.comments),
                );
            } else {
                const copy = GrammarCompositionRefactoring.cloneNameEntry(entry);
                map.set(entry.name, copy);
                result.push(copy);
            }
        }

        return result;
    }

    private static combineActions(parserActions: IActionEntry[], lexerActions: IActionEntry[]): IActionEntry[] {
        const result: IActionEntry[] = [];
        const map = new Map<string, IActionEntry>();
        for (const action of parserActions) {
            const existing = map.get(GrammarCompositionRefactoring.actionKey(action));
            if (existing) {
                existing.block = GrammarCompositionRefactoring.mergeActionBlocks([existing.block, action.block]);
                existing.raw = GrammarCompositionRefactoring.actionText(existing);
                existing.comments.following.push(
                    ...GrammarCompositionRefactoring.flattenAttachmentComments(action.comments),
                );
                existing.trailingRaw += action.leadingRaw + action.trailingRaw;
            } else {
                const copy: IActionEntry = {
                    ...action,
                    comments: GrammarCompositionRefactoring.cloneAttachment(action.comments),
                };
                map.set(GrammarCompositionRefactoring.actionKey(copy), copy);
                result.push(copy);
            }
        }

        for (const action of lexerActions) {
            const normalized: IActionEntry = action.explicitScope
                ? {
                    ...action,
                    comments: GrammarCompositionRefactoring.cloneAttachment(action.comments),
                }
                : {
                    ...action,
                    scope: "lexer",
                    explicitScope: true,
                    raw: action.raw.replace(/^@/, "@lexer::"),
                    comments: GrammarCompositionRefactoring.cloneAttachment(action.comments),
                };
            const key = GrammarCompositionRefactoring.actionKey(normalized);
            const existing = map.get(key);
            if (existing) {
                existing.block = GrammarCompositionRefactoring.mergeActionBlocks([existing.block, normalized.block]);
                existing.raw = GrammarCompositionRefactoring.actionText(existing);
                existing.comments.following.push(
                    ...GrammarCompositionRefactoring.flattenAttachmentComments(normalized.comments),
                );
                existing.trailingRaw += normalized.leadingRaw + normalized.trailingRaw;
            } else {
                const copy: IActionEntry = {
                    ...normalized,
                    comments: GrammarCompositionRefactoring.cloneAttachment(normalized.comments),
                };
                if (!copy.explicitScope) {
                    copy.explicitScope = true;
                }

                map.set(key, copy);
                result.push(copy);
            }
        }

        return result;
    }

    private static actionKey(action: IActionEntry): string {
        return `${action.scope}\u0000${action.name}`;
    }

    private static actionText(action: IActionEntry): string {
        if (!action.explicitScope) {
            return `@${action.name} ${action.block}`;
        }

        return `@${action.scope}::${action.name} ${action.block}`;
    }

    private static mergeActionBlocks(blocks: string[]): string {
        const contents = blocks.map((block) => {
            const trimmed = block.trim();
            if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
                return trimmed.substring(1, trimmed.length - 1);
            }

            return trimmed;
        });

        return `{${contents.join("\n")}}`;
    }

    private static collectImportedGrammars(root: IRefactoringContext, rootSections: IGrammarSections,
        loader: IRefactoringFileLoader): IImportCollectionResult {
        const imports: IImportedGrammar[] = [];
        const expanded = new Set<string>();
        const visiting = new Set<string>([root.uri]);

        const visit = (owner: IRefactoringContext, sections: IGrammarSections): string | undefined => {
            for (const reference of sections.imports) {
                const targetUri = loader.resolveGrammar(owner.uri, reference.reference, reference.isPath);
                if (!targetUri) {
                    return `Cannot resolve imported grammar '${reference.display}'.`;
                }

                if (visiting.has(targetUri) || expanded.has(targetUri)) {
                    continue;
                }

                const targetText = loader.read(targetUri);
                if (targetText === undefined) {
                    return `Cannot read imported grammar '${reference.display}'.`;
                }

                const targetContext = GrammarCompositionRefactoring.parseGrammar(targetUri, targetText);
                if (!targetContext) {
                    return `The imported grammar '${reference.display}' could not be parsed.`;
                }

                const targetSections = GrammarCompositionRefactoring.parseSections(targetContext);
                if (!GrammarCompositionRefactoring.canImport(rootSections.kind, targetSections.kind)) {
                    return `A ${rootSections.kind} grammar cannot import the ${targetSections.kind} grammar `
                        + `'${targetSections.name}'.`;
                }

                if (rootSections.kind === "combined" && (targetSections.name === `${rootSections.name}Lexer`
                    || targetSections.name === `${rootSections.name}Parser`)) {
                    return `The imported grammar '${targetSections.name}' clashes with the combined grammar name.`;
                }

                for (const option of targetSections.options) {
                    const rootValue = GrammarCompositionRefactoring.optionValue(rootSections.options, option.name);
                    if (rootValue === undefined || rootValue !== option.value) {
                        return `The imported grammar '${targetSections.name}' defines option '${option.name}' `
                            + "which differs from the importing grammar.";
                    }
                }

                const imported: IImportedGrammar = {
                    uri: targetUri,
                    context: targetContext,
                    sections: targetSections,
                };
                imports.push(imported);
                expanded.add(targetUri);
                visiting.add(targetUri);
                const nestedReason = visit(targetContext, targetSections);
                visiting.delete(targetUri);
                if (nestedReason) {
                    return nestedReason;
                }
            }

            return undefined;
        };

        const reason = visit(root, rootSections);

        return reason ? { imports: [], reason } : { imports };
    }

    private static canImport(importer: "parser" | "lexer" | "combined",
        imported: "parser" | "lexer" | "combined"): boolean {
        if (importer === "combined") {
            return true;
        }

        return importer === imported;
    }

    private static ruleReferences(rule: IRuleEntry): {
        parser: string[];
        lexer: string[];
        literals: string[];
    } {
        const parser: string[] = [];
        const lexer: string[] = [];
        const literals: string[] = [];
        const terminals = GrammarSyntaxHelpers.collectTerminals(rule.spec);
        let skippedName = false;
        for (const terminal of terminals) {
            const text = terminal.symbol.text ?? "";
            if (!skippedName && text === rule.name) {
                skippedName = true;
                continue;
            }

            if (terminal.symbol.type === grammarTokens.RULE_REF) {
                parser.push(text);
            } else if (terminal.symbol.type === grammarTokens.TOKEN_REF) {
                lexer.push(text);
            } else if (terminal.symbol.type === grammarTokens.STRING_LITERAL) {
                literals.push(text);
            }
        }

        return { parser, lexer, literals };
    }

    private static renderOptions(options: IOptionEntry[], ending: string): string {
        if (options.length === 0) {
            return "";
        }

        const lines: string[] = [];
        for (const option of options) {
            for (const comment of option.comments.leading) {
                lines.push(GrammarCompositionRefactoring.indentComment(comment, "    ", ending));
            }

            const raw = option.raw.length > 0 ? option.raw : `${option.name} = ${option.value}`;
            let line = `    ${raw};`;
            if (option.comments.trailing.length > 0) {
                line += ` ${option.comments.trailing.join(" ")}`;
            }

            lines.push(line);
            for (const comment of option.comments.following) {
                lines.push(GrammarCompositionRefactoring.indentComment(comment, "    ", ending));
            }
        }

        return `options {${ending}${lines.join(ending)}${ending}}`;
    }

    private static renderNameSection(keyword: string, entries: INameEntry[], ending: string): string {
        if (entries.length === 0) {
            return "";
        }

        const hasComments = entries.some((entry) => {
            return entry.comments.leading.length > 0 || entry.comments.trailing.length > 0
                || entry.comments.following.length > 0;
        });
        if (!hasComments) {
            return `${keyword} { ${entries.map((entry) => {
                return entry.name;
            }).join(", ")} }`;
        }

        const lines: string[] = [];
        entries.forEach((entry, index) => {
            for (const comment of entry.comments.leading) {
                lines.push(GrammarCompositionRefactoring.indentComment(comment, "    ", ending));
            }

            const comma = index < entries.length - 1 ? "," : "";
            let line = `    ${entry.name}${comma}`;
            if (entry.comments.trailing.length > 0) {
                line += ` ${entry.comments.trailing.join(" ")}`;
            }

            lines.push(line);
            for (const comment of entry.comments.following) {
                lines.push(GrammarCompositionRefactoring.indentComment(comment, "    ", ending));
            }
        });

        return `${keyword} {${ending}${lines.join(ending)}${ending}}`;
    }

    private static renderTokens(tokens: string[]): string {
        if (tokens.length === 0) {
            return "";
        }

        return `tokens { ${tokens.join(", ")} }`;
    }

    private static renderChannels(channels: string[]): string {
        if (channels.length === 0) {
            return "";
        }

        return `channels { ${channels.join(", ")} }`;
    }

    private static emptyAttachment(): ICommentAttachment {
        return { leading: [], trailing: [], following: [] };
    }

    private static cloneAttachment(attachment: ICommentAttachment): ICommentAttachment {
        return {
            leading: [...attachment.leading],
            trailing: [...attachment.trailing],
            following: [...attachment.following],
        };
    }

    private static flattenAttachmentComments(attachment: ICommentAttachment): string[] {
        return [...attachment.leading, ...attachment.trailing, ...attachment.following];
    }

    private static combineAttachments(attachments: Array<ICommentAttachment | undefined>): ICommentAttachment {
        const result = GrammarCompositionRefactoring.emptyAttachment();
        for (const attachment of attachments) {
            if (attachment) {
                result.leading.push(...attachment.leading);
                result.trailing.push(...attachment.trailing);
                result.following.push(...attachment.following);
            }
        }

        return result;
    }

    private static collectComments(context: IRefactoringContext): ICommentToken[] {
        const commentTypes = new Set([
            grammarTokens.DOC_COMMENT,
            grammarTokens.BLOCK_COMMENT,
            grammarTokens.LINE_COMMENT,
        ]);
        const result: ICommentToken[] = [];
        for (const token of context.syntax.tokens.getTokens()) {
            if (commentTypes.has(token.type) && token.start >= 0 && token.stop >= token.start) {
                result.push({
                    start: token.start,
                    end: token.stop + 1,
                    text: context.text.substring(token.start, token.stop + 1),
                });
            }
        }

        result.sort((left, right) => {
            return left.start - right.start;
        });

        return result;
    }

    private static attachComments(text: string, elements: Array<{
        context: ParserRuleContext;
        start: number;
        end: number;
    }>, comments: ICommentToken[]): { header: string[]; attachments: Map<ParserRuleContext, ICommentAttachment>; } {
        const sorted = [...elements].sort((left, right) => {
            return left.start - right.start;
        });
        const attachments = new Map<ParserRuleContext, ICommentAttachment>();
        for (const element of sorted) {
            attachments.set(element.context, GrammarCompositionRefactoring.emptyAttachment());
        }

        const externalComments = comments.filter((comment) => {
            return !sorted.some((element) => {
                return comment.start >= element.start && comment.end <= element.end;
            });
        });
        const blocks = GrammarCompositionRefactoring.commentBlocks(text, externalComments);
        const header: string[] = [];
        for (const block of blocks) {
            let previous: { context: ParserRuleContext; start: number; end: number; } | undefined;
            let next: { context: ParserRuleContext; start: number; end: number; } | undefined;
            for (const element of sorted) {
                if (element.end <= block.start) {
                    previous = element;
                } else if (element.start >= block.end && !next) {
                    next = element;
                }
            }

            if (!previous) {
                header.push(block.text);
            } else if (GrammarCompositionRefactoring.sameLine(text, previous.end, block.start)) {
                attachments.get(previous.context)!.trailing.push(block.text);
            } else if (next) {
                attachments.get(next.context)!.leading.push(block.text);
            } else {
                attachments.get(previous.context)!.following.push(block.text);
            }
        }

        return { header, attachments };
    }

    private static commentBlocks(text: string, comments: ICommentToken[]): Array<{
        start: number;
        end: number;
        text: string;
    }> {
        const blocks: Array<{ start: number; end: number; text: string; }> = [];
        for (const comment of comments) {
            if (comment.text.trim().length === 0) {
                continue;
            }

            if (blocks.length > 0) {
                const last = blocks[blocks.length - 1];
                const between = text.substring(last.end, comment.start);
                if (between.trim().length === 0
                    && GrammarCompositionRefactoring.isStandaloneComment(text, last.start)
                    && !GrammarCompositionRefactoring.hasBlankLine(text, last.end, comment.start)) {
                    last.end = comment.end;
                    last.text = text.substring(last.start, last.end).trim();

                    continue;
                }
            }

            blocks.push({
                start: comment.start,
                end: comment.end,
                text: comment.text.trim(),
            });
        }

        return blocks;
    }

    private static sameLine(text: string, firstEnd: number, secondStart: number): boolean {
        const between = text.substring(firstEnd, secondStart);

        return !between.includes("\n") && !between.includes("\r");
    }

    private static isStandaloneComment(text: string, commentStart: number): boolean {
        const lineStart = GrammarSyntaxHelpers.lineStartOffset(text, commentStart);

        return text.substring(lineStart, commentStart).trim().length === 0;
    }

    private static hasBlankLine(text: string, firstEnd: number, secondStart: number): boolean {
        const between = text.substring(firstEnd, secondStart).replace(/\r\n?/g, "\n");
        let newlines = 0;
        for (const char of between) {
            if (char === "\n") {
                newlines++;
            }
        }

        return newlines >= 2;
    }

    private static commentedText(body: string, attachment: ICommentAttachment | undefined, ending: string): string {
        if (!attachment) {
            return body;
        }

        const leading = attachment.leading.filter((comment) => {
            return comment.length > 0;
        });
        const following = attachment.following.filter((comment) => {
            return comment.length > 0;
        });
        if (body.trim().length === 0) {
            return [...leading, ...attachment.trailing, ...following].join(ending);
        }

        let bodyText = body.trim();
        if (attachment.trailing.length > 0) {
            bodyText += ` ${attachment.trailing.join(" ")}`;
        }

        return [...leading, bodyText, ...following].join(ending);
    }

    private static indentComment(comment: string, indent: string, ending: string): string {
        return comment.split(/\r?\n/).map((line) => {
            return `${indent}${line}`;
        }).join(ending);
    }

    private static declarationText(sections: IGrammarSections, declaration: string, ending: string): string {
        const whitespace = sections.declarationContext
            ? sections.elementWhitespace.get(sections.declarationContext)
            : undefined;
        const trailing = whitespace && whitespace.trailing.length > 0 ? whitespace.trailing : ending;

        return `${sections.headerRaw}${declaration}${trailing}`;
    }

    private static combinedDeclarationText(parserSections: IGrammarSections, lexerSections: IGrammarSections,
        declaration: string, ending: string): string {
        const parserWhitespace = parserSections.declarationContext
            ? parserSections.elementWhitespace.get(parserSections.declarationContext)
            : undefined;
        const lexerWhitespace = lexerSections.declarationContext
            ? lexerSections.elementWhitespace.get(lexerSections.declarationContext)
            : undefined;

        let result = `${parserSections.headerRaw}${lexerSections.headerRaw}${declaration}`;
        const parserTrailing = parserWhitespace?.trailing ?? "";
        const lexerTrailing = lexerWhitespace?.trailing ?? "";
        result += parserTrailing.length > 0 ? parserTrailing : ending;
        result += lexerTrailing;
        result += lexerSections.preambleRaw;

        return result;
    }

    private static elementChunk(sections: IGrammarSections, context: ParserRuleContext, core: string): string {
        const whitespace = sections.elementWhitespace.get(context);

        return `${whitespace?.leading ?? ""}${core}${whitespace?.trailing ?? ""}`;
    }

    private static lexerOwnsPreamble(sections: IGrammarSections): boolean {
        const context = sections.preambleContext;
        if (!context || sections.preambleRaw.length === 0) {
            return false;
        }

        if (sections.tokensContext === context || sections.channelsContext === context
            || sections.optionsContexts.includes(context)) {
            return true;
        }

        if (sections.modes.some((mode) => {
            return mode.context === context;
        })) {
            return true;
        }

        const action = sections.actions.find((candidate) => {
            return candidate.context === context;
        });
        if (action) {
            return action.explicitScope && action.scope === "lexer";
        }

        const rule = sections.rules.find((candidate) => {
            return candidate.spec === context;
        });

        return rule?.lexer ?? false;
    }

    private static extractParserPreamble(context: IRefactoringContext, sections: IGrammarSections,
        rule: IRuleEntry): { preamble: string; remainingLeading: string; } | undefined {
        const rawLeading = sections.elementWhitespace.get(rule.spec)?.leading ?? "";
        if (rawLeading.trim().length === 0) {
            return undefined;
        }

        const ending = GrammarSyntaxHelpers.lineEnding(context.text);
        const separator = ending + ending + ending;
        let boundary = rawLeading.indexOf(separator);
        while (boundary >= 0) {
            const cut = boundary + ending.length * 2;
            if (rawLeading.substring(0, cut).trim().length > 0) {
                return {
                    preamble: rawLeading.substring(0, cut),
                    remainingLeading: rawLeading.substring(cut),
                };
            }

            boundary = rawLeading.indexOf(separator, boundary + 1);
        }

        // Older combined grammars merged the parser preamble with the first parser rule without the extra blank
        // line. In that case match the leading comment blocks against the shared preamble at the top.
        if (!GrammarCompositionRefactoring.lexerOwnsPreamble(sections)) {
            return undefined;
        }

        const preambleStart = context.text.indexOf(sections.preambleRaw, sections.declarationSemicolon);
        if (preambleStart < 0) {
            return undefined;
        }

        const ruleStart = GrammarSyntaxHelpers.startOffset(rule.spec);
        const leadingStart = ruleStart - rawLeading.length;
        const comments = GrammarCompositionRefactoring.collectComments(context);
        const leadingBlocks = GrammarCompositionRefactoring.commentBlocks(context.text, comments.filter((comment) => {
            return comment.start >= leadingStart && comment.end <= ruleStart;
        }));
        const preambleEnd = preambleStart + sections.preambleRaw.length;
        const preambleBlocks = GrammarCompositionRefactoring.commentBlocks(context.text, comments.filter((comment) => {
            return comment.start >= preambleStart && comment.end <= preambleEnd;
        }));
        if (leadingBlocks.length === 0 || preambleBlocks.length === 0) {
            return undefined;
        }

        const normalize = (value: string): string => {
            return value.trim().replace(/-+/g, "-").replace(/\s+/g, " ");
        };
        let matched = 0;
        while (matched < leadingBlocks.length && matched < preambleBlocks.length
            && normalize(leadingBlocks[matched].text) === normalize(preambleBlocks[matched].text)) {
            matched++;
        }

        if (matched === 0) {
            return undefined;
        }

        const cut = matched < leadingBlocks.length
            ? leadingBlocks[matched].start - leadingStart
            : rawLeading.length;
        const preamble = rawLeading.substring(0, cut);
        if (preamble.trim().length === 0) {
            return undefined;
        }

        return { preamble, remainingLeading: rawLeading.substring(cut) };
    }

    private static stripPreambleLeading(sections: IGrammarSections, context: ParserRuleContext,
        leading: string): string {
        if (sections.preambleContext === context && sections.preambleRaw.length > 0
            && leading.startsWith(sections.preambleRaw)) {
            return leading.substring(sections.preambleRaw.length);
        }

        return leading;
    }

    private static combineElementChunk(sections: IGrammarSections, context: ParserRuleContext, core: string): string {
        const whitespace = sections.elementWhitespace.get(context);
        const leading = GrammarCompositionRefactoring.stripPreambleLeading(sections, context,
            whitespace?.leading ?? "");

        return `${leading}${core}${whitespace?.trailing ?? ""}`;
    }

    private static primaryWhitespace(primary: IGrammarSections, secondary: IGrammarSections,
        primaryContexts: ParserRuleContext[], secondaryContexts: ParserRuleContext[]): IElementWhitespace {
        const primaryFirstContext = primaryContexts.length > 0 ? primaryContexts[0] : undefined;
        const last = primaryContexts.length > 0
            ? primary.elementWhitespace.get(primaryContexts[primaryContexts.length - 1])
            : undefined;
        const fallbackFirstContext = secondaryContexts.length > 0 ? secondaryContexts[0] : undefined;
        const fallbackLast = secondaryContexts.length > 0
            ? secondary.elementWhitespace.get(secondaryContexts[secondaryContexts.length - 1])
            : undefined;

        let leading = "";
        if (primaryFirstContext) {
            leading = GrammarCompositionRefactoring.stripPreambleLeading(primary, primaryFirstContext,
                primary.elementWhitespace.get(primaryFirstContext)?.leading ?? "");
        } else if (fallbackFirstContext) {
            leading = GrammarCompositionRefactoring.stripPreambleLeading(secondary, fallbackFirstContext,
                secondary.elementWhitespace.get(fallbackFirstContext)?.leading ?? "");
        }

        return {
            leading,
            trailing: last?.trailing ?? fallbackLast?.trailing ?? "",
        };
    }

    private static assembleRaw(parts: string[]): string {
        return parts.filter((part) => {
            return part.length > 0;
        }).join("");
    }

    private static renderGrammar(parts: string[], ending: string): string {
        const filtered = parts.map((part) => {
            return part.trim();
        }).filter((part) => {
            return part.length > 0;
        });

        return `${filtered.join(`${ending}${ending}`)}${ending}`;
    }

    private static modeText(text: string, mode: IModeEntry): string {
        return GrammarSyntaxHelpers.contextText(text, mode.context);
    }

    private static lineRemovalEdit(text: string, context: ParserRuleContext): IOffsetEdit {
        const contextStart = GrammarSyntaxHelpers.startOffset(context);
        const contextEnd = GrammarSyntaxHelpers.endOffset(context);
        const start = GrammarSyntaxHelpers.lineStartOffset(text, contextStart);
        let end = GrammarSyntaxHelpers.lineEndOffset(text, contextEnd);
        if (end < text.length) {
            const newline = text.indexOf("\n", end);
            end = newline < 0 ? text.length : newline + 1;
        }

        if (end < text.length) {
            const nextLineEnd = text.indexOf("\n", end);
            const nextLine = text.substring(end, nextLineEnd < 0 ? text.length : nextLineEnd);
            if (nextLine.trim().length === 0) {
                end = nextLineEnd < 0 ? text.length : nextLineEnd + 1;
            }
        }

        return { start, end, newText: "" };
    }

    private static prequelInsertion(text: string, offset: number, parts: string[], ending: string): string {
        const blocks = parts.join(`${ending}${ending}`);
        const char = text.charAt(offset);
        if (char === "\n" || char === "\r") {
            return `${ending}${ending}${blocks}`;
        }

        return `${ending}${ending}${blocks}${ending}`;
    }

    private static importInsertion(text: string, offset: number, grammarName: string, ending: string): string {
        const blocks = `import ${grammarName};`;
        const char = text.charAt(offset);
        if (char === "\n" || char === "\r") {
            return `${ending}${blocks}`;
        }

        return `${ending}${blocks}${ending}`;
    }

    private static appendText(text: string, block: string, ending: string): string {
        const prefix = text.length === 0 || text.endsWith("\n") ? "" : ending;

        return `${prefix}${block}${ending}`;
    }

    private static addInsert(edits: IOffsetEdit[], offset: number, newText: string): void {
        const existing = edits.find((edit) => {
            return edit.start === offset && edit.end === offset;
        });
        if (existing) {
            existing.newText += newText;

            return;
        }

        edits.push({ start: offset, end: offset, newText });
    }

    private static buildWorkspaceEdit(context: IRefactoringContext, edits: IOffsetEdit[]): IWorkspaceEdit {
        const sorted = [...edits].sort((left, right) => {
            return left.start - right.start || right.end - left.end;
        });
        const merged: IOffsetEdit[] = [];
        for (const edit of sorted) {
            if (merged.length === 0) {
                merged.push({ ...edit });

                continue;
            }

            const previous = merged[merged.length - 1];
            if (edit.start === previous.start && edit.end === previous.end && edit.start === edit.end) {
                previous.newText += edit.newText;

                continue;
            }

            merged.push({ ...edit });
        }

        const textEdits: ITextEdit[] = merged.map((edit) => {
            const range = GrammarSyntaxHelpers.toRange(context.text, edit.start, edit.end);

            return {
                range,
                newText: edit.newText,
            };
        });

        return {
            changes: {
                [context.uri]: textEdits,
            },
        };
    }
}
