/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

/** Token kinds produced by the lexer for ANTLR v2 and v3 grammars. */
export enum LegacyTokenKind {
    Eof,
    Identifier,
    Number,
    StringLiteral,
    Bracket,
    Action,
    LParen,
    RParen,
    Colon,
    Semicolon,
    Pipe,
    Comma,
    Equals,
    PlusAssign,
    Plus,
    Star,
    Question,
    Tilde,
    Dot,
    DotDot,
    Arrow,
    Implies,
    Bang,
    Caret,
    At,
    DoubleColon,
    Dollar,
    Hash,
    Less,
    Greater,
    Unknown,
}

export interface ILegacyComment {
    /** Exact comment text, including all inner whitespace and line breaks. */
    text: string;
    line: number;
    column: number;
    start: number;
    end: number;

    /** Whitespace before the comment on its line when the comment is on its own line, otherwise "". */
    indent: string;

    /** Whitespace immediately before the comment. */
    leadingWhitespace: string;

    /** True when only whitespace precedes the comment on its line. */
    ownLine: boolean;

    /** Number of empty source lines between the previous content and this comment. */
    blankLinesBefore: number;
}

export interface ILegacyToken {
    kind: LegacyTokenKind;
    text: string;
    line: number;
    column: number;
    start: number;
    end: number;
    comments: ILegacyComment[];
}

/** A tolerant lexer for the ANTLR v2/v3 grammar notation. */
export class LegacyGrammarLexer {
    private static readonly punctuationKinds = new Map<string, LegacyTokenKind>([
        ["(", LegacyTokenKind.LParen],
        [")", LegacyTokenKind.RParen],
        [":", LegacyTokenKind.Colon],
        [";", LegacyTokenKind.Semicolon],
        ["|", LegacyTokenKind.Pipe],
        [",", LegacyTokenKind.Comma],
        ["=", LegacyTokenKind.Equals],
        ["+", LegacyTokenKind.Plus],
        ["*", LegacyTokenKind.Star],
        ["?", LegacyTokenKind.Question],
        ["~", LegacyTokenKind.Tilde],
        [".", LegacyTokenKind.Dot],
        ["!", LegacyTokenKind.Bang],
        ["^", LegacyTokenKind.Caret],
        ["@", LegacyTokenKind.At],
        ["$", LegacyTokenKind.Dollar],
        ["#", LegacyTokenKind.Hash],
        ["<", LegacyTokenKind.Less],
        [">", LegacyTokenKind.Greater],
    ]);

    private readonly tokens: ILegacyToken[] = [];
    private readonly text: string;
    private readonly length: number;
    private index = 0;
    private line = 1;
    private column = 0;
    private lastContentEnd = 0;
    private pendingComments: ILegacyComment[] = [];

    public constructor(text: string) {
        this.text = text;
        this.length = text.length;
    }

    public tokenize(): ILegacyToken[] {
        while (this.index < this.length) {
            const char = this.peek();
            if (this.isWhitespace(char)) {
                this.consume();

                continue;
            }

            if (char === "/" && this.peek(1) === "/") {
                this.scanLineComment();

                continue;
            }

            if (char === "/" && this.peek(1) === "*") {
                this.scanBlockComment();

                continue;
            }

            const start = this.index;
            const line = this.line;
            const column = this.column;

            if (char === "'" || char === "\"") {
                this.scanString(start, line, column);

                continue;
            }

            if (char === "{") {
                this.scanAction(start, line, column);

                continue;
            }

            if (char === "[") {
                this.scanBracket(start, line, column);

                continue;
            }

            if (this.isIdentifierStart(char)) {
                this.scanIdentifier(start, line, column);

                continue;
            }

            if (this.isDigit(char)) {
                this.scanNumber(start, line, column);

                continue;
            }

            this.scanPunctuation(start, line, column);
        }

        this.tokens.push({
            kind: LegacyTokenKind.Eof,
            text: "",
            line: this.line,
            column: this.column,
            start: this.length,
            end: this.length,
            comments: this.takePendingComments(),
        });

        return this.tokens;
    }

    private takePendingComments(): ILegacyComment[] {
        const comments = this.pendingComments;
        this.pendingComments = [];

        return comments;
    }

    private addToken(kind: LegacyTokenKind, start: number, line: number, column: number): void {
        this.tokens.push({
            kind,
            text: this.text.substring(start, this.index),
            line,
            column,
            start,
            end: this.index,
            comments: this.takePendingComments(),
        });
        this.lastContentEnd = this.index;
    }

    private scanLineComment(): void {
        const start = this.index;
        const line = this.line;
        const column = this.column;
        while (this.index < this.length && this.peek() !== "\n" && this.peek() !== "\r") {
            this.consume();
        }

        this.pendingComments.push(this.createComment(start, line, column));
        this.lastContentEnd = this.index;
    }

    private scanBlockComment(): void {
        const start = this.index;
        const line = this.line;
        const column = this.column;
        this.consume();
        this.consume();
        while (this.index < this.length) {
            if (this.peek() === "*" && this.peek(1) === "/") {
                this.consume();
                this.consume();
                break;
            }

            this.consume();
        }

        this.pendingComments.push(this.createComment(start, line, column));
        this.lastContentEnd = this.index;
    }

    private createComment(start: number, line: number, column: number): ILegacyComment {
        let lineStart = start;
        while (lineStart > 0 && this.text[lineStart - 1] !== "\n" && this.text[lineStart - 1] !== "\r") {
            lineStart--;
        }

        let whitespaceStart = start;
        while (whitespaceStart > 0 && (this.text[whitespaceStart - 1] === " "
            || this.text[whitespaceStart - 1] === "\t")) {
            whitespaceStart--;
        }

        const linePrefix = this.text.substring(lineStart, start);
        const ownLine = /^[ \t]*$/.test(linePrefix);
        const gap = this.text.substring(Math.min(this.lastContentEnd, start), start);
        const lineBreaks = gap.match(/\r\n|\r|\n/g)?.length ?? 0;

        return {
            text: this.text.substring(start, this.index),
            line,
            column,
            start,
            end: this.index,
            indent: ownLine ? linePrefix : "",
            leadingWhitespace: this.text.substring(whitespaceStart, start),
            ownLine,
            blankLinesBefore: ownLine ? Math.max(0, lineBreaks - 1) : 0,
        };
    }

    private scanString(start: number, line: number, column: number): void {
        const quote = this.peek();
        this.consume();
        let closed = false;
        while (this.index < this.length) {
            const char = this.peek();
            if (char === "\\") {
                this.consume();
                if (this.index < this.length) {
                    this.consume();
                }

                continue;
            }

            this.consume();
            if (char === quote) {
                closed = true;
                break;
            }
        }

        this.addToken(closed ? LegacyTokenKind.StringLiteral : LegacyTokenKind.Unknown, start, line, column);
    }

    private scanAction(start: number, line: number, column: number): void {
        this.consume();
        let depth = 1;
        while (this.index < this.length && depth > 0) {
            const char = this.peek();
            if (char === "'" || char === "\"") {
                this.scanQuotedInsideBlock(char);

                continue;
            }

            if (char === "/" && this.peek(1) === "/") {
                this.consume();
                this.consume();
                while (this.index < this.length && this.peek() !== "\n" && this.peek() !== "\r") {
                    this.consume();
                }

                continue;
            }

            if (char === "/" && this.peek(1) === "*") {
                this.consume();
                this.consume();
                while (this.index < this.length) {
                    if (this.peek() === "*" && this.peek(1) === "/") {
                        this.consume();
                        this.consume();
                        break;
                    }

                    this.consume();
                }

                continue;
            }

            if (char === "{") {
                depth++;
            } else if (char === "}") {
                depth--;
            }

            this.consume();
        }

        this.addToken(depth === 0 ? LegacyTokenKind.Action : LegacyTokenKind.Unknown, start, line, column);
    }

    private scanQuotedInsideBlock(quote: string): void {
        this.consume();
        while (this.index < this.length) {
            const char = this.peek();
            if (char === "\\") {
                this.consume();
                if (this.index < this.length) {
                    this.consume();
                }

                continue;
            }

            this.consume();
            if (char === quote) {
                break;
            }
        }
    }

    private scanBracket(start: number, line: number, column: number): void {
        this.consume();
        let depth = 1;
        while (this.index < this.length && depth > 0) {
            const char = this.peek();
            if (char === "'" || char === "\"") {
                this.scanQuotedInsideBlock(char);

                continue;
            }

            if (char === "\\") {
                this.consume();
                if (this.index < this.length) {
                    this.consume();
                }

                continue;
            }

            if (char === "[") {
                depth++;
            } else if (char === "]") {
                depth--;
            }

            this.consume();
        }

        this.addToken(depth === 0 ? LegacyTokenKind.Bracket : LegacyTokenKind.Unknown, start, line, column);
    }

    private scanIdentifier(start: number, line: number, column: number): void {
        this.consume();
        while (this.index < this.length && this.isIdentifierPart(this.peek())) {
            this.consume();
        }

        this.addToken(LegacyTokenKind.Identifier, start, line, column);
    }

    private scanNumber(start: number, line: number, column: number): void {
        this.consume();
        while (this.index < this.length && this.isDigit(this.peek())) {
            this.consume();
        }

        this.addToken(LegacyTokenKind.Number, start, line, column);
    }

    private scanPunctuation(start: number, line: number, column: number): void {
        const char = this.peek();
        const next = this.peek(1);
        if (char === "." && next === ".") {
            this.consume();
            this.consume();
            this.addToken(LegacyTokenKind.DotDot, start, line, column);

            return;
        }

        if (char === "-" && next === ">") {
            this.consume();
            this.consume();
            this.addToken(LegacyTokenKind.Arrow, start, line, column);

            return;
        }

        if (char === "=" && next === ">") {
            this.consume();
            this.consume();
            this.addToken(LegacyTokenKind.Implies, start, line, column);

            return;
        }

        if (char === "+" && next === "=") {
            this.consume();
            this.consume();
            this.addToken(LegacyTokenKind.PlusAssign, start, line, column);

            return;
        }

        if (char === ":" && next === ":") {
            this.consume();
            this.consume();
            this.addToken(LegacyTokenKind.DoubleColon, start, line, column);

            return;
        }

        const kind = LegacyGrammarLexer.punctuationKinds.get(char) ?? LegacyTokenKind.Unknown;
        this.consume();
        this.addToken(kind, start, line, column);
    }

    private peek(offset = 0): string {
        return this.text[this.index + offset] ?? "";
    }

    private consume(): void {
        const char = this.text[this.index];
        this.index++;
        if (char === "\n") {
            this.line++;
            this.column = 0;
        } else if (char === "\r") {
            if (this.text[this.index] !== "\n") {
                this.line++;
                this.column = 0;
            }
        } else {
            this.column++;
        }
    }

    private isWhitespace(char: string): boolean {
        return char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f" || char === "\v"
            || char === "\uFEFF";
    }

    private isDigit(char: string): boolean {
        return char >= "0" && char <= "9";
    }

    private isIdentifierStart(char: string): boolean {
        return char === "_" || /[\p{L}]/u.test(char);
    }

    private isIdentifierPart(char: string): boolean {
        return this.isIdentifierStart(char) || this.isDigit(char);
    }
}
