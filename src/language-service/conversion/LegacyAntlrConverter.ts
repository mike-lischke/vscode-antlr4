/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { GrammarType } from "../api/enums.js";
import type {
    GrammarConversionSeverity, IGrammarConversionOptions, IGrammarConversionReportEntry, IGrammarConversionResult,
} from "../api/types.js";
import { LegacyGrammarParser } from "./LegacyGrammarParser.js";
import type { ILegacyComment } from "./LegacyGrammarLexer.js";
import type {
    ILegacyActionAtom, ILegacyAlternative, ILegacyAtom, ILegacyBlockAtom, ILegacyElement,
    ILegacyGrammar, ILegacyGrammarAction, ILegacyOption, ILegacyRule, ILegacyScopeDeclaration,
} from "./LegacyGrammarParser.js";

interface IConvertedAtom {
    text: string;
    multiElement: boolean;
    leadingWhitespace?: string;
    trailingWhitespace?: string;
}

interface IConvertedElement {
    text: string;
    leadingWhitespace?: string;
    trailingWhitespace?: string;
}

interface IConvertedLiteral {
    text: string;
    multiElement: boolean;
    safe: boolean;
    reason?: string;
}

interface IConversionPart {
    comments: ILegacyComment[];
    text?: string;
    leadingWhitespace?: string;
    trailingWhitespace?: string;
}

interface IAssembledText {
    text: string;
    leadingWhitespace?: string;
    trailingWhitespace?: string;
}

interface IConversionSection {
    text: string;
    preservesTrailingWhitespace: boolean;
    prefixWhitespace?: string;
}

interface IConversionLine {
    text: string;
    prefixWhitespace?: string;
    trailingWhitespace?: string;
}

interface IConversionToken {
    name: string;
    comments: ILegacyComment[];
    trailingComments: ILegacyComment[];
}

interface IConvertedOptions {
    lines: string[];
    hasKeptOptions: boolean;
}

/** Converts ANTLR v2 and v3 grammar notation into antlr-ng grammar syntax and reports manual cleanup work. */
export class LegacyAntlrConverter {
    private static readonly simpleEscapes = new Map<string, string>([
        ["\\n", "'\\n'"],
        ["\\r", "'\\r'"],
        ["\\t", "'\\t'"],
        ["\\b", "'\\b'"],
        ["\\f", "'\\f'"],
        ["\\\\", "'\\\\'"],
        ["\\'", "'\\''"],
        ["\\\"", "'\"'"],
    ]);

    private readonly options: IGrammarConversionOptions;
    private readonly grammar: ILegacyGrammar;
    private readonly lineEnding: string;
    private readonly report: IGrammarConversionReportEntry[] = [];
    private readonly notes: string[] = [];
    private readonly renameMap = new Map<string, string>();
    private readonly existingNames = new Set<string>();
    private readonly generatedRules: string[] = [];
    private grammarName = "";
    private outputKind: "combined" | "lexer" | "parser" = "combined";
    private caseInsensitive = false;
    private astOutput = false;
    private treeGrammar = false;

    private constructor(source: string, options: IGrammarConversionOptions) {
        this.options = options;
        this.lineEnding = source.match(/\r\n|\r|\n/)?.[0] ?? "\n";
        this.grammar = new LegacyGrammarParser(source).parse();
    }

    /**
     * Converts legacy ANTLR v2/v3 grammar notation to antlr-ng syntax.
     *
     * @param source The grammar source text.
     * @param options Conversion options.
     *
     * @returns The converted grammar and the conversion report.
     */
    public static convert(source: string, options: IGrammarConversionOptions = {}): IGrammarConversionResult {
        const converter = new LegacyAntlrConverter(source, options);

        return converter.run();
    }

    private run(): IGrammarConversionResult {
        for (const issue of this.grammar.issues) {
            this.addReport("warning", issue.line, "Syntax not fully understood", issue.message);
        }

        if (this.grammar.rules.length === 0
            && this.grammar.tokenDeclarations.length === 0
            && this.grammar.actions.length === 0
            && this.grammar.options.length === 0
            && this.grammar.imports.length === 0) {
            return {
                report: [],
                reason: "No ANTLR v2/v3 grammar constructs were found.",
            };
        }

        this.grammarName = this.resolveGrammarName();
        this.outputKind = this.resolveOutputKind();
        this.prepareRenames();

        const convertedOptions = this.convertGrammarOptions(this.grammar.options);
        if (!convertedOptions.hasKeptOptions && convertedOptions.lines.length > 0) {
            this.notes.push(convertedOptions.lines.join(this.lineEnding));
        }

        this.convertScopeDeclarations(this.grammar.scopeDeclarations);
        const actions = this.convertGrammarActions(this.grammar.actions);
        const imports = this.convertImports();
        const tokens = this.convertTokenDeclarations();
        const rules: string[] = [];
        for (const rule of this.grammar.rules) {
            rules.push(this.convertRule(rule));
        }

        const sections: IConversionSection[] = [];
        const pushSection = (text: string, prefixWhitespace?: string): void => {
            sections.push({
                text,
                preservesTrailingWhitespace: false,
                prefixWhitespace,
            });
        };

        const declarationComments = this.renderCommentLines(this.grammar.comments);
        if (declarationComments.length > 0) {
            pushSection(declarationComments);
        }

        const keyword = this.outputKind === "combined" ? "" : `${this.outputKind} `;
        pushSection(`${keyword}grammar ${this.grammarName};`);

        if (this.astOutput) {
            this.notes.unshift(
                "/* TODO(antlr-ng): AST construction (output=AST/buildAST) is not supported; "
                + "migrate tree building to Visitor/Listener or rule return values. */",
            );
        }

        if (this.treeGrammar) {
            this.notes.unshift(
                "/* TODO(antlr-ng): tree grammar converted as parser grammar; "
                + "tree rewrite actions need manual migration. */",
            );
        }

        if (this.notes.length > 0) {
            pushSection(this.notes.join(this.lineEnding));
        }

        if (convertedOptions.hasKeptOptions) {
            pushSection(`options {${this.lineEnding}${
                convertedOptions.lines.join(this.lineEnding)}${this.lineEnding}}`);
        }

        if (imports.length > 0) {
            pushSection(`import ${imports.join(", ")};`);
        }

        if (tokens.length > 0) {
            const tokenLines: string[] = [];
            tokens.forEach((token, index) => {
                if (token.comments.length > 0) {
                    tokenLines.push(this.renderCommentLines(token.comments, "    "));
                }

                let line = `    ${token.name}${index < tokens.length - 1 ? "," : ""}`;
                if (token.trailingComments.length > 0) {
                    line = this.appendTrailingComments(line, token.trailingComments);
                }

                tokenLines.push(line);
            });
            pushSection(`tokens {${this.lineEnding}${tokenLines.join(this.lineEnding)}${this.lineEnding}}`);
        }

        sections.push(...actions);
        for (const rule of rules) {
            pushSection(rule);
        }

        for (const generatedRule of this.generatedRules) {
            pushSection(generatedRule);
        }

        const trailingComments = this.renderCommentLines(this.grammar.trailingComments);
        if (trailingComments.length > 0) {
            pushSection(trailingComments);
        }

        const sortedReport = [...this.report].sort((left, right) => {
            return left.line - right.line;
        });

        const lastSection = sections[sections.length - 1];

        return {
            text: this.joinSections(sections) + (lastSection.preservesTrailingWhitespace ? "" : this.lineEnding),
            grammarType: this.outputKind === "lexer"
                ? GrammarType.Lexer
                : this.outputKind === "parser"
                    ? GrammarType.Parser
                    : GrammarType.Combined,
            grammarName: this.grammarName,
            report: sortedReport,
        };
    }

    private resolveGrammarName(): string {
        const requested = this.options.grammarName;
        const declared = this.grammar.nameExplicit ? this.grammar.name : "";
        const candidate = requested ?? declared;
        if (candidate.length > 0 && /^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(candidate)) {
            return candidate;
        }

        if (candidate.length > 0) {
            this.addReport("warning", 1, "Invalid grammar name replaced",
                `Grammar name '${candidate}' is not a valid identifier; using 'ConvertedGrammar'.`);
        }

        return "ConvertedGrammar";
    }

    private resolveOutputKind(): "combined" | "lexer" | "parser" {
        if (this.grammar.kind === "tree") {
            this.treeGrammar = true;
            this.addReport("warning", 1, "Tree grammar converted as parser grammar",
                "antlr-ng has no tree grammar kind; tree rules and rewrite actions need manual migration.");

            return "parser";
        }

        return this.grammar.kind;
    }

    private prepareRenames(): void {
        for (const rule of this.grammar.rules) {
            this.existingNames.add(rule.name);
        }

        for (const declaration of this.grammar.tokenDeclarations) {
            this.existingNames.add(declaration.name);
        }

        const proposed = new Map<string, { name: string; requirement: string; }>();
        const reservedNames = new Set([
            "options", "tokens", "channels", "import", "fragment", "lexer", "parser", "grammar",
            "protected", "public", "private", "returns", "locals", "throws", "catch", "finally", "mode",
        ]);
        const reservedConstants = new Set([
            "HIDDEN", "DEFAULT_TOKEN_CHANNEL", "DEFAULT_MODE", "SKIP", "MORE", "EOF", "MAX_CHAR_VALUE",
            "MIN_CHAR_VALUE",
        ]);
        for (const rule of this.grammar.rules) {
            const first = rule.name.charAt(0);
            if (rule.kind === "lexer" && first >= "a" && first <= "z") {
                proposed.set(rule.name, {
                    name: this.uniqueName(first.toUpperCase() + rule.name.substring(1), rule.name),
                    requirement: "antlr-ng requires lexer rule names to start with an uppercase letter",
                });
            } else if (rule.kind === "parser" && first >= "A" && first <= "Z") {
                proposed.set(rule.name, {
                    name: this.uniqueName(first.toLowerCase() + rule.name.substring(1), rule.name),
                    requirement: "antlr-ng requires parser rule names to start with a lowercase letter",
                });
            } else if (rule.kind === "parser" && reservedNames.has(rule.name)) {
                proposed.set(rule.name, {
                    name: this.uniqueName(`${rule.name}_`, rule.name),
                    requirement: `'${rule.name}' is a reserved keyword in antlr-ng`,
                });
            } else if (reservedConstants.has(rule.name)) {
                proposed.set(rule.name, {
                    name: this.uniqueName(`${rule.name}_`, rule.name),
                    requirement: `'${rule.name}' is a reserved name in antlr-ng`,
                });
            }
        }

        for (const declaration of this.grammar.tokenDeclarations) {
            if (!proposed.has(declaration.name) && reservedConstants.has(declaration.name)) {
                proposed.set(declaration.name, {
                    name: this.uniqueName(`${declaration.name}_`, declaration.name),
                    requirement: `'${declaration.name}' is a reserved name in antlr-ng`,
                });
            }
        }

        for (const [oldName, info] of proposed) {
            this.renameMap.set(oldName, info.name);
            const rule = this.grammar.rules.find((candidate) => {
                return candidate.name === oldName;
            });
            if (rule) {
                const kind = rule.kind === "lexer" ? "lexer" : "parser";
                this.addReport("info", rule.line, "Rule renamed",
                    `Renamed ${kind} rule '${oldName}' to '${info.name}' because ${info.requirement}.`);
            } else {
                const declaration = this.grammar.tokenDeclarations.find((candidate) => {
                    return candidate.name === oldName;
                });
                this.addReport("info", declaration?.line ?? 1, "Token renamed",
                    `Renamed token '${oldName}' to '${info.name}' because ${info.requirement}.`);
            }
        }
    }

    private uniqueName(candidate: string, oldName: string): string {
        let name = candidate;
        while (this.existingNames.has(name) && name !== oldName) {
            name = `${name}_`;
        }

        this.existingNames.add(name);

        return name;
    }

    private convertGrammarOptions(options: ILegacyOption[]): IConvertedOptions {
        const lines: string[] = [];
        let hasKeptOptions = false;
        for (const option of options) {
            const lower = option.name.toLowerCase();
            const comments = option.comments ?? [];
            const trailingComments = option.trailingComments ?? [];
            let keep = false;
            switch (lower) {
                case "tokenvocab": {
                    keep = true;
                    break;
                }

                case "language": {
                    this.addReport("info", option.line, `Removed grammar option '${option.name}'`,
                        "The target language is configured by the parser generation, not in the grammar.");
                    break;
                }

                case "output": {
                    if (option.value.toLowerCase() === "ast" || option.value.toLowerCase() === "template") {
                        this.astOutput = true;
                        this.addReport("warning", option.line, "ANTLR v2/v3 AST output not supported in antlr-ng",
                            "AST construction was removed from the grammar language; migrate tree construction to "
                            + "Visitor/Listener or rule return values.");
                    } else {
                        this.addReport("warning", option.line, `Removed grammar option '${option.name}'`,
                            `Option '${option.name} = ${option.value}' has no antlr-ng equivalent.`);
                    }

                    break;
                }

                case "buildast": {
                    if (option.value.toLowerCase() === "true") {
                        this.astOutput = true;
                        this.addReport("warning", option.line, "ANTLR v2 AST construction not supported in antlr-ng",
                            "The buildAST option was removed; migrate tree construction to Visitor/Listener or rule "
                            + "return values.");
                    } else {
                        this.addReport("info", option.line, `Removed grammar option '${option.name}'`,
                            "The option is not needed in antlr-ng.");
                    }

                    break;
                }

                case "astlabeltype": {
                    this.addReport("warning", option.line, `Removed grammar option '${option.name}'`,
                        "AST node types are not supported in antlr-ng.");
                    break;
                }

                case "casesensitive": {
                    if (option.value.toLowerCase() === "false") {
                        this.caseInsensitive = true;
                        this.addReport("info", option.line, "Case-insensitive literals enabled",
                            "String literals in lexer rules are converted to upper/lower-case character sets.");
                    } else {
                        this.addReport("info", option.line, `Removed grammar option '${option.name}'`,
                            "Case-sensitive matching is the default in antlr-ng.");
                    }

                    break;
                }

                case "caseinsensitive": {
                    if (option.value.toLowerCase() === "true") {
                        this.caseInsensitive = true;
                        this.addReport("info", option.line, "Case-insensitive literals enabled",
                            "String literals in lexer rules are converted to upper/lower-case character sets.");
                    } else {
                        this.addReport("info", option.line, `Removed grammar option '${option.name}'`,
                            "Case-sensitive matching is the default in antlr-ng.");
                    }

                    break;
                }

                case "k":
                case "backtrack":
                case "memoize":
                case "filter":
                case "rewrite":
                case "greedy": {
                    this.addReport("info", option.line, `Removed grammar option '${option.name}'`,
                        "antlr-ng uses adaptive prediction and does not need this option.");
                    break;
                }

                case "defaulterrorhandler":
                case "exportvocab":
                case "testliterals": {
                    this.addReport("info", option.line, `Removed grammar option '${option.name}'`,
                        "The option has no antlr-ng equivalent and is not needed for grammar processing.");
                    break;
                }

                case "charvocabulary":
                case "superclass": {
                    this.addReport("warning", option.line, `Removed grammar option '${option.name}'`,
                        `Option '${option.name} = ${option.value}' has no antlr-ng equivalent.`);
                    break;
                }

                default: {
                    this.addReport("warning", option.line, `Unsupported grammar option '${option.name}' removed`,
                        `Option '${option.name} = ${option.value}' has no antlr-ng equivalent.`);
                    break;
                }
            }

            if (keep) {
                hasKeptOptions = true;
                if (comments.length > 0) {
                    lines.push(this.renderCommentLines(comments, "    "));
                }

                let line = `    ${option.name} = ${option.value};`;
                if (trailingComments.length > 0) {
                    line = this.appendTrailingComments(line, trailingComments);
                }

                lines.push(line);
            } else {
                const removedComments = [...comments, ...trailingComments];
                if (removedComments.length > 0) {
                    lines.push(this.renderCommentLines(removedComments, "    "));
                }
            }
        }

        return { lines, hasKeptOptions };
    }

    private preserveOptionComments(comments: ILegacyComment[], trailingComments: ILegacyComment[]): void {
        const allComments = [...comments, ...trailingComments];
        if (allComments.length > 0) {
            this.notes.push(this.renderCommentLines(allComments));
        }
    }

    private convertScopeDeclarations(scopes: ILegacyScopeDeclaration[]): void {
        for (const scope of scopes) {
            const label = scope.name.length > 0 ? scope.name : "anonymous";
            this.addReport("warning", scope.line, `ANTLR v2/v3 scope '${label}' removed`,
                "Dynamic scopes are not supported in antlr-ng; use rule parameters, rule return values or "
                + "Visitor/Listener state.");
            const comments = this.renderCommentLines(scope.comments);
            if (comments.length > 0) {
                this.notes.push(comments);
            }

            this.notes.push(
                `/* TODO(antlr-ng): scope ${label} removed; use rule parameters or Visitor/Listener state. */`,
            );
        }
    }

    private convertGrammarActions(actions: ILegacyGrammarAction[]): IConversionSection[] {
        const result: IConversionSection[] = [];
        const merged = new Map<string, {
            sigil: string;
            name: string;
            text: string;
            comments: string[];
            prefixWhitespace: string;
            leadingWhitespace: string;
            trailingWhitespace: string;
        }>();
        const addAction = (action: ILegacyGrammarAction, sigil: string, scope: string, name: string,
            text: string, comments: string): void => {
            const key = `${scope}::${name}`;
            const existing = merged.get(key);
            if (existing) {
                existing.text = this.mergeActionTexts(existing.text, text);
                existing.trailingWhitespace = action.trailingWhitespace;
                if (comments.length > 0) {
                    existing.comments.push(comments);
                }
            } else {
                merged.set(key, {
                    sigil,
                    name,
                    text,
                    comments: comments.length > 0 ? [comments] : [],
                    prefixWhitespace: action.prefixWhitespace,
                    leadingWhitespace: action.leadingWhitespace,
                    trailingWhitespace: action.trailingWhitespace,
                });
            }
        };

        for (const action of actions) {
            const name = action.name.toLowerCase();
            const target = action.target.toLowerCase();
            if (name === "rulecatch") {
                this.addReport("warning", action.line, "Removed grammar-level rulecatch action",
                    "The @rulecatch action has no antlr-ng equivalent; handle exceptions in the generated code.");
                result.push({
                    text: "/* removed @rulecatch action; exception handling must be migrated to the target code */",
                    preservesTrailingWhitespace: false,
                    prefixWhitespace: action.prefixWhitespace,
                });

                continue;
            }

            const comments = this.renderCommentLines(action.comments);
            const text = this.normalizeActionText(action.text, action.line);
            if (target === "v2header" || target === "leading") {
                if (action.label !== undefined) {
                    this.addReport("warning", action.line, `Removed v2 header label ${action.label}`,
                        "Named v2 header sections have no antlr-ng equivalent; the action content is preserved.");
                }

                if (this.outputKind === "combined") {
                    addAction(action, "@parser::header", "parser", "header", text, comments);
                    addAction(action, "@lexer::header", "lexer", "header", text, comments);
                    this.addReport("warning", action.line, "v2 header action preserved",
                        "The header action was emitted for parser and lexer; verify the target code for both.");
                } else {
                    addAction(action, `@${this.outputKind}::header`, this.outputKind, "header", text, comments);
                    this.addReport("warning", action.line, "Header action preserved",
                        "Header action code may use ANTLR v2/v3 target APIs and needs manual review.");
                }

                continue;
            }

            if (target === "parser" || target === "lexer") {
                addAction(action, `@${target}::${name}`, target, name, text, comments);
                this.addReport("warning", action.line, `Grammar action '@${target}::${name}' preserved`,
                    "Action code may use ANTLR v2/v3 target APIs or attributes and needs manual review.");

                continue;
            }

            if (target.length > 0) {
                result.push({
                    text: `/* removed @${target}::${name} action; review the conversion report */`,
                    preservesTrailingWhitespace: false,
                    prefixWhitespace: action.prefixWhitespace,
                });
                this.addReport("warning", action.line, `Removed grammar action '@${target}::${name}'`,
                    "The action scope is not supported in antlr-ng.");

                continue;
            }

            const scope = this.outputKind === "lexer" ? "lexer" : "parser";
            addAction(action, `@${scope}::${name}`, scope, name, text, comments);
            this.addReport("warning", action.line, `Grammar action '@${name}' preserved`,
                "Action code may use ANTLR v2/v3 target APIs or attributes and needs manual review.");
        }

        for (const entry of merged.values()) {
            if (entry.comments.length > 0) {
                result.push({
                    text: entry.comments.join(this.lineEnding),
                    preservesTrailingWhitespace: false,
                });
            }

            result.push({
                text: `${entry.sigil}${entry.leadingWhitespace}${entry.text}${entry.trailingWhitespace}`,
                preservesTrailingWhitespace: true,
                prefixWhitespace: entry.prefixWhitespace,
            });
        }

        return result;
    }

    private mergeActionTexts(first: string, second: string): string {
        const unwrap = (text: string): string => {
            const trimmed = text.trim();
            if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
                return trimmed.substring(1, trimmed.length - 1);
            }

            return trimmed;
        };

        return `{${unwrap(first)}${this.lineEnding}${unwrap(second)}}`;
    }

    private convertImports(): string[] {
        const names: string[] = [];
        for (const entry of this.grammar.imports) {
            if (entry.alias !== undefined) {
                this.addReport("warning", entry.line, `Import alias '${entry.alias}' removed`,
                    `antlr-ng imports do not support aliases; imported grammar '${entry.name}' directly.`);
            }

            names.push(entry.name);
        }

        return names;
    }

    private convertTokenDeclarations(): IConversionToken[] {
        const tokens: IConversionToken[] = [];
        for (const declaration of this.grammar.tokenDeclarations) {
            const name = this.renameMap.get(declaration.name) ?? declaration.name;
            const comments = declaration.comments ?? [];
            const trailingComments = declaration.trailingComments ?? [];
            if (declaration.options !== undefined) {
                this.addReport("warning", declaration.line,
                    `Removed token options '${declaration.options}' for '${declaration.name}'`,
                    "Token options have no antlr-ng equivalent.");
            }

            if (declaration.literalOnly) {
                this.addReport("info", declaration.line, "Ignored literal token declaration",
                    `Literal token declaration '${declaration.name}' is implicit in antlr-ng when the literal is `
                    + "used in the grammar.");
                this.preserveOptionComments(comments, trailingComments);
                continue;
            }

            if (declaration.literal === undefined) {
                tokens.push({ name, comments, trailingComments });

                continue;
            }

            const hasRule = this.grammar.rules.some((rule) => {
                return (this.renameMap.get(rule.name) ?? rule.name) === name;
            });
            if (hasRule) {
                this.addReport("warning", declaration.line,
                    `Token literal for '${declaration.name}' ignored`,
                    `The grammar already defines '${name}'; token alias `
                    + `'${declaration.name} = ${declaration.literal}' needs manual review.`);
                this.preserveOptionComments(comments, trailingComments);

                continue;
            }

            const literal = this.convertLiteralText(declaration.literal, declaration.line, true, "token alias");
            const commentsPart = comments.length > 0 ? `${this.renderCommentLines(comments)}${this.lineEnding}` : "";
            let rule = `${name} : ${literal.text} ;`;
            if (trailingComments.length > 0) {
                rule = this.appendTrailingComments(rule, trailingComments);
            }

            this.generatedRules.push(`${commentsPart}${rule}`);
            this.addReport("info", declaration.line, "Token alias converted to lexer rule",
                `'${declaration.name} = ${declaration.literal}' converted to lexer rule `
                + `'${name} : ${literal.text} ;'.`);
        }

        return tokens;
    }

    private convertRule(rule: ILegacyRule): string {
        const comments = this.renderCommentLines(rule.comments);
        const lines: IConversionLine[] = [];
        const pushLine = (text: string, prefixWhitespace?: string, trailingWhitespace?: string): void => {
            lines.push({ text, prefixWhitespace, trailingWhitespace });
        };
        if (comments.length > 0) {
            pushLine(comments);
        }

        const name = this.renameMap.get(rule.name) ?? rule.name;
        let modifier = "";
        if (rule.modifier === "fragment") {
            if (rule.kind === "lexer") {
                modifier = "fragment ";
            } else {
                this.addReport("warning", rule.line, "Removed rule modifier 'fragment'",
                    "The fragment modifier is only valid on lexer rules.");
            }
        } else if (rule.modifier === "protected") {
            if (rule.kind === "lexer") {
                modifier = "fragment ";
                this.addReport("info", rule.line, "Converted protected lexer rule to fragment",
                    "ANTLR v2 protected lexer rules correspond to antlr-ng fragment rules.");
            } else {
                this.addReport("warning", rule.line, "Removed rule modifier 'protected'",
                    "Rule visibility modifiers are not supported in antlr-ng.");
            }
        } else if (rule.modifier === "public" || rule.modifier === "private") {
            this.addReport("info", rule.line, `Removed rule modifier '${rule.modifier}'`,
                "Rule visibility modifiers are not supported in antlr-ng.");
        }

        if (rule.astSuppressed) {
            this.addReport("warning", rule.line, "AST construction suppression (!) removed",
                "AST construction is not supported in antlr-ng; the rule now builds a normal parse tree.");
        }

        let attributes = "";
        if (rule.args !== undefined) {
            if (rule.kind === "lexer") {
                this.addReport("warning", rule.line, "Removed lexer rule arguments",
                    `Arguments '${rule.args}' are not supported on lexer rules in antlr-ng.`);
            } else {
                attributes += rule.args;
                this.addReport("warning", rule.line, "Rule arguments preserved",
                    `Arguments '${rule.args}' on rule '${name}' may use ANTLR v2/v3 target code and need `
                    + "manual review.");
            }
        }

        if (rule.returns !== undefined) {
            if (rule.kind === "lexer") {
                this.addReport("warning", rule.line, "Removed lexer rule return declaration",
                    `Return declaration '${rule.returns}' is not supported on lexer rules in antlr-ng.`);
            } else {
                attributes += ` returns ${rule.returns}`;
                this.addReport("warning", rule.line, "Rule return declaration preserved",
                    `Return declaration '${rule.returns}' on rule '${name}' may use ANTLR v2/v3 target code and `
                    + "needs manual review.");
            }
        }

        if (rule.throws !== undefined && rule.throws.length > 0) {
            if (rule.kind === "lexer") {
                this.addReport("warning", rule.line, "Removed lexer rule throws clause",
                    `Throws clause '${rule.throws.join(", ")}' is not supported on lexer rules in antlr-ng.`);
            } else {
                attributes += ` throws ${rule.throws.join(", ")}`;
                this.addReport("warning", rule.line, "Throws clause preserved",
                    `Throws clause '${rule.throws.join(", ")}' may refer to target-language exceptions and needs `
                    + "manual review.");
            }
        }

        const ruleOptionComments = rule.options.flatMap((option) => {
            return [...(option.comments ?? []), ...(option.trailingComments ?? [])];
        });
        this.convertRuleOptions(rule.options, `rule '${name}'`);
        for (const scope of rule.scopes) {
            const label = scope.name.length > 0 ? scope.name : "anonymous";
            this.addReport("warning", scope.line, `ANTLR v2/v3 scope '${label}' removed`,
                "Rule-level scopes are not supported in antlr-ng; use rule parameters, locals or Visitor/Listener "
                + "state.");
            pushLine(`/* TODO(antlr-ng): rule scope ${label} removed; use rule parameters or return values. */`);
        }

        let ruleHeader = `${modifier}${name}${attributes}`;
        if (rule.colonComments.length > 0) {
            ruleHeader = this.appendTrailingComments(ruleHeader, rule.colonComments);
        }

        pushLine(ruleHeader);
        if (ruleOptionComments.length > 0) {
            pushLine(this.renderCommentLines(ruleOptionComments, "    "));
        }

        const lexerInitActions: string[] = [];
        const lexerAfterActions: string[] = [];
        for (const action of rule.actions) {
            if (action.comments.length > 0) {
                pushLine(this.renderCommentLines(action.comments, "    "));
            }

            if (rule.kind === "lexer") {
                const actionText = this.normalizeActionText(action.text, action.line);
                if (action.name === "init") {
                    lexerInitActions.push(actionText);
                    this.addReport("warning", action.line, "Lexer rule action '@init' moved into alternatives",
                        "antlr-ng lexer rules do not support rule-level actions; the action was inserted at the "
                        + "start of each alternative.");
                } else if (action.name === "after" || action.name === "finally") {
                    lexerAfterActions.push(actionText);
                    this.addReport("warning", action.line,
                        `Lexer rule action '@${action.name}' moved into alternatives`,
                        "antlr-ng lexer rules do not support rule-level actions; the action was inserted at the "
                        + "end of each alternative.");
                } else {
                    this.addReport("warning", action.line, `Removed lexer rule action '@${action.name}'`,
                        "Rule actions are not supported on lexer rules in antlr-ng.");
                    pushLine(`    /* removed lexer rule action @${action.name} */`);
                }

                continue;
            }

            if (action.name.includes("::")) {
                this.addReport("warning", action.line, `Removed rule action '@${action.name}'`,
                    "Scoped rule actions are not supported in antlr-ng.");
                pushLine(`    /* removed rule action @${action.name} */`);

                continue;
            }

            const actionText = this.normalizeActionText(action.text, action.line);
            pushLine(`@${action.name}${action.leadingWhitespace}${actionText}`, action.prefixWhitespace,
                action.trailingWhitespace);
            this.addReport("warning", action.line, `Rule action '@${action.name}' preserved`,
                "Action code may use ANTLR v2/v3 target APIs or attributes and needs manual review.");
        }

        const alternatives = rule.alternatives.length > 0 ? rule.alternatives : [{
            elements: [],
            astSuppressed: false,
            exceptions: [],
            line: rule.line,
            comments: [],
            trailingComments: [],
        }];
        for (let i = 0; i < alternatives.length; i++) {
            const alternative = alternatives[i];
            const altComments = this.renderCommentLines(alternative.comments, "    ");
            if (altComments.length > 0) {
                pushLine(altComments);
            }

            const assembled = this.convertTopLevelAlternative(alternative, rule);
            let text = assembled.text;
            let leadingWhitespace = assembled.leadingWhitespace;
            let trailingWhitespace = assembled.trailingWhitespace;
            if (lexerInitActions.length > 0) {
                const initText = lexerInitActions.join(" ");
                text = text.length > 0 ? `${initText} ${text}` : initText;
                leadingWhitespace = undefined;
            }

            if (lexerAfterActions.length > 0) {
                const suffix = lexerAfterActions.join(" ");
                const arrowIndex = text.lastIndexOf(" -> ");
                text = arrowIndex >= 0
                    ? `${text.substring(0, arrowIndex)} ${suffix}${text.substring(arrowIndex)}`
                    : `${text.length > 0 ? `${text} ` : ""}${suffix}`;
                trailingWhitespace = undefined;
            }

            if (alternative.trailingComments.length > 0) {
                text = this.appendTrailingComments(text, alternative.trailingComments);
                trailingWhitespace = undefined;
            }

            const prefix = i === 0 ? "    :" : "    |";
            const separator = leadingWhitespace ?? " ";
            if (trailingWhitespace !== undefined && !this.containsLineBreak(trailingWhitespace)) {
                trailingWhitespace = undefined;
            }

            pushLine(`${prefix}${separator}${text}`, undefined, trailingWhitespace);
        }

        let ruleTerminator = "    ;";
        if (rule.trailingComments.length > 0) {
            ruleTerminator = this.appendTrailingComments(ruleTerminator, rule.trailingComments);
        }

        pushLine(ruleTerminator);

        for (const exception of rule.exceptions) {
            pushLine(`    ${exception.text}`);
            this.addReport("warning", exception.line, "Exception handler preserved",
                "Exception handler action code may use ANTLR v2/v3 target APIs and needs manual review.");
        }

        return this.joinRuleLines(lines);
    }

    private convertRuleOptions(options: ILegacyOption[], context: string): void {
        for (const option of options) {
            const lower = option.name.toLowerCase();
            if (lower === "greedy") {
                this.addReport("warning", option.line, `Removed ${context} option '${option.name}'`,
                    "Use a non-greedy quantifier such as '*?' if non-greedy matching was intended.");
            } else if (lower === "k" || lower === "backtrack" || lower === "memoize" || lower === "filter"
                || lower === "rewrite") {
                this.addReport("info", option.line, `Removed ${context} option '${option.name}'`,
                    "antlr-ng uses adaptive prediction and does not need this option.");
            } else {
                this.addReport("warning", option.line, `Removed ${context} option '${option.name}'`,
                    `Option '${option.name} = ${option.value}' has no antlr-ng equivalent.`);
            }
        }
    }

    private convertTopLevelAlternative(alternative: ILegacyAlternative, rule: ILegacyRule): IAssembledText {
        const elements = [...alternative.elements];
        const commands: string[] = [];
        const liftedComments: ILegacyComment[] = [];
        if (rule.kind === "lexer" && rule.alternatives.length === 1) {
            while (elements.length > 0) {
                const last = elements[elements.length - 1];
                if (last.atom.kind !== "action" || last.label !== undefined || last.suffix !== undefined
                    || last.astOperators.length > 0) {
                    break;
                }

                const command = this.tryLexerCommand(last.atom.text);
                if (command === undefined) {
                    break;
                }

                elements.pop();
                commands.unshift(command);
                liftedComments.unshift(...last.comments);
                this.addReport("info", last.atom.line, "Lexer action converted to lexer command",
                    `'${last.atom.text.trim()}' converted to '-> ${command}'.`);
            }
        }

        const parts: IConversionPart[] = [];
        for (const element of elements) {
            const converted = this.convertElement(element, rule);
            if (converted !== undefined) {
                parts.push({
                    comments: element.comments,
                    text: converted.text,
                    leadingWhitespace: converted.leadingWhitespace,
                    trailingWhitespace: converted.trailingWhitespace,
                });
            } else if (element.comments.length > 0) {
                parts.push({ comments: element.comments });
            }
        }

        if (commands.length > 0) {
            parts.push({
                comments: liftedComments,
                text: `-> ${commands.join(", ")}`,
            });
        } else if (liftedComments.length > 0) {
            parts.push({ comments: liftedComments });
        }

        const assembled = this.assembleWithComments(parts, "      ");
        let text = assembled.text;
        const leadingWhitespace = assembled.leadingWhitespace;
        let trailingWhitespace = assembled.trailingWhitespace;

        const extra: string[] = [];
        if (alternative.astSuppressed) {
            this.addReport("warning", alternative.line, "AST construction suppression (!) removed",
                "AST construction is not supported in antlr-ng; the alternative now builds a normal parse tree.");
        }

        if (alternative.rewrite) {
            if (alternative.rewrite.comments.length > 0) {
                if (trailingWhitespace !== undefined) {
                    text += trailingWhitespace;
                    trailingWhitespace = undefined;
                }

                text = this.appendTrailingComments(text, alternative.rewrite.comments);
            }

            this.addReport("warning", alternative.rewrite.line, "AST rewrite operator (->) stripped",
                `Removed rewrite '-> ${alternative.rewrite.text}' because AST construction is not supported in `
                + "antlr-ng; migrate the tree construction to Visitor/Listener or return values.");
            extra.push(`/* removed rewrite: -> ${this.sanitizeCommentText(alternative.rewrite.text)} */`);
        }

        for (const exception of alternative.exceptions) {
            this.addReport("warning", exception.line, "Alternative-level exception handler removed",
                `Exception handler '${exception.text}' is not supported at alternative level in antlr-ng and was `
                + "removed; migrate it to the target code.");
            extra.push(`/* removed exception handler: ${this.sanitizeCommentText(exception.text)} */`);
        }

        if (extra.length > 0) {
            if (trailingWhitespace !== undefined) {
                text += trailingWhitespace;
                trailingWhitespace = undefined;
            }

            text = this.appendSyntheticComments(text, extra, "      ");
        }

        return { text, leadingWhitespace, trailingWhitespace };
    }

    private convertElement(element: ILegacyElement, rule: ILegacyRule): IConvertedElement | undefined {
        if (element.atom.kind === "syntacticPredicate") {
            this.addReport("warning", element.atom.line, "Syntactic predicate removed",
                `Syntactic predicate '${this.sanitizeCommentText(element.atom.text)}' was removed; antlr-ng's `
                + "adaptive prediction usually handles the lookahead. Review alternatives where v3 ordering was "
                + "relied upon.");

            return { text: "/* removed syntactic predicate */" };
        }

        const converted = this.convertAtom(element.atom, rule);
        if (converted === undefined) {
            return undefined;
        }

        if (element.secondaryLabel !== undefined) {
            this.addReport("warning", element.line, "Removed secondary element label",
                `The secondary ANTLR v2 label '${element.secondaryLabel}' has no antlr-ng equivalent and was `
                + "removed.");
        }

        if (element.elementOptions !== undefined) {
            this.addReport("warning", element.line, "Element options removed",
                `Element options '${element.elementOptions}' have no antlr-ng equivalent.`);
        }

        let text = converted.text;
        if (converted.multiElement && element.suffix !== undefined) {
            text = `(${text})`;
        }

        if (element.label !== undefined) {
            if (rule.kind === "lexer") {
                this.addReport("warning", element.line, "Removed element label in lexer rule",
                    `Label '${element.label}' is not supported in antlr-ng lexer rules; identify tokens by index `
                    + "in lexer actions instead.");
            } else {
                text = `${element.label}${element.labelOperator ?? "="}${text}`;
            }
        }

        if (element.suffix !== undefined) {
            let suffix = element.suffix;
            if (element.atom.kind === "block" && element.atom.nonGreedy && !suffix.endsWith("?")) {
                suffix += "?";
            }

            text += suffix;
        }

        for (const operator of element.astOperators) {
            const label = operator === "^" ? "root" : "suppression";
            this.addReport("warning", element.line, `AST tree operator (${operator}) removed`,
                `The AST ${label} operator was removed because AST construction is not supported in antlr-ng.`);
        }

        return {
            text,
            leadingWhitespace: converted.leadingWhitespace,
            trailingWhitespace: converted.trailingWhitespace,
        };
    }

    private convertAtom(atom: ILegacyAtom, rule: ILegacyRule): IConvertedAtom | undefined {
        switch (atom.kind) {
            case "reference": {
                const name = this.renameMap.get(atom.name) ?? atom.name;
                if (atom.qualified !== undefined) {
                    this.addReport("warning", atom.line, "Qualified rule reference converted",
                        `Removed grammar prefix '${atom.qualified}.' from reference `
                        + `'${atom.qualified}.${atom.name}'.`);
                }

                let args = atom.arguments;
                if (args !== undefined) {
                    const first = atom.name.charAt(0);
                    const tokenRef = first >= "A" && first <= "Z";
                    if (rule.kind === "lexer" || tokenRef) {
                        this.addReport("warning", atom.line, "Reference arguments removed",
                            `Arguments '${args}' on '${name}' are not supported for lexer token references in `
                            + "antlr-ng.");
                        args = undefined;
                    } else {
                        this.addReport("warning", atom.line, "Rule call arguments preserved",
                            `Arguments '${args}' on '${name}' may use ANTLR v2/v3 target code and need manual `
                            + "review.");
                    }
                }

                return { text: `${name}${args ?? ""}`, multiElement: false };
            }

            case "literal": {
                return this.convertLiteralText(atom.text, atom.line, rule.kind === "lexer", "rule");
            }

            case "charSet": {
                if (rule.kind !== "lexer") {
                    this.addReport("warning", atom.line, "Character set in parser rule",
                        "Character sets are only valid in lexer rules in antlr-ng.");
                }

                const text = atom.text.startsWith("[") && atom.text.endsWith("]")
                    ? `[${this.normalizeOctalEscapes(atom.text.substring(1, atom.text.length - 1))}]`
                    : atom.text;

                return { text, multiElement: false };
            }

            case "range": {
                return this.convertRange(atom.from, atom.to, atom.line);
            }

            case "wildcard": {
                return { text: ".", multiElement: false };
            }

            case "notSet": {
                return this.convertNotSet(atom.target, atom.line, rule);
            }

            case "block": {
                return this.convertBlock(atom, rule);
            }

            case "action": {
                return this.convertActionAtom(atom, rule);
            }

            case "predicate": {
                const text = this.normalizeActionText(atom.text, atom.line);
                this.addReport("warning", atom.line, "Semantic predicate preserved for manual migration",
                    "Semantic predicates may use ANTLR v2/v3 target APIs or attributes and need manual review.");
                if (atom.gated) {
                    this.addReport("warning", atom.line, "Gated predicate operator removed",
                        "The '=>' gated predicate operator is not supported in antlr-ng; the predicate was "
                        + "preserved as a semantic predicate.");
                }

                return {
                    text: `${text}?`,
                    multiElement: false,
                    leadingWhitespace: atom.leadingWhitespace,
                    trailingWhitespace: atom.trailingWhitespace,
                };
            }

            case "syntacticPredicate": {
                return undefined;
            }

            case "treeSpec": {
                this.addReport("warning", atom.line, "Tree spec removed",
                    "Tree construction and tree matching are not supported in antlr-ng; the tree spec was "
                    + "converted to a grouped sequence.");
                const parts: IConversionPart[] = [];
                for (const element of atom.elements) {
                    const converted = this.convertElement(element, rule);
                    if (converted !== undefined) {
                        parts.push({
                            comments: element.comments,
                            text: converted.text,
                            leadingWhitespace: converted.leadingWhitespace,
                            trailingWhitespace: converted.trailingWhitespace,
                        });
                    } else if (element.comments.length > 0) {
                        parts.push({ comments: element.comments });
                    }
                }

                const assembled = this.assembleWithComments(parts, "      ");
                const body = `${assembled.leadingWhitespace ?? ""}${assembled.text}${
                    assembled.trailingWhitespace ?? ""}`;
                const text = this.endsWithLineComment(body)
                    ? `(${body}${this.lineEnding}    )`
                    : `(${body})`;

                return { text, multiElement: false };
            }

            case "raw": {
                this.addReport("warning", atom.line, "Unsupported construct preserved",
                    `Construct '${atom.text}' has no direct antlr-ng equivalent and needs manual migration.`);

                return { text: atom.text, multiElement: false };
            }
        }
    }

    private convertLiteralText(raw: string, line: number, lexerRule: boolean, context: string): IConvertedAtom {
        if (lexerRule && this.caseInsensitive) {
            const converted = this.convertCaseInsensitiveLiteral(raw);
            if (!converted.safe) {
                const suffix = converted.reason ? `: ${converted.reason}` : "";
                this.addReport("warning", line, "Case-insensitive literal could not be converted safely",
                    `Literal '${raw}' was left unchanged in ${context}${suffix}.`);

                return {
                    text: this.normalizeLiteralQuotes(raw),
                    multiElement: false,
                };
            }

            this.addReport("info", line, "Case-insensitive literal converted",
                `'${raw}' converted to ${converted.text}.`);

            return {
                text: converted.text,
                multiElement: converted.multiElement,
            };
        }

        if (!lexerRule && this.caseInsensitive && /[A-Za-z]/.test(raw)) {
            this.addReport("warning", line, "Parser literal not converted for case-insensitive matching",
                `Parser literal '${raw}' is left unchanged; reference a case-insensitive lexer token instead.`);
        }

        return {
            text: this.normalizeLiteralQuotes(raw),
            multiElement: false,
        };
    }

    private convertRange(from: string, to: string, line: number): IConvertedAtom {
        const fromContent = this.singleCharSetContent(from);
        const toContent = this.singleCharSetContent(to);
        if (fromContent === undefined || toContent === undefined) {
            this.addReport("warning", line, "Character range could not be converted",
                `Range '${from}..${to}' does not consist of single characters and needs manual conversion.`);

            return {
                text: `${this.normalizeLiteralQuotes(from)} ${this.normalizeLiteralQuotes(to)}`,
                multiElement: false,
            };
        }

        const content = `[${fromContent}-${toContent}]`;
        this.addReport("info", line, "Character range converted", `'${from}..${to}' converted to '${content}'.`);

        return {
            text: content,
            multiElement: false,
        };
    }

    private convertNotSet(target: ILegacyAtom, line: number, rule: ILegacyRule): IConvertedAtom {
        if (target.kind === "block") {
            const content = this.charSetBlockContent(target);
            if (content !== undefined) {
                const text = `~[${content}]`;
                this.addReport("info", line, "Negated character set converted",
                    `'~(${this.sanitizeCommentText(this.sourceForBlock(target))})' converted to '${text}'.`);

                return { text, multiElement: false };
            }

            const nestedSets: ILegacyElement[] = [];
            const positiveAlternatives: ILegacyAlternative[] = [];
            for (const alternative of target.alternatives) {
                const nested = alternative.elements.length === 1
                    && alternative.elements[0].atom.kind === "notSet"
                    && !alternative.rewrite
                    && !alternative.astSuppressed
                    && alternative.exceptions.length === 0
                    && alternative.elements[0].label === undefined
                    && alternative.elements[0].suffix === undefined
                    && alternative.elements[0].astOperators.length === 0;
                if (nested) {
                    nestedSets.push(alternative.elements[0]);
                } else {
                    positiveAlternatives.push(alternative);
                }
            }

            if (nestedSets.length > 0 && positiveAlternatives.length === 0 && nestedSets.length === 1) {
                const innerAtom = nestedSets[0].atom;
                if (innerAtom.kind === "notSet") {
                    const inner = this.convertAtom(innerAtom.target, rule);
                    if (inner) {
                        this.addReport("warning", line, "Double negation in set simplified",
                            `'~(${this.sanitizeCommentText(this.sourceForBlock(target))})' is a double negation `
                            + `and was simplified to '${inner.text}'.`);

                        return inner;
                    }
                }
            }

            if (nestedSets.length > 0 && positiveAlternatives.length > 0) {
                const positiveBlock: ILegacyBlockAtom = {
                    kind: "block",
                    alternatives: positiveAlternatives,
                    options: [],
                    actions: [],
                    nonGreedy: false,
                    line: target.line,
                };
                const positive = this.convertBlock(positiveBlock, rule);
                this.addReport("warning", line, "Nested negated set approximated",
                    `The nested negation in '~(${this.sanitizeCommentText(this.sourceForBlock(target))})' cannot `
                    + `be expressed in antlr-ng and was approximated as '~${positive.text}'.`);

                return { text: `~${positive.text}`, multiElement: false };
            }

            if (nestedSets.length > 1) {
                const firstAtom = nestedSets[0].atom;
                if (firstAtom.kind === "notSet") {
                    const inner = this.convertAtom(firstAtom.target, rule);
                    if (inner) {
                        this.addReport("warning", line, "Nested negated set approximated",
                            `The combined nested negations in '~(${this.sanitizeCommentText(
                                this.sourceForBlock(target),
                            )})' cannot be expressed in antlr-ng and were approximated as '${inner.text}'.`);

                        return inner;
                    }
                }
            }
        }

        const converted = this.convertAtom(target, rule);
        if (converted === undefined) {
            return { text: "~", multiElement: false };
        }

        if (target.kind === "literal" && this.singleCharSetContent(target.text) === undefined) {
            this.addReport("warning", line, "Negated literal may need review",
                `The negated literal '${target.text}' is not a single character; verify the converted rule.`);
        }

        return {
            text: `~${converted.text}`,
            multiElement: false,
        };
    }

    private convertBlock(atom: ILegacyBlockAtom, rule: ILegacyRule): IConvertedAtom {
        for (const option of atom.options) {
            if (option.name.toLowerCase() === "greedy" && option.value.toLowerCase() === "false") {
                this.addReport("info", option.line, "Block option 'greedy=false' converted",
                    "The block uses a non-greedy quantifier in antlr-ng.");
            } else {
                this.convertRuleOptions([option], "block");
            }

            this.preserveOptionComments(option.comments ?? [], option.trailingComments ?? []);
        }

        for (const action of atom.actions) {
            this.addReport("warning", action.line, "Removed block action",
                "Block actions before the block alternatives have no antlr-ng equivalent and were removed.");
        }

        if (atom.options.length === 0 && atom.actions.length === 0) {
            const simplified = this.simplifyBlock(atom, rule);
            if (simplified !== undefined) {
                return simplified;
            }
        }

        const alternatives = atom.alternatives.map((alternative) => {
            return this.convertNestedAlternative(alternative, rule);
        });

        const body = this.joinBlockAlternatives(alternatives, "      ");

        return {
            text: this.endsWithLineComment(body) ? `(${body}${this.lineEnding}    )` : `(${body})`,
            multiElement: false,
        };
    }

    private simplifyBlock(atom: ILegacyBlockAtom, rule: ILegacyRule): IConvertedAtom | undefined {
        if (atom.alternatives.length === 1) {
            const alternative = atom.alternatives[0];
            if (alternative.elements.length === 1 && !alternative.rewrite && !alternative.astSuppressed
                && alternative.exceptions.length === 0 && alternative.comments.length === 0) {
                const element = alternative.elements[0];
                if (element.label === undefined && element.suffix === undefined
                    && element.astOperators.length === 0 && element.comments.length === 0
                    && element.elementOptions === undefined) {
                    return this.convertAtom(element.atom, rule);
                }
            }
        }

        if (rule.kind === "lexer") {
            const content = this.charSetBlockContent(atom);
            if (content !== undefined) {
                return { text: `[${content}]`, multiElement: false };
            }
        }

        return undefined;
    }

    private convertNestedAlternative(alternative: ILegacyAlternative, rule: ILegacyRule): IAssembledText {
        if (alternative.astSuppressed) {
            this.addReport("warning", alternative.line, "AST construction suppression (!) removed",
                "AST construction is not supported in antlr-ng; the alternative now builds a normal parse tree.");
        }

        const parts: IConversionPart[] = [];
        if (alternative.comments.length > 0) {
            parts.push({ comments: alternative.comments });
        }

        for (const element of alternative.elements) {
            const converted = this.convertElement(element, rule);
            if (converted !== undefined) {
                parts.push({
                    comments: element.comments,
                    text: converted.text,
                    leadingWhitespace: converted.leadingWhitespace,
                    trailingWhitespace: converted.trailingWhitespace,
                });
            } else if (element.comments.length > 0) {
                parts.push({ comments: element.comments });
            }
        }

        const assembled = this.assembleWithComments(parts, "      ");
        let text = assembled.text;
        const leadingWhitespace = assembled.leadingWhitespace;
        let trailingWhitespace = assembled.trailingWhitespace;

        const appendSynthetic = (extra: string[]): void => {
            if (trailingWhitespace !== undefined) {
                text += trailingWhitespace;
                trailingWhitespace = undefined;
            }

            text = this.appendSyntheticComments(text, extra, "      ");
        };

        if (alternative.rewrite) {
            if (alternative.rewrite.comments.length > 0) {
                if (trailingWhitespace !== undefined) {
                    text += trailingWhitespace;
                    trailingWhitespace = undefined;
                }

                text = this.appendTrailingComments(text, alternative.rewrite.comments);
            }

            this.addReport("warning", alternative.rewrite.line, "AST rewrite operator (->) stripped",
                `Removed rewrite '-> ${alternative.rewrite.text}' because AST construction is not supported in `
                + "antlr-ng.");
            const comment = `/* removed rewrite: -> ${this.sanitizeCommentText(alternative.rewrite.text)} */`;
            appendSynthetic([comment]);
        }

        for (const exception of alternative.exceptions) {
            this.addReport("warning", exception.line, "Alternative-level exception handler removed",
                `Exception handler '${exception.text}' is not supported at alternative level in antlr-ng and was `
                + "removed; migrate it to the target code.");
            const comment = `/* removed exception handler: ${this.sanitizeCommentText(exception.text)} */`;
            appendSynthetic([comment]);
        }

        if (alternative.trailingComments.length > 0) {
            if (trailingWhitespace !== undefined) {
                text += trailingWhitespace;
                trailingWhitespace = undefined;
            }

            text = this.appendTrailingComments(text, alternative.trailingComments);
        }

        return { text, leadingWhitespace, trailingWhitespace };
    }

    private convertActionAtom(atom: ILegacyActionAtom, rule: ILegacyRule): IConvertedAtom {
        const text = this.normalizeActionText(atom.text, atom.line);
        if (rule.kind === "lexer") {
            const command = this.tryLexerCommand(atom.text);
            if (command !== undefined) {
                this.addReport("warning", atom.line, "Lexer action could not be converted to a lexer command",
                    "antlr-ng allows lexer commands only at the end of a single outermost alternative; the action "
                    + "was preserved in its original position for manual migration.");
            } else {
                this.addReport("warning", atom.line, "Lexer action preserved for manual migration",
                    "Action code may use ANTLR v2/v3 lexer APIs and needs manual review.");
            }
        } else {
            this.addReport("warning", atom.line, "Parser action preserved for manual migration",
                "Action code may use ANTLR v2/v3 parser APIs or attributes and needs manual review.");
        }

        return {
            text,
            multiElement: false,
            leadingWhitespace: atom.leadingWhitespace,
            trailingWhitespace: atom.trailingWhitespace,
        };
    }

    private normalizeActionText(text: string, line: number): string {
        const trimmed = text.trim();
        if (trimmed.startsWith("{{") && trimmed.endsWith("}}")) {
            this.addReport("info", line, "Forced action converted to normal action",
                "The double-brace forced action syntax was converted to a normal action block.");

            return `{${trimmed.substring(2, trimmed.length - 2)}}`;
        }

        return trimmed;
    }

    private joinSections(sections: IConversionSection[]): string {
        let result = "";
        let previous: IConversionSection | undefined;
        for (const section of sections) {
            if (previous === undefined) {
                result = section.text;
            } else if (previous.preservesTrailingWhitespace) {
                if (/[\r\n][ \t]+$/.test(result) && /^[ \t]+/.test(section.text)) {
                    result = result.replace(/[ \t]+$/, "");
                }

                result += section.text;
            } else if (section.prefixWhitespace !== undefined && section.prefixWhitespace.length > 0) {
                result += section.prefixWhitespace + section.text;
            } else {
                result += `${this.lineEnding}${this.lineEnding}${section.text}`;
            }

            previous = section;
        }

        return result;
    }

    private joinRuleLines(lines: IConversionLine[]): string {
        let result = "";
        let hasExplicitTrailingWhitespace = false;
        for (const line of lines) {
            if (result.length === 0) {
                result = line.text;
            } else if (hasExplicitTrailingWhitespace) {
                result += this.stripLeadingIndent(line.text);
            } else if (line.prefixWhitespace !== undefined) {
                result += line.prefixWhitespace + line.text;
            } else {
                result += this.lineEnding + line.text;
            }

            if (line.trailingWhitespace !== undefined) {
                result += line.trailingWhitespace;
                hasExplicitTrailingWhitespace = true;
            } else {
                hasExplicitTrailingWhitespace = false;
            }
        }

        return result;
    }

    private stripLeadingIndent(text: string): string {
        return text.replace(/^[ \t]+/, "");
    }

    private containsLineBreak(text: string): boolean {
        return text.includes("\n") || text.includes("\r");
    }

    private renderCommentLines(comments: ILegacyComment[], indent = ""): string {
        return comments.map((comment, index) => {
            const prefix = comment.ownLine ? comment.indent : indent;
            const blankLines = index > 0 ? comment.blankLinesBefore : 0;

            return `${this.lineEnding.repeat(blankLines)}${prefix}${comment.text}`;
        }).join(this.lineEnding);
    }

    private assembleWithComments(parts: IConversionPart[], continuationIndent: string): IAssembledText {
        let result = "";
        let explicitLeadingWhitespace: string | undefined;
        let pendingWhitespace: string | undefined;

        const clearPendingIndent = (): void => {
            if (result.endsWith(continuationIndent)) {
                result = result.substring(0, result.length - continuationIndent.length);
            }
        };

        const appendExplicitWhitespace = (whitespace: string): void => {
            clearPendingIndent();

            let remaining = whitespace;
            if (result.endsWith(this.lineEnding) && remaining.startsWith(this.lineEnding)) {
                remaining = remaining.substring(this.lineEnding.length);
            }

            result += remaining;
        };

        const appendInline = (text: string, leadingWhitespace?: string): void => {
            if (text.length === 0) {
                return;
            }

            if (result.length === 0) {
                if (leadingWhitespace !== undefined) {
                    explicitLeadingWhitespace = leadingWhitespace;
                }
                result = text;

                return;
            }

            if (pendingWhitespace !== undefined) {
                const whitespace = pendingWhitespace;
                pendingWhitespace = undefined;
                appendExplicitWhitespace(whitespace);
                result += text;

                return;
            }

            if (leadingWhitespace !== undefined) {
                appendExplicitWhitespace(leadingWhitespace);
                result += text;

                return;
            }

            if (result.endsWith(continuationIndent)) {
                result += text;
            } else {
                result += ` ${text}`;
            }
        };

        const appendLine = (indent: string, text: string): void => {
            if (result.length > 0) {
                if (result.endsWith(continuationIndent)) {
                    result = result.substring(0, result.length - continuationIndent.length);
                } else {
                    result = result.replace(/[ \t]+$/, "") + this.lineEnding;
                }
            }

            result += `${indent}${text}${this.lineEnding}${continuationIndent}`;
        };

        for (const part of parts) {
            if (part.comments.length > 0 && pendingWhitespace !== undefined) {
                pendingWhitespace = undefined;
            }

            for (const comment of part.comments) {
                if (comment.ownLine) {
                    appendLine(comment.indent, comment.text);
                } else if (comment.text.startsWith("//")) {
                    if (result.length > 0 && !result.endsWith(continuationIndent)) {
                        result = result.replace(/[ \t]+$/, "") + (comment.leadingWhitespace || " ") + comment.text
                            + this.lineEnding + continuationIndent;
                    } else {
                        appendLine(comment.leadingWhitespace, comment.text);
                    }
                } else {
                    appendInline(comment.text);
                }
            }

            if (part.text !== undefined) {
                appendInline(part.text, part.leadingWhitespace);
                if (part.trailingWhitespace !== undefined) {
                    pendingWhitespace = part.trailingWhitespace;
                }
            }
        }

        if (result.endsWith(continuationIndent)) {
            result = result.substring(0, result.length - continuationIndent.length);
        }

        if (result.endsWith(this.lineEnding) && pendingWhitespace === undefined) {
            result = result.substring(0, result.length - this.lineEnding.length);
        }

        return {
            text: result,
            leadingWhitespace: explicitLeadingWhitespace,
            trailingWhitespace: pendingWhitespace,
        };
    }

    private appendTrailingComments(text: string, comments: ILegacyComment[]): string {
        let result = text;
        for (const comment of comments) {
            if (result.length === 0) {
                result = `${comment.ownLine ? comment.indent : comment.leadingWhitespace}${comment.text}`;
            } else if (comment.ownLine) {
                result = `${result}${this.lineEnding}${comment.indent}${comment.text}`;
            } else {
                result = `${result}${comment.leadingWhitespace || " "}${comment.text}`;
            }
        }

        return result;
    }

    private appendSyntheticComments(text: string, extra: string[], continuationIndent: string): string {
        let result = text;
        for (const comment of extra) {
            if (result.length === 0) {
                result = comment;
            } else if (this.endsWithLineComment(result)) {
                result = `${result}${this.lineEnding}${continuationIndent}${comment}`;
            } else {
                result = `${result} ${comment}`;
            }
        }

        return result;
    }

    private joinBlockAlternatives(alternatives: IAssembledText[], continuationIndent: string): string {
        let result = "";
        let pendingWhitespace: string | undefined;
        for (let i = 0; i < alternatives.length; i++) {
            const alternative = alternatives[i];
            if (i > 0) {
                if (pendingWhitespace !== undefined) {
                    result += pendingWhitespace;
                } else {
                    result += this.endsWithLineComment(result)
                        ? `${this.lineEnding}${continuationIndent}`
                        : " ";
                }

                result += "|";
                result += alternative.leadingWhitespace ?? " ";
            } else if (alternative.leadingWhitespace !== undefined) {
                result += alternative.leadingWhitespace;
            }

            result += alternative.text;
            pendingWhitespace = alternative.trailingWhitespace;
        }

        if (pendingWhitespace !== undefined) {
            result += pendingWhitespace;
        }

        return result;
    }

    private endsWithLineComment(text: string): boolean {
        let inBlockComment = false;
        let inSingleQuote = false;
        let inDoubleQuote = false;
        let endsWithLineComment = false;

        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            const next = text[i + 1];
            if (char === "\n" || char === "\r") {
                endsWithLineComment = false;
                inSingleQuote = false;
                inDoubleQuote = false;

                continue;
            }

            if (inBlockComment) {
                if (char === "*" && next === "/") {
                    inBlockComment = false;
                    i++;
                }

                continue;
            }

            if (inSingleQuote) {
                if (char === "\\") {
                    i++;
                } else if (char === "'") {
                    inSingleQuote = false;
                }

                continue;
            }

            if (inDoubleQuote) {
                if (char === "\\") {
                    i++;
                } else if (char === "\"") {
                    inDoubleQuote = false;
                }

                continue;
            }

            if (char === "'") {
                inSingleQuote = true;
            } else if (char === "\"") {
                inDoubleQuote = true;
            } else if (char === "/" && next === "*") {
                inBlockComment = true;
                i++;
            } else if (char === "/" && next === "/") {
                endsWithLineComment = true;
                while (i < text.length && text[i] !== "\n" && text[i] !== "\r") {
                    i++;
                }

                i--;
            } else {
                endsWithLineComment = false;
            }
        }

        return endsWithLineComment;
    }

    private sanitizeCommentText(text: string): string {
        return text.replace(/\s+/g, " ").replace(/\*\//g, "* /").trim();
    }

    private sourceForBlock(block: ILegacyBlockAtom): string {
        return block.alternatives.map((alternative) => {
            return alternative.elements.map((element) => {
                if (element.atom.kind === "literal") {
                    return element.atom.text;
                }

                if (element.atom.kind === "range") {
                    return `${element.atom.from}..${element.atom.to}`;
                }

                if (element.atom.kind === "charSet") {
                    return element.atom.text;
                }

                if (element.atom.kind === "reference") {
                    return element.atom.name;
                }

                return "";
            }).join(" ");
        }).join(" | ");
    }

    private addReport(severity: GrammarConversionSeverity, line: number, title: string, detail: string): void {
        this.report.push({ severity, line, title, detail });
    }

    private tryLexerCommand(rawAction: string): string | undefined {
        let text = rawAction.trim();
        if (text.startsWith("{{") && text.endsWith("}}")) {
            text = text.substring(2, text.length - 2).trim();
        } else if (text.startsWith("{") && text.endsWith("}")) {
            text = text.substring(1, text.length - 1).trim();
        }

        text = text.replace(/\s+/g, " ");
        const skipPattern = /^(?:this\.)?(?:\$)?skip\(\s*\)\s*;?$/;
        const bareSkipPattern = /^\$?skip\s*;?$/;
        const morePattern = /^(?:this\.)?(?:\$)?more\(\s*\)\s*;?$/;
        const bareMorePattern = /^\$?more\s*;?$/;
        if (skipPattern.test(text) || bareSkipPattern.test(text)) {
            return "skip";
        }

        if (morePattern.test(text) || bareMorePattern.test(text)) {
            return "more";
        }

        const channelMatch = /^\$channel\s*=\s*(?:Token\.)?(HIDDEN|HIDDEN_CHANNEL|DEFAULT_TOKEN_CHANNEL)\s*;?$/.exec(
            text,
        );
        if (channelMatch) {
            return channelMatch[1] === "DEFAULT_TOKEN_CHANNEL"
                ? "channel(DEFAULT_TOKEN_CHANNEL)"
                : "channel(HIDDEN)";
        }

        const typeMatch = /^\$type\s*=\s*([A-Za-z_][\w.]*)\s*;?$/.exec(text);
        if (typeMatch) {
            return this.typeCommand(typeMatch[1]);
        }

        const setTypeMatch = /^(?:this\.)?(?:\$)?setType\(\s*([A-Za-z_][\w.]*)\s*\)\s*;?$/.exec(text);
        if (setTypeMatch) {
            return this.typeCommand(setTypeMatch[1]);
        }

        return undefined;
    }

    private typeCommand(tokenName: string): string {
        const name = tokenName.startsWith("Token.") ? tokenName.substring("Token.".length) : tokenName;
        if (name === "SKIP") {
            return "skip";
        }

        if (name === "EOF_TYPE") {
            return "type(EOF)";
        }

        return `type(${name})`;
    }

    private convertCaseInsensitiveLiteral(raw: string): IConvertedLiteral {
        const quote = raw.charAt(0);
        const malformed = (reason: string): IConvertedLiteral => {
            return {
                text: raw,
                multiElement: false,
                safe: false,
                reason,
            };
        };

        if ((quote !== "'" && quote !== "\"") || raw.length < 3 || !raw.endsWith(quote)) {
            return malformed("malformed string literal");
        }

        const inner = raw.substring(1, raw.length - 1);
        if (inner.length === 0) {
            return malformed("empty string literal");
        }

        const parts: string[] = [];
        let index = 0;
        while (index < inner.length) {
            const char = inner.charAt(index);
            if (char === "\\") {
                const match = /^\\(?:u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[0-7]{1,3}|.)/.exec(
                    inner.substring(index),
                );
                if (!match) {
                    return malformed("invalid escape sequence");
                }

                const escape = match[0];
                index += escape.length;
                const replacement = LegacyAntlrConverter.simpleEscapes.get(escape);
                if (replacement === undefined) {
                    return malformed(`escape sequence '${escape}' cannot be case-folded safely`);
                }

                parts.push(replacement);

                continue;
            }

            const codePoint = inner.codePointAt(index);
            if (codePoint === undefined) {
                break;
            }

            const value = String.fromCodePoint(codePoint);
            index += value.length;
            if (/^[A-Za-z]$/.test(value)) {
                parts.push(`[${value.toLowerCase()}${value.toUpperCase()}]`);
            } else if (codePoint > 0x7F) {
                return malformed(`non-ASCII character '${value}' cannot be case-folded safely`);
            } else {
                parts.push(`'${this.escapeSingleQuoted(value)}'`);
            }
        }

        return {
            text: parts.join(" "),
            multiElement: parts.length > 1,
            safe: true,
        };
    }

    private normalizeLiteralQuotes(raw: string): string {
        const quote = raw.charAt(0);
        if ((quote !== "'" && quote !== "\"") || raw.length < 3 || !raw.endsWith(quote)) {
            return raw;
        }

        const inner = this.normalizeOctalEscapes(raw.substring(1, raw.length - 1));
        let result = "'";
        let index = 0;
        while (index < inner.length) {
            const char = inner.charAt(index);
            if (char === "\\" && index + 1 < inner.length) {
                const next = inner.charAt(index + 1);
                if (next === "\"" || next === ">") {
                    result += next;
                } else if (next === "'") {
                    result += "\\'";
                } else {
                    result += `\\${next}`;
                }

                index += 2;

                continue;
            }

            if (char === "'") {
                result += "\\'";
            } else {
                result += char;
            }

            index++;
        }

        return `${result}'`;
    }

    private singleCharSetContent(raw: string): string | undefined {
        const quote = raw.charAt(0);
        if ((quote !== "'" && quote !== "\"") || raw.length < 3 || !raw.endsWith(quote)) {
            return undefined;
        }

        const inner = this.normalizeOctalEscapes(raw.substring(1, raw.length - 1));
        if (inner.length === 1) {
            return this.escapeCharSetChar(inner);
        }

        if (inner.length === 0) {
            return undefined;
        }

        const match = /^\\(?:u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[0-7]{1,3}|.)$/.exec(inner);
        if (!match) {
            return undefined;
        }

        if (inner === "\\'" || inner === "\\\"") {
            return this.escapeCharSetChar(inner.charAt(1));
        }

        return inner;
    }

    private normalizeOctalEscapes(text: string): string {
        let result = "";
        let index = 0;
        while (index < text.length) {
            const char = text.charAt(index);
            if (char === "\\" && index + 1 < text.length) {
                const next = text.charAt(index + 1);
                if (next >= "0" && next <= "7") {
                    let end = index + 1;
                    let digits = "";
                    while (end < text.length && digits.length < 3
                        && text.charAt(end) >= "0" && text.charAt(end) <= "7") {
                        digits += text.charAt(end);
                        end++;
                    }

                    const value = Number.parseInt(digits, 8);
                    if (value <= 0xFF) {
                        result += `\\u${value.toString(16).padStart(4, "0")}`;
                        index = end;

                        continue;
                    }
                }

                result += char;
                if (index + 1 < text.length) {
                    result += next;
                }

                index += 2;

                continue;
            }

            result += char;
            index++;
        }

        return result;
    }

    private escapeCharSetChar(char: string): string {
        if (char === "\n") {
            return "\\n";
        }

        if (char === "\r") {
            return "\\r";
        }

        if (char === "\t") {
            return "\\t";
        }

        if (char === "\\" || char === "]" || char === "-" || char === "^" || char === "[") {
            return `\\${char}`;
        }

        return char;
    }

    private escapeSingleQuoted(char: string): string {
        if (char === "'") {
            return "\\'";
        }

        if (char === "\\") {
            return "\\\\";
        }

        if (char === "\n") {
            return "\\n";
        }

        if (char === "\r") {
            return "\\r";
        }

        if (char === "\t") {
            return "\\t";
        }

        return char;
    }

    private charSetBlockContent(block: ILegacyBlockAtom): string | undefined {
        const parts: string[] = [];
        for (const alternative of block.alternatives) {
            if (alternative.elements.length !== 1 || alternative.rewrite || alternative.astSuppressed) {
                return undefined;
            }

            const element = alternative.elements[0];
            if (element.label !== undefined || element.suffix !== undefined || element.astOperators.length > 0) {
                return undefined;
            }

            if (element.atom.kind === "literal") {
                const content = this.singleCharSetContent(element.atom.text);
                if (content === undefined) {
                    return undefined;
                }

                parts.push(content);

                continue;
            }

            if (element.atom.kind === "range") {
                const from = this.singleCharSetContent(element.atom.from);
                const to = this.singleCharSetContent(element.atom.to);
                if (from === undefined || to === undefined) {
                    return undefined;
                }

                parts.push(`${from}-${to}`);

                continue;
            }

            if (element.atom.kind === "charSet" && element.atom.text.startsWith("[")
                && element.atom.text.endsWith("]")) {
                parts.push(element.atom.text.substring(1, element.atom.text.length - 1));

                continue;
            }

            return undefined;
        }

        return parts.join("");
    }
}
