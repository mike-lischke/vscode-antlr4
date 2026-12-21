/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import {
    LegacyGrammarLexer, LegacyTokenKind,
} from "./LegacyGrammarLexer.js";
import type { ILegacyComment, ILegacyToken } from "./LegacyGrammarLexer.js";

export type LegacyGrammarVersion = "antlr2" | "antlr3";
export type LegacyGrammarKind = "combined" | "lexer" | "parser" | "tree";

export interface ILegacyParseIssue {
    line: number;
    message: string;
}

export interface ILegacyOption {
    name: string;
    value: string;
    line: number;
    comments?: ILegacyComment[];
    trailingComments?: ILegacyComment[];
}

export interface ILegacyImport {
    name: string;
    alias?: string;
    line: number;
}

export interface ILegacyTokenDeclaration {
    name: string;
    literal?: string;
    literalOnly?: boolean;
    options?: string;
    line: number;
    comments?: ILegacyComment[];
    trailingComments?: ILegacyComment[];
}

export interface ILegacyScopeDeclaration {
    name: string;
    text: string;
    line: number;
    comments: ILegacyComment[];
}

export interface ILegacyGrammarAction {
    target: string;
    name: string;
    label?: string;
    text: string;
    line: number;
    comments: ILegacyComment[];
    prefixWhitespace: string;
    leadingWhitespace: string;
    trailingWhitespace: string;
}

export interface ILegacyRuleAction {
    name: string;
    text: string;
    line: number;
    comments: ILegacyComment[];
    prefixWhitespace: string;
    leadingWhitespace: string;
    trailingWhitespace: string;
}

export interface ILegacyExceptionClause {
    kind: "catch" | "finally";
    text: string;
    line: number;
}

export interface ILegacyRewrite {
    text: string;
    line: number;
    comments: ILegacyComment[];
}

export interface ILegacyReferenceAtom {
    kind: "reference";
    name: string;
    qualified?: string;
    arguments?: string;
    line: number;
}

export interface ILegacyLiteralAtom {
    kind: "literal";
    text: string;
    line: number;
}

export interface ILegacyCharSetAtom {
    kind: "charSet";
    text: string;
    line: number;
}

export interface ILegacyRangeAtom {
    kind: "range";
    from: string;
    to: string;
    line: number;
}

export interface ILegacyWildcardAtom {
    kind: "wildcard";
    line: number;
}

export interface ILegacyNotSetAtom {
    kind: "notSet";
    target: ILegacyAtom;
    line: number;
}

export interface ILegacyBlockAtom {
    kind: "block";
    alternatives: ILegacyAlternative[];
    options: ILegacyOption[];
    actions: ILegacyRuleAction[];
    nonGreedy: boolean;
    line: number;
}

export interface ILegacyActionAtom {
    kind: "action";
    text: string;
    forced: boolean;
    line: number;
    leadingWhitespace: string;
    trailingWhitespace: string;
}

export interface ILegacyPredicateAtom {
    kind: "predicate";
    text: string;
    gated: boolean;
    line: number;
    leadingWhitespace: string;
    trailingWhitespace: string;
}

export interface ILegacySyntacticPredicateAtom {
    kind: "syntacticPredicate";
    text: string;
    line: number;
}

export interface ILegacyTreeSpecAtom {
    kind: "treeSpec";
    elements: ILegacyElement[];
    line: number;
}

export interface ILegacyRawAtom {
    kind: "raw";
    text: string;
    line: number;
}

export type ILegacyAtom = ILegacyReferenceAtom | ILegacyLiteralAtom | ILegacyCharSetAtom | ILegacyRangeAtom
    | ILegacyWildcardAtom | ILegacyNotSetAtom | ILegacyBlockAtom | ILegacyActionAtom | ILegacyPredicateAtom
    | ILegacySyntacticPredicateAtom | ILegacyTreeSpecAtom | ILegacyRawAtom;

export interface ILegacyElement {
    label?: string;
    labelOperator?: "=" | "+=";
    secondaryLabel?: string;
    atom: ILegacyAtom;
    suffix?: string;
    astOperators: string[];
    elementOptions?: string;
    line: number;
    comments: ILegacyComment[];
}

export interface ILegacyAlternative {
    elements: ILegacyElement[];
    rewrite?: ILegacyRewrite;
    astSuppressed: boolean;
    exceptions: ILegacyExceptionClause[];
    line: number;
    comments: ILegacyComment[];
    trailingComments: ILegacyComment[];
}

export interface ILegacyRule {
    kind: "lexer" | "parser";
    name: string;
    modifier?: "fragment" | "protected" | "public" | "private";
    args?: string;
    returns?: string;
    throws?: string[];
    options: ILegacyOption[];
    scopes: ILegacyScopeDeclaration[];
    actions: ILegacyRuleAction[];
    alternatives: ILegacyAlternative[];
    exceptions: ILegacyExceptionClause[];
    astSuppressed: boolean;
    line: number;
    comments: ILegacyComment[];
    colonComments: ILegacyComment[];
    trailingComments: ILegacyComment[];
}

export interface ILegacyGrammar {
    version: LegacyGrammarVersion;
    kind: LegacyGrammarKind;
    name: string;
    nameExplicit: boolean;
    comments: ILegacyComment[];
    options: ILegacyOption[];
    imports: ILegacyImport[];
    tokenDeclarations: ILegacyTokenDeclaration[];
    scopeDeclarations: ILegacyScopeDeclaration[];
    actions: ILegacyGrammarAction[];
    rules: ILegacyRule[];
    trailingComments: ILegacyComment[];
    issues: ILegacyParseIssue[];
}

/** Parses the ANTLR v2/v3 grammar notation into a tolerant model for conversion. */
export class LegacyGrammarParser {
    private readonly tokens: ILegacyToken[];
    private readonly source: string;
    private index = 0;
    private currentClassKind: LegacyGrammarKind | undefined;
    private readonly classKinds = new Set<LegacyGrammarKind>();
    private pendingComments: ILegacyComment[] = [];
    private readonly pendingClassActions: Array<{ token: ILegacyToken; comments: ILegacyComment[]; }> = [];
    private readonly grammar: ILegacyGrammar = {
        version: "antlr3",
        kind: "combined",
        name: "",
        nameExplicit: false,
        comments: [],
        options: [],
        imports: [],
        tokenDeclarations: [],
        scopeDeclarations: [],
        actions: [],
        rules: [],
        trailingComments: [],
        issues: [],
    };

    public constructor(source: string) {
        this.source = source;
        this.tokens = new LegacyGrammarLexer(source).tokenize();
    }

    public parse(): ILegacyGrammar {
        while (this.peek().kind !== LegacyTokenKind.Eof) {
            const comments = [...this.pendingComments, ...this.takeComments()];
            this.pendingComments = [];
            const token = this.peek();

            if (token.kind === LegacyTokenKind.Unknown) {
                this.issue(token, `Unexpected token '${token.text}'.`);
                this.index++;

                continue;
            }

            if (this.isGrammarDeclarationStart()) {
                this.parseGrammarDeclaration(comments);

                continue;
            }

            if (this.isKeyword("class") || this.isKeyword("lexclass")) {
                this.parseClass(comments);

                continue;
            }

            if (this.isKeyword("header")) {
                this.parseV2Header(comments);

                continue;
            }

            if (this.isKeyword("options")) {
                this.grammar.options.push(...this.parseOptionsBlock());
                this.pendingComments.push(...comments);

                continue;
            }

            if (this.isKeyword("import")) {
                this.grammar.imports.push(...this.parseImports());
                this.pendingComments.push(...comments);

                continue;
            }

            if (this.isKeyword("tokens")) {
                this.grammar.tokenDeclarations.push(...this.parseTokensBlock());
                this.pendingComments.push(...comments);

                continue;
            }

            if (this.isKeyword("scope")) {
                this.grammar.scopeDeclarations.push(this.parseGrammarScope(comments));

                continue;
            }

            if (token.kind === LegacyTokenKind.At) {
                const action = this.parseGrammarAction(comments);
                if (action) {
                    this.grammar.actions.push(action);
                }

                continue;
            }

            if (token.kind === LegacyTokenKind.Action) {
                this.index++;
                if (this.peek().kind === LegacyTokenKind.Identifier
                    && (this.peek().text === "class" || this.peek().text === "lexclass")) {
                    this.pendingClassActions.push({ token, comments });
                } else if (this.currentClassKind !== undefined) {
                    this.grammar.actions.push({
                        target: this.currentClassKind === "lexer" ? "lexer" : "parser",
                        name: "members",
                        text: token.text,
                        line: token.line,
                        comments,
                        prefixWhitespace: this.whitespaceBefore(token.start),
                        leadingWhitespace: " ",
                        trailingWhitespace: this.whitespaceAfter(token.end),
                    });
                } else {
                    this.grammar.actions.push({
                        target: "leading",
                        name: "header",
                        text: token.text,
                        line: token.line,
                        comments,
                        prefixWhitespace: this.whitespaceBefore(token.start),
                        leadingWhitespace: " ",
                        trailingWhitespace: this.whitespaceAfter(token.end),
                    });
                }

                continue;
            }

            if (this.isRuleStart()) {
                this.grammar.rules.push(this.parseRule(comments));

                continue;
            }

            this.issue(token, `Unexpected token '${token.text}' at grammar level.`);
            this.index++;
        }

        this.grammar.trailingComments = [...this.pendingComments, ...this.takeComments()];

        return this.grammar;
    }

    private parseGrammarDeclaration(comments: ILegacyComment[]): void {
        let kind: LegacyGrammarKind = "combined";
        const first = this.peek();
        if (first.text === "lexer" || first.text === "parser" || first.text === "tree") {
            kind = first.text === "tree" ? "tree" : first.text;
            this.index++;
        }

        if (this.isKeyword("grammar")) {
            this.index++;
        } else {
            this.issue(this.peek(), "Expected 'grammar'.");
        }

        const nameToken = this.consumeIdentifier("grammar name");
        if (nameToken) {
            this.grammar.name = nameToken.text;
            this.grammar.nameExplicit = true;
        }

        let declarationComments: ILegacyComment[] = [];
        if (this.peek().kind === LegacyTokenKind.Semicolon) {
            declarationComments = this.takeComments();
            this.index++;
        } else {
            this.issue(this.peek(), "Expected ';' after grammar declaration.");
        }

        this.grammar.version = "antlr3";
        this.grammar.kind = kind;
        this.grammar.comments.push(...comments, ...declarationComments);
    }

    private parseClass(comments: ILegacyComment[]): void {
        const classToken = this.peek();
        const isLexClass = classToken.text === "lexclass";
        this.index++;
        const nameToken = this.consumeIdentifier("class name");
        const baseParts: string[] = [];
        let kind: LegacyGrammarKind = "parser";
        if (isLexClass) {
            kind = "lexer";
        } else if (this.isKeyword("extends")) {
            this.index++;
            while (this.peek().kind === LegacyTokenKind.Identifier) {
                baseParts.push(this.peek().text);
                this.index++;
                if (this.peek().kind === LegacyTokenKind.Dot) {
                    this.index++;
                    continue;
                }

                break;
            }

            const baseName = (baseParts[baseParts.length - 1] ?? "").toLowerCase();
            if (baseName === "lexer") {
                kind = "lexer";
            } else if (baseName === "treeparser") {
                kind = "tree";
            } else if (baseName !== "parser") {
                this.issue(classToken, `Unknown class base type '${baseParts.join(".")}'.`);
            }
        }

        if (this.peek().kind === LegacyTokenKind.LParen) {
            const open = this.peek();
            const start = open.start;
            const end = this.consumeBalancedGroup();
            this.grammar.options.push({
                name: "superClass",
                value: this.source.substring(start, end),
                line: open.line,
            });
        }

        if (this.peek().kind === LegacyTokenKind.Semicolon) {
            this.index++;
        } else {
            this.issue(this.peek(), "Expected ';' after class declaration.");
        }

        this.currentClassKind = kind;
        this.classKinds.add(kind);
        this.grammar.version = "antlr2";
        this.updateGrammarKind();
        if (nameToken) {
            if (!this.grammar.nameExplicit || kind === "parser") {
                this.grammar.name = nameToken.text;
                this.grammar.nameExplicit = true;
            }
        }
        this.grammar.comments.push(...comments);
        for (const pending of this.pendingClassActions) {
            this.grammar.actions.push({
                target: kind === "lexer" ? "lexer" : "parser",
                name: "header",
                text: pending.token.text,
                line: pending.token.line,
                comments: pending.comments,
                prefixWhitespace: this.whitespaceBefore(pending.token.start),
                leadingWhitespace: " ",
                trailingWhitespace: this.whitespaceAfter(pending.token.end),
            });
        }
        this.pendingClassActions.length = 0;
    }

    private updateGrammarKind(): void {
        if (this.classKinds.has("tree")) {
            this.grammar.kind = "tree";
        } else if (this.classKinds.has("parser") && this.classKinds.has("lexer")) {
            this.grammar.kind = "combined";
        } else if (this.classKinds.has("lexer")) {
            this.grammar.kind = "lexer";
        } else {
            this.grammar.kind = "parser";
        }
    }

    private parseV2Header(comments: ILegacyComment[]): void {
        const token = this.peek();
        this.index++;
        let label: string | undefined;
        if (this.peek().kind === LegacyTokenKind.StringLiteral) {
            label = this.peek().text;
            this.index++;
        }

        if (this.peek().kind === LegacyTokenKind.Action) {
            const action = this.peek();
            const actionComments = this.takeComments();
            this.index++;
            this.grammar.actions.push({
                target: "v2Header",
                name: "header",
                label,
                text: action.text,
                line: token.line,
                comments: [...comments, ...actionComments],
                prefixWhitespace: this.whitespaceBefore(token.start),
                leadingWhitespace: this.whitespaceBefore(action.start),
                trailingWhitespace: this.whitespaceAfter(action.end),
            });
        } else {
            this.issue(this.peek(), "Expected action block after 'header'.");
            this.pendingComments.push(...comments);
        }
    }

    private parseGrammarAction(comments: ILegacyComment[]): ILegacyGrammarAction | undefined {
        const at = this.peek();
        this.index++;
        const first = this.consumeIdentifier("action name");
        if (!first) {
            this.pendingComments.push(...comments);

            return undefined;
        }

        let target = "";
        let name = first.text;
        if (this.peek().kind === LegacyTokenKind.DoubleColon) {
            this.index++;
            target = name;
            const second = this.consumeIdentifier("action name");
            if (second) {
                name = second.text;
            } else {
                this.pendingComments.push(...comments);

                return undefined;
            }
        }

        if (this.peek().kind !== LegacyTokenKind.Action) {
            this.issue(this.peek(), `Expected action block after @${target ? `${target}::` : ""}${name}.`);
            this.pendingComments.push(...comments);

            return undefined;
        }

        const action = this.peek();
        const actionComments = this.takeComments();
        this.index++;

        return {
            target,
            name,
            text: action.text,
            line: at.line,
            comments: [...comments, ...actionComments],
            prefixWhitespace: this.whitespaceBefore(at.start),
            leadingWhitespace: this.whitespaceBefore(action.start),
            trailingWhitespace: this.whitespaceAfter(action.end),
        };
    }

    private parseOptionsBlock(): ILegacyOption[] {
        const optionsToken = this.peek();
        this.index++;
        if (this.peek().kind !== LegacyTokenKind.Action) {
            this.issue(this.peek(), "Expected option block after 'options'.");

            return [];
        }

        const block = this.peek();
        this.index++;

        return this.parseOptionEntries(block, optionsToken.line);
    }

    private parseOptionEntries(block: ILegacyToken, keywordLine: number): ILegacyOption[] {
        const result: ILegacyOption[] = [];
        if (!block.text.startsWith("{") || !block.text.endsWith("}")) {
            this.issue(block, "Malformed option block.");

            return result;
        }

        const raw = block.text;
        const innerStart = 1;
        const innerEnd = raw.length - 1;
        let index = innerStart;
        let pendingComments: ILegacyComment[] = [];
        while (index < innerEnd) {
            const leadingComments = [...pendingComments];
            pendingComments = [];
            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
            if (index >= innerEnd) {
                if (leadingComments.length > 0 && result.length > 0) {
                    const last = result[result.length - 1];
                    last.trailingComments = [...(last.trailingComments ?? []), ...leadingComments];
                }

                break;
            }

            if (raw[index] === ";") {
                index++;

                continue;
            }

            const entryStart = index;
            const nameStart = index;
            while (index < innerEnd && /[\p{L}\p{Nd}_.-]/u.test(raw[index])) {
                index++;
            }

            const name = raw.substring(nameStart, index).trim();
            if (name.length === 0) {
                index++;

                continue;
            }

            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
            let value = "";
            if (raw[index] === "=") {
                index++;
                index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
                const valueStart = index;
                index = this.scanRawOptionValue(raw, index, innerEnd);
                value = raw.substring(valueStart, index).trim();
            }

            if (raw[index] === ";") {
                index++;
            }

            const entryLine = keywordLine + this.countNewlines(raw, entryStart);
            const afterComments: ILegacyComment[] = [];
            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, afterComments);
            const trailingComments: ILegacyComment[] = [];
            for (const comment of afterComments) {
                if (!comment.ownLine && comment.line === entryLine) {
                    trailingComments.push(comment);
                } else {
                    pendingComments.push(comment);
                }
            }

            result.push({
                name,
                value,
                line: entryLine,
                comments: leadingComments,
                trailingComments,
            });
        }

        return result;
    }

    private parseTokensBlock(): ILegacyTokenDeclaration[] {
        const keywordLine = this.peek().line;
        this.index++;
        if (this.peek().kind !== LegacyTokenKind.Action) {
            this.issue(this.peek(), "Expected token block after 'tokens'.");

            return [];
        }

        const block = this.peek();
        this.index++;
        const result: ILegacyTokenDeclaration[] = [];
        if (!block.text.startsWith("{") || !block.text.endsWith("}")) {
            this.issue(block, "Malformed token block.");

            return result;
        }

        const raw = block.text;
        const innerEnd = raw.length - 1;
        let index = 1;
        let pendingComments: ILegacyComment[] = [];
        while (index < innerEnd) {
            const leadingComments = [...pendingComments];
            pendingComments = [];
            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
            if (index >= innerEnd) {
                if (leadingComments.length > 0 && result.length > 0) {
                    const last = result[result.length - 1];
                    last.trailingComments = [...(last.trailingComments ?? []), ...leadingComments];
                }

                break;
            }

            if (raw[index] === ";" || raw[index] === ",") {
                index++;

                continue;
            }

            const entryStart = index;
            let literalOnly = false;
            let name: string;
            if (raw[index] === "'" || raw[index] === "\"") {
                const end = this.scanRawQuoted(raw, index, innerEnd);
                name = raw.substring(index, end);
                index = end;
                literalOnly = true;
            } else {
                const nameStart = index;
                while (index < innerEnd && /[\p{L}\p{Nd}_]/u.test(raw[index])) {
                    index++;
                }

                name = raw.substring(nameStart, index).trim();
            }

            if (name.length === 0) {
                index++;

                continue;
            }

            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
            let literal: string | undefined;
            if (raw[index] === "=") {
                index++;
                index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
                const valueStart = index;
                index = this.scanRawTokenValue(raw, index, innerEnd);
                literal = raw.substring(valueStart, index).trim();
            }

            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
            let options: string | undefined;
            if (raw[index] === "<") {
                const end = this.scanRawAngleGroup(raw, index, innerEnd);
                options = raw.substring(index, end);
                index = end;
            }

            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, leadingComments);
            if (raw[index] === ";" || raw[index] === ",") {
                index++;
            }

            const entryLine = keywordLine + this.countNewlines(raw, entryStart);
            const afterComments: ILegacyComment[] = [];
            index = this.skipRawTrivia(raw, index, innerEnd, block, keywordLine, afterComments);
            const trailingComments: ILegacyComment[] = [];
            for (const comment of afterComments) {
                if (!comment.ownLine && comment.line === entryLine) {
                    trailingComments.push(comment);
                } else {
                    pendingComments.push(comment);
                }
            }

            result.push({
                name,
                literal,
                literalOnly: literalOnly ? true : undefined,
                options,
                line: entryLine,
                comments: leadingComments,
                trailingComments,
            });
        }

        return result;
    }

    private parseImports(): ILegacyImport[] {
        const result: ILegacyImport[] = [];
        this.index++;
        while (this.peek().kind === LegacyTokenKind.Identifier) {
            const first = this.peek();
            this.index++;
            let name = first.text;
            let alias: string | undefined;
            if (this.peek().kind === LegacyTokenKind.Equals) {
                this.index++;
                alias = name;
                const target = this.consumeIdentifier("imported grammar");
                if (target) {
                    name = target.text;
                }
            }

            result.push({
                name,
                alias,
                line: first.line,
            });

            if (this.peek().kind === LegacyTokenKind.Comma) {
                this.index++;

                continue;
            }

            break;
        }

        if (this.peek().kind === LegacyTokenKind.Semicolon) {
            this.index++;
        }

        return result;
    }

    private parseGrammarScope(comments: ILegacyComment[]): ILegacyScopeDeclaration {
        const scopeToken = this.peek();
        this.index++;
        const names: string[] = [];
        if (this.peek().kind === LegacyTokenKind.Identifier
            && this.peek().text !== "options"
            && this.peek().text !== "scope") {
            names.push(this.peek().text);
            this.index++;
            while (this.peek().kind === LegacyTokenKind.Comma) {
                this.index++;
                if (this.peek().kind === LegacyTokenKind.Identifier) {
                    names.push(this.peek().text);
                    this.index++;
                }
            }
        }

        const name = names.join(", ");
        let text = "";
        if (this.peek().kind === LegacyTokenKind.Action) {
            text = this.peek().text;
            this.index++;
        } else if (this.peek().kind === LegacyTokenKind.Semicolon) {
            this.index++;
        }

        return {
            name,
            text,
            line: scopeToken.line,
            comments,
        };
    }

    private parseRule(comments: ILegacyComment[]): ILegacyRule {
        const ruleStart = this.peek();
        let modifier: ILegacyRule["modifier"];
        if (this.peek().kind === LegacyTokenKind.Identifier
            && (this.peek().text === "fragment"
                || this.peek().text === "protected"
                || this.peek().text === "public"
                || this.peek().text === "private")
            && this.peek(1).kind === LegacyTokenKind.Identifier) {
            modifier = this.peek().text as ILegacyRule["modifier"];
            this.index++;
        }

        const nameToken = this.consumeIdentifier("rule name");
        const name = nameToken?.text ?? "";
        const kind = this.ruleKindForName(name);
        const rule: ILegacyRule = {
            kind,
            name,
            modifier,
            options: [],
            scopes: [],
            actions: [],
            alternatives: [],
            exceptions: [],
            astSuppressed: false,
            line: modifier ? ruleStart.line : nameToken?.line ?? ruleStart.line,
            comments,
            colonComments: [],
            trailingComments: [],
        };

        if (this.peek().kind === LegacyTokenKind.Bang) {
            rule.astSuppressed = true;
            this.index++;
        }

        if (this.peek().kind === LegacyTokenKind.Bracket) {
            rule.args = this.peek().text;
            this.index++;
        }

        if (this.isKeyword("returns")) {
            this.index++;
            if (this.peek().kind === LegacyTokenKind.Bracket) {
                rule.returns = this.peek().text;
                this.index++;
            } else {
                this.issue(this.peek(), "Expected return declaration after 'returns'.");
            }
        }

        if (this.isKeyword("throws")) {
            this.index++;
            const types: string[] = [];
            while (this.peek().kind === LegacyTokenKind.Identifier) {
                let type = this.peek().text;
                this.index++;
                while (this.peek().kind === LegacyTokenKind.Dot
                    && this.peek(1).kind === LegacyTokenKind.Identifier) {
                    this.index++;
                    type += `.${this.peek().text}`;
                    this.index++;
                }

                types.push(type);
                if (this.peek().kind === LegacyTokenKind.Comma) {
                    this.index++;

                    continue;
                }

                break;
            }

            rule.throws = types;
        }

        if (this.isKeyword("options")) {
            rule.options.push(...this.parseOptionsBlock());
        }

        while (this.isKeyword("scope")) {
            rule.scopes.push(this.parseGrammarScope(this.takeComments()));
        }

        while (this.peek().kind === LegacyTokenKind.At || this.peek().kind === LegacyTokenKind.Action) {
            if (this.peek().kind === LegacyTokenKind.Action) {
                const action = this.peek();
                const actionComments = this.takeComments();
                this.index++;
                rule.actions.push({
                    name: "init",
                    text: action.text,
                    line: action.line,
                    comments: actionComments,
                    prefixWhitespace: this.whitespaceBefore(action.start),
                    leadingWhitespace: " ",
                    trailingWhitespace: this.whitespaceAfter(action.end),
                });

                continue;
            }

            const actionComments = this.takeComments();
            const action = this.parseRuleAction(actionComments);
            if (action) {
                rule.actions.push(action);
            }
        }

        if (this.peek().kind === LegacyTokenKind.Colon) {
            rule.colonComments = this.takeComments();
            this.index++;
            rule.alternatives = this.parseAlternatives(LegacyTokenKind.Semicolon);
        } else {
            this.issue(this.peek(), `Expected ':' after rule '${name}'.`);
        }

        if (this.peek().kind === LegacyTokenKind.Semicolon) {
            const semicolonLine = this.peek().line;
            const semicolonComments = this.takeComments();
            if (rule.alternatives.length > 0) {
                rule.alternatives[rule.alternatives.length - 1].trailingComments.push(...semicolonComments);
            } else {
                rule.trailingComments.push(...semicolonComments);
            }

            this.index++;
            rule.trailingComments.push(...this.takeInlineComments(semicolonLine));
        } else {
            this.issue(this.peek(), `Expected ';' after rule '${name}'.`);
        }

        while (true) {
            if (this.isKeyword("catch")) {
                const clauseToken = this.peek();
                this.index++;
                let text = "catch";
                if (this.peek().kind === LegacyTokenKind.Bracket) {
                    text += ` ${this.peek().text}`;
                    this.index++;
                }

                if (this.peek().kind === LegacyTokenKind.Action) {
                    text += ` ${this.peek().text}`;
                    this.index++;
                }

                rule.exceptions.push({
                    kind: "catch",
                    text,
                    line: clauseToken.line,
                });

                continue;
            }

            if (this.isKeyword("finally")) {
                const clauseToken = this.peek();
                this.index++;
                let text = "finally";
                if (this.peek().kind === LegacyTokenKind.Action) {
                    text += ` ${this.peek().text}`;
                    this.index++;
                }

                rule.exceptions.push({
                    kind: "finally",
                    text,
                    line: clauseToken.line,
                });

                continue;
            }

            if (this.isKeyword("exception")) {
                const clauseToken = this.peek();
                this.index++;
                if (this.peek().kind === LegacyTokenKind.Bracket) {
                    const bracket = this.peek().text;
                    this.index++;
                    if (this.peek().kind === LegacyTokenKind.Action) {
                        const action = this.peek().text;
                        this.index++;
                        rule.exceptions.push({
                            kind: "catch",
                            text: `catch ${bracket} ${action}`,
                            line: clauseToken.line,
                        });
                    }
                }

                continue;
            }

            break;
        }

        return rule;
    }

    private ruleKindForName(name: string): "lexer" | "parser" {
        if (this.currentClassKind === "lexer") {
            return "lexer";
        }

        if (this.currentClassKind === "parser" || this.currentClassKind === "tree") {
            return "parser";
        }

        if (this.grammar.kind === "lexer") {
            return "lexer";
        }

        if (this.grammar.kind === "parser" || this.grammar.kind === "tree") {
            return "parser";
        }

        const first = name.charAt(0);

        return first >= "A" && first <= "Z" ? "lexer" : "parser";
    }

    private parseRuleAction(comments: ILegacyComment[] = []): ILegacyRuleAction | undefined {
        const at = this.peek();
        this.index++;
        const first = this.consumeIdentifier("rule action name");
        if (!first) {
            return undefined;
        }

        let name = first.text;
        if (this.peek().kind === LegacyTokenKind.DoubleColon) {
            this.index++;
            const second = this.consumeIdentifier("rule action name");
            if (second) {
                name = `${name}::${second.text}`;
            }
        }

        if (this.peek().kind !== LegacyTokenKind.Action) {
            this.issue(this.peek(), `Expected action block after @${name}.`);

            return {
                name,
                text: "",
                line: at.line,
                comments,
                prefixWhitespace: this.whitespaceBefore(at.start),
                leadingWhitespace: "",
                trailingWhitespace: "",
            };
        }

        const action = this.peek();
        const actionComments = this.takeComments();
        this.index++;

        return {
            name,
            text: action.text,
            line: at.line,
            comments: [...comments, ...actionComments],
            prefixWhitespace: this.whitespaceBefore(at.start),
            leadingWhitespace: this.whitespaceBefore(action.start),
            trailingWhitespace: this.whitespaceAfter(action.end),
        };
    }

    private parseAlternatives(stopKind: LegacyTokenKind,
        initialComments: ILegacyComment[] = []): ILegacyAlternative[] {
        const alternatives: ILegacyAlternative[] = [];
        let carry = initialComments;
        while (true) {
            const alternative = this.parseAlternative(stopKind, carry);
            alternatives.push(alternative);
            if (this.peek().kind === LegacyTokenKind.Pipe) {
                const pipeComments = this.takeComments();
                const inlineComments = pipeComments.filter((comment) => {
                    return !comment.ownLine;
                });
                const leadingComments = pipeComments.filter((comment) => {
                    return comment.ownLine;
                });
                if (inlineComments.length > 0 && alternatives.length > 0) {
                    alternatives[alternatives.length - 1].trailingComments.push(...inlineComments);
                }

                this.index++;
                carry = leadingComments;

                continue;
            }

            break;
        }

        return alternatives;
    }

    private parseAlternative(stopKind: LegacyTokenKind,
        extraComments: ILegacyComment[]): ILegacyAlternative {
        const comments = [...extraComments, ...this.takeComments()];
        const startToken = this.peek();
        const line = startToken.line;
        let astSuppressed = false;
        if (this.peek().kind === LegacyTokenKind.Bang) {
            astSuppressed = true;
            this.index++;
        }

        const elements: ILegacyElement[] = [];
        while (this.peek().kind !== LegacyTokenKind.Eof
            && this.peek().kind !== stopKind
            && this.peek().kind !== LegacyTokenKind.Pipe
            && this.peek().kind !== LegacyTokenKind.Arrow
            && !this.isKeyword("exception")) {
            const before = this.index;
            const element = this.parseElement();
            if (element) {
                elements.push(element);
            }

            if (this.index === before) {
                const unexpected = this.peek();
                this.issue(unexpected, `Unexpected token '${unexpected.text}' in alternative.`);
                this.index++;
            }
        }

        const exceptions = this.parseAlternativeExceptions();
        let rewrite: ILegacyRewrite | undefined;
        if (this.peek().kind === LegacyTokenKind.Arrow) {
            const arrow = this.peek();
            const rewriteComments = this.takeComments();
            this.index++;
            const text = this.captureRewrite(stopKind, arrow.end);
            rewrite = { text, line: arrow.line, comments: rewriteComments };
        }

        return {
            elements,
            rewrite,
            astSuppressed,
            exceptions,
            line,
            comments,
            trailingComments: [],
        };
    }

    private parseAlternativeExceptions(): ILegacyExceptionClause[] {
        const clauses: ILegacyExceptionClause[] = [];
        while (this.isKeyword("exception")) {
            const exceptionToken = this.peek();
            this.index++;
            let label = "";
            if (this.peek().kind === LegacyTokenKind.Bracket) {
                label = this.peek().text;
                this.index++;
            }

            let foundHandler = false;
            while (this.isKeyword("catch")) {
                const catchToken = this.peek();
                this.index++;
                let text = "catch";
                if (this.peek().kind === LegacyTokenKind.Bracket) {
                    text += ` ${this.peek().text}`;
                    this.index++;
                }

                if (this.peek().kind === LegacyTokenKind.Action) {
                    text += ` ${this.peek().text}`;
                    this.index++;
                }

                clauses.push({ kind: "catch", text, line: catchToken.line });
                foundHandler = true;
            }

            if (!foundHandler) {
                clauses.push({
                    kind: "catch",
                    text: `exception${label.length > 0 ? ` ${label}` : ""}`,
                    line: exceptionToken.line,
                });
            }
        }

        return clauses;
    }

    private captureRewrite(stopKind: LegacyTokenKind, start: number): string {
        let depth = 0;
        let end = start;
        while (this.peek().kind !== LegacyTokenKind.Eof) {
            const token = this.peek();
            if (depth === 0
                && (token.kind === LegacyTokenKind.Pipe
                    || token.kind === stopKind
                    || token.kind === LegacyTokenKind.Semicolon)) {
                break;
            }

            if (token.kind === LegacyTokenKind.LParen) {
                depth++;
            } else if (token.kind === LegacyTokenKind.RParen) {
                if (depth === 0) {
                    break;
                }

                depth--;
            }

            end = token.end;
            this.index++;
        }

        return this.source.substring(start, end).trim();
    }

    private parseElement(): ILegacyElement | undefined {
        const comments = this.takeComments();
        const line = this.peek().line;
        let label: string | undefined;
        let labelOperator: "=" | "+=" | undefined;
        let secondaryLabel: string | undefined;
        if (this.peek().kind === LegacyTokenKind.Identifier
            && this.peek(1).kind === LegacyTokenKind.Colon) {
            label = this.peek().text;
            labelOperator = "=";
            this.index += 2;
        } else if (this.peek().kind === LegacyTokenKind.Identifier
            && (this.peek(1).kind === LegacyTokenKind.Equals
                || this.peek(1).kind === LegacyTokenKind.PlusAssign)) {
            label = this.peek().text;
            labelOperator = this.peek(1).kind === LegacyTokenKind.Equals ? "=" : "+=";
            this.index += 2;
            if (this.peek().kind === LegacyTokenKind.Identifier
                && this.peek(1).kind === LegacyTokenKind.Colon) {
                secondaryLabel = this.peek().text;
                this.index += 2;
            }
        }

        const atom = this.parseAtom();
        if (!atom) {
            return undefined;
        }

        let suffix: string | undefined;
        let elementOptions: string | undefined;
        const astOperators: string[] = [];
        while (true) {
            const token = this.peek();
            if (token.kind === LegacyTokenKind.Question
                || token.kind === LegacyTokenKind.Star
                || token.kind === LegacyTokenKind.Plus) {
                if (suffix === undefined) {
                    suffix = token.text;
                    this.index++;
                    if (suffix !== "?" && this.peek().kind === LegacyTokenKind.Question
                        && this.peek().start === token.end) {
                        suffix += "?";
                        this.index++;
                    }
                } else {
                    break;
                }

                continue;
            }

            if (token.kind === LegacyTokenKind.Less) {
                const start = token.start;
                const end = this.consumeAngleGroup();
                elementOptions = this.source.substring(start, end);

                continue;
            }

            if (token.kind === LegacyTokenKind.Caret
                && this.peek(1).kind === LegacyTokenKind.LParen
                && this.peek(1).start === token.end) {
                break;
            }

            if (token.kind === LegacyTokenKind.Bang || token.kind === LegacyTokenKind.Caret) {
                astOperators.push(token.text);
                this.index++;

                continue;
            }

            break;
        }

        return {
            label,
            labelOperator,
            secondaryLabel,
            atom,
            suffix,
            astOperators,
            elementOptions,
            line,
            comments,
        };
    }

    private parseAtom(): ILegacyAtom | undefined {
        const token = this.peek();
        switch (token.kind) {
            case LegacyTokenKind.LParen: {
                return this.parseBlock();
            }

            case LegacyTokenKind.Tilde: {
                this.index++;
                const target = this.parseAtom();
                if (!target) {
                    this.issue(this.peek(), "Expected element after '~'.");

                    return { kind: "raw", text: "~", line: token.line };
                }

                return { kind: "notSet", target, line: token.line };
            }

            case LegacyTokenKind.StringLiteral: {
                this.index++;
                if (this.peek().kind === LegacyTokenKind.DotDot) {
                    this.index++;
                    if (this.peek().kind === LegacyTokenKind.StringLiteral) {
                        const to = this.peek();
                        this.index++;

                        return { kind: "range", from: token.text, to: to.text, line: token.line };
                    }

                    this.issue(this.peek(), "Expected character literal after '..'.");
                }

                return { kind: "literal", text: token.text, line: token.line };
            }

            case LegacyTokenKind.Bracket: {
                this.index++;

                return { kind: "charSet", text: token.text, line: token.line };
            }

            case LegacyTokenKind.Action: {
                return this.parseActionAtom();
            }

            case LegacyTokenKind.Identifier: {
                if (this.peek(1).kind === LegacyTokenKind.DotDot
                    && (this.peek(2).kind === LegacyTokenKind.Identifier
                        || this.peek(2).kind === LegacyTokenKind.StringLiteral)) {
                    this.index++;
                    this.index++;
                    const to = this.peek();
                    this.index++;

                    return { kind: "range", from: token.text, to: to.text, line: token.line };
                }

                return this.parseReferenceAtom();
            }

            case LegacyTokenKind.Caret: {
                if (this.peek(1).kind === LegacyTokenKind.LParen && this.peek(1).start === token.end) {
                    return this.parseTreeSpec();
                }

                return undefined;
            }

            case LegacyTokenKind.Dot: {
                this.index++;

                return { kind: "wildcard", line: token.line };
            }

            case LegacyTokenKind.Hash: {
                const start = token.start;
                this.index++;
                let end = token.end;
                if (this.peek().kind === LegacyTokenKind.LParen) {
                    end = this.consumeBalancedGroup();
                }

                return { kind: "raw", text: this.source.substring(start, end), line: token.line };
            }

            case LegacyTokenKind.Dollar: {
                const start = token.start;
                this.index++;
                let end = token.end;
                if (this.peek().kind === LegacyTokenKind.Identifier) {
                    end = this.peek().end;
                    this.index++;
                }

                return { kind: "raw", text: this.source.substring(start, end), line: token.line };
            }

            default: {
                return undefined;
            }
        }
    }

    private parseBlock(): ILegacyAtom {
        const open = this.peek();
        this.index++;
        const options: ILegacyOption[] = [];
        const actions: ILegacyRuleAction[] = [];
        let initialComments = this.takeComments();

        if (this.isKeyword("options") && this.peek(1).kind === LegacyTokenKind.Action) {
            options.push(...this.parseOptionsBlock());
            if (this.peek().kind === LegacyTokenKind.Action
                && this.peek(1).kind === LegacyTokenKind.Colon) {
                const action = this.peek();
                const actionComments = this.takeComments();
                this.index += 2;
                actions.push({
                    name: "",
                    text: action.text,
                    line: action.line,
                    comments: actionComments,
                    prefixWhitespace: this.whitespaceBefore(action.start),
                    leadingWhitespace: " ",
                    trailingWhitespace: this.whitespaceAfter(action.end),
                });
            } else if (this.peek().kind === LegacyTokenKind.Colon) {
                this.index++;
            }

            initialComments = [...initialComments, ...this.takeComments()];
        } else if (this.peek().kind === LegacyTokenKind.Action
            && this.peek(1).kind === LegacyTokenKind.Colon) {
            const action = this.peek();
            const actionComments = this.takeComments();
            this.index += 2;
            actions.push({
                name: "",
                text: action.text,
                line: action.line,
                comments: actionComments,
                prefixWhitespace: this.whitespaceBefore(action.start),
                leadingWhitespace: " ",
                trailingWhitespace: this.whitespaceAfter(action.end),
            });
            initialComments = [...initialComments, ...this.takeComments()];
        } else if (this.peek().kind === LegacyTokenKind.Colon) {
            this.index++;
            initialComments = [...initialComments, ...this.takeComments()];
        }

        while (this.peek().kind === LegacyTokenKind.At) {
            const action = this.parseRuleAction();
            if (action) {
                actions.push(action);
            }
        }

        if (actions.length > 0 && this.peek().kind === LegacyTokenKind.Colon) {
            this.index++;
            initialComments = [...initialComments, ...this.takeComments()];
        }

        const alternatives = this.parseAlternatives(LegacyTokenKind.RParen, initialComments);
        const nonGreedy = options.some((option) => {
            return option.name.toLowerCase() === "greedy" && option.value.toLowerCase() === "false";
        });
        if (this.peek().kind === LegacyTokenKind.RParen) {
            const closeComments = this.takeComments();
            this.index++;
            const last = alternatives[alternatives.length - 1];
            last.comments.push(...closeComments);

            if (this.peek().kind === LegacyTokenKind.Implies) {
                const implies = this.peek();
                this.index++;

                return {
                    kind: "syntacticPredicate",
                    text: this.source.substring(open.start, implies.end).trim(),
                    line: open.line,
                };
            }

            return {
                kind: "block",
                alternatives,
                options,
                actions,
                nonGreedy,
                line: open.line,
            };
        }

        this.issue(open, "Unterminated block; expected ')'.");

        return {
            kind: "block",
            alternatives,
            options,
            actions,
            nonGreedy,
            line: open.line,
        };
    }

    private parseTreeSpec(): ILegacyAtom {
        const caret = this.peek();
        const open = this.peek(1);
        this.index += 2;
        const elements: ILegacyElement[] = [];
        while (this.peek().kind !== LegacyTokenKind.Eof
            && this.peek().kind !== LegacyTokenKind.RParen) {
            const before = this.index;
            const element = this.parseElement();
            if (element) {
                elements.push(element);
            }

            if (this.index === before) {
                const unexpected = this.peek();
                this.issue(unexpected, `Unexpected token '${unexpected.text}' in tree spec.`);
                this.index++;
            }
        }

        if (this.peek().kind === LegacyTokenKind.RParen) {
            this.index++;
        } else {
            this.issue(open, "Unterminated tree spec; expected ')'.");
        }

        return {
            kind: "treeSpec",
            elements,
            line: caret.line,
        };
    }

    private parseActionAtom(): ILegacyAtom {
        const token = this.peek();
        this.index++;
        if (this.peek().kind === LegacyTokenKind.Question) {
            const question = this.peek();
            this.index++;
            let gated = false;
            let end = question.end;
            if (this.peek().kind === LegacyTokenKind.Implies) {
                gated = true;
                end = this.peek().end;
                this.index++;
            }

            return {
                kind: "predicate",
                text: token.text,
                gated,
                line: token.line,
                leadingWhitespace: this.whitespaceBefore(token.start),
                trailingWhitespace: this.whitespaceAfter(end),
            };
        }

        return {
            kind: "action",
            text: token.text,
            forced: token.text.startsWith("{{") && token.text.endsWith("}}"),
            line: token.line,
            leadingWhitespace: this.whitespaceBefore(token.start),
            trailingWhitespace: this.whitespaceAfter(token.end),
        };
    }

    private parseReferenceAtom(): ILegacyAtom {
        const token = this.peek();
        this.index++;
        let name = token.text;
        let qualified: string | undefined;
        if (this.peek().kind === LegacyTokenKind.Dot
            && this.peek().start === token.end
            && this.peek(1).kind === LegacyTokenKind.Identifier
            && this.peek(1).start === this.peek().end) {
            qualified = name;
            this.index++;
            name = this.peek().text;
            this.index++;
        }

        let args: string | undefined;
        if (this.peek().kind === LegacyTokenKind.Bracket) {
            args = this.peek().text;
            this.index++;
        }

        return {
            kind: "reference",
            name,
            qualified,
            arguments: args,
            line: token.line,
        };
    }

    private consumeAngleGroup(): number {
        let depth = 0;
        let end = this.peek().end;
        while (this.peek().kind !== LegacyTokenKind.Eof) {
            const token = this.peek();
            if (token.kind === LegacyTokenKind.Less) {
                depth++;
            } else if (token.kind === LegacyTokenKind.Greater) {
                depth--;
            }

            end = token.end;
            this.index++;
            if (depth === 0) {
                break;
            }
        }

        return end;
    }

    private consumeBalancedGroup(): number {
        let depth = 0;
        let end = this.index < this.tokens.length ? this.peek().end : 0;
        while (this.peek().kind !== LegacyTokenKind.Eof) {
            const token = this.peek();
            if (token.kind === LegacyTokenKind.LParen) {
                depth++;
            } else if (token.kind === LegacyTokenKind.RParen) {
                depth--;
            }

            end = token.end;
            this.index++;
            if (depth === 0) {
                break;
            }
        }

        return end;
    }

    private isGrammarDeclarationStart(): boolean {
        const token = this.peek();
        if (token.kind !== LegacyTokenKind.Identifier) {
            return false;
        }

        if (token.text === "grammar") {
            return this.peek(1).kind === LegacyTokenKind.Identifier
                && this.peek(2).kind === LegacyTokenKind.Semicolon;
        }

        return (token.text === "lexer" || token.text === "parser" || token.text === "tree")
            && this.peek(1).kind === LegacyTokenKind.Identifier
            && this.peek(1).text === "grammar"
            && this.peek(2).kind === LegacyTokenKind.Identifier
            && this.peek(3).kind === LegacyTokenKind.Semicolon;
    }

    private isKeyword(text: string): boolean {
        return this.peek().kind === LegacyTokenKind.Identifier && this.peek().text === text;
    }

    private isRuleStart(): boolean {
        const token = this.peek();
        if (token.kind !== LegacyTokenKind.Identifier) {
            return false;
        }

        if ((token.text === "fragment" || token.text === "protected" || token.text === "public"
            || token.text === "private") && this.peek(1).kind === LegacyTokenKind.Identifier) {
            return true;
        }

        if (token.text === "grammar" || token.text === "tree" || token.text === "lexer"
            || token.text === "parser") {
            return this.looksLikeRuleAfterName();
        }

        const reserved = new Set([
            "class", "lexclass", "extends", "header", "options", "import", "tokens", "scope", "fragment",
            "protected", "public", "private", "returns", "throws", "catch", "finally", "exception",
        ]);
        if (reserved.has(token.text)) {
            return false;
        }

        return true;
    }

    private looksLikeRuleAfterName(): boolean {
        const next = this.peek(1);
        if (next.kind === LegacyTokenKind.Colon || next.kind === LegacyTokenKind.Bang
            || next.kind === LegacyTokenKind.Bracket || next.kind === LegacyTokenKind.Action) {
            return true;
        }

        return next.kind === LegacyTokenKind.Identifier
            && (next.text === "returns" || next.text === "throws" || next.text === "options"
                || next.text === "scope");
    }

    private consumeIdentifier(what: string): ILegacyToken | undefined {
        const token = this.peek();
        if (token.kind === LegacyTokenKind.Identifier) {
            this.index++;

            return token;
        }

        this.issue(token, `Expected ${what}.`);

        return undefined;
    }

    private skipRawTrivia(raw: string, start: number, end: number, block?: ILegacyToken, keywordLine?: number,
        comments?: ILegacyComment[]): number {
        let index = start;
        while (index < end) {
            const char = raw[index];
            if (char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f") {
                index++;

                continue;
            }

            if (char === "/" && raw[index + 1] === "/") {
                const commentStart = index;
                index += 2;
                while (index < end && raw[index] !== "\n" && raw[index] !== "\r") {
                    index++;
                }

                if (block && keywordLine !== undefined && comments) {
                    comments.push(this.createRawComment(raw, commentStart, index, block, keywordLine));
                }

                continue;
            }

            if (char === "/" && raw[index + 1] === "*") {
                const commentStart = index;
                index += 2;
                while (index < end) {
                    if (raw[index] === "*" && raw[index + 1] === "/") {
                        index += 2;
                        break;
                    }

                    index++;
                }

                if (block && keywordLine !== undefined && comments) {
                    comments.push(this.createRawComment(raw, commentStart, index, block, keywordLine));
                }

                continue;
            }

            break;
        }

        return index;
    }

    private createRawComment(raw: string, start: number, end: number, block: ILegacyToken,
        keywordLine: number): ILegacyComment {
        let lineStart = start;
        while (lineStart > 0 && raw[lineStart - 1] !== "\n" && raw[lineStart - 1] !== "\r") {
            lineStart--;
        }

        let whitespaceStart = start;
        while (whitespaceStart > 0 && (raw[whitespaceStart - 1] === " " || raw[whitespaceStart - 1] === "\t")) {
            whitespaceStart--;
        }

        let previousContent = start - 1;
        while (previousContent >= 0 && (raw[previousContent] === " " || raw[previousContent] === "\t"
            || raw[previousContent] === "\n" || raw[previousContent] === "\r" || raw[previousContent] === "\f")) {
            previousContent--;
        }
        const gap = raw.substring(previousContent + 1, start);
        const lineBreaks = gap.match(/\r\n|\r|\n/g)?.length ?? 0;

        const linePrefix = raw.substring(lineStart, start);
        const ownLine = /^[ \t]*$/.test(linePrefix);
        const column = lineStart === 0 ? block.column + start : start - lineStart;

        return {
            text: raw.substring(start, end),
            line: keywordLine + this.countNewlines(raw, start),
            column,
            start: block.start + start,
            end: block.start + end,
            indent: ownLine ? linePrefix : "",
            leadingWhitespace: raw.substring(whitespaceStart, start),
            ownLine,
            blankLinesBefore: ownLine ? Math.max(0, lineBreaks - 1) : 0,
        };
    }

    private scanRawOptionValue(raw: string, start: number, end: number): number {
        let index = start;
        while (index < end) {
            const char = raw[index];
            if (char === "'" || char === "\"") {
                const quote = char;
                index++;
                while (index < end) {
                    if (raw[index] === "\\") {
                        index += 2;

                        continue;
                    }

                    if (raw[index] === quote) {
                        index++;
                        break;
                    }

                    index++;
                }

                continue;
            }

            if (char === ";") {
                break;
            }

            index++;
        }

        return index;
    }

    private scanRawTokenValue(raw: string, start: number, end: number): number {
        let index = start;
        while (index < end) {
            const char = raw[index];
            if (char === "'" || char === "\"") {
                index = this.scanRawQuoted(raw, index, end);

                continue;
            }

            if (char === ";" || char === "<" || char === ",") {
                break;
            }

            index++;
        }

        return index;
    }

    private scanRawQuoted(raw: string, start: number, end: number): number {
        const quote = raw[start];
        let index = start + 1;
        while (index < end) {
            if (raw[index] === "\\") {
                index += 2;

                continue;
            }

            if (raw[index] === quote) {
                return index + 1;
            }

            index++;
        }

        return end;
    }

    private scanRawAngleGroup(raw: string, start: number, end: number): number {
        let index = start;
        let depth = 0;
        while (index < end) {
            const char = raw[index];
            if (char === "'" || char === "\"") {
                index = this.scanRawQuoted(raw, index, end);

                continue;
            }

            if (char === "<") {
                depth++;
            } else if (char === ">") {
                depth--;
            }

            index++;
            if (depth === 0) {
                break;
            }
        }

        return index;
    }

    private countNewlines(raw: string, end: number): number {
        let count = 0;
        for (let i = 0; i < end && i < raw.length; i++) {
            if (raw[i] === "\n") {
                count++;
            }
        }

        return count;
    }

    private peek(offset = 0): ILegacyToken {
        const position = this.index + offset;
        if (position >= this.tokens.length) {
            return this.tokens[this.tokens.length - 1];
        }

        return this.tokens[position];
    }

    private isWhitespace(char: string): boolean {
        return char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f" || char === "\v";
    }

    private whitespaceBefore(offset: number): string {
        let start = offset;
        while (start > 0 && this.isWhitespace(this.source[start - 1])) {
            start--;
        }

        return this.source.substring(start, offset);
    }

    private whitespaceAfter(offset: number): string {
        let end = offset;
        while (end < this.source.length && this.isWhitespace(this.source[end])) {
            end++;
        }

        return this.source.substring(offset, end);
    }

    private takeComments(): ILegacyComment[] {
        const token = this.peek();
        const comments = token.comments;
        token.comments = [];

        return comments;
    }

    private takeInlineComments(line: number): ILegacyComment[] {
        const token = this.peek();
        const comments = token.comments.filter((comment) => {
            return !comment.ownLine && comment.line === line;
        });
        if (comments.length === 0) {
            return comments;
        }

        token.comments = token.comments.filter((comment) => {
            return !comments.includes(comment);
        });

        return comments;
    }

    private issue(token: ILegacyToken, message: string): void {
        this.grammar.issues.push({
            line: token.line,
            message,
        });
    }
}
