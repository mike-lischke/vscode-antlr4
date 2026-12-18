/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParseTree, ParserRuleContext, TerminalNode, Token } from "antlr4ng";

export class BackendUtils {
    /**
     * Returns the first child context with the given rule index.
     *
     * @param context The parent context.
     * @param ruleIndex The rule index to look for.
     *
     * @returns The child context, if found.
     */
    public static childContext(context: ParserRuleContext, ruleIndex: number): ParserRuleContext | undefined {
        for (const child of context.children) {
            if (child instanceof ParserRuleContext && child.ruleIndex === ruleIndex) {
                return child;
            }
        }

        return undefined;
    }

    /**
     * Returns all child contexts with the given rule index.
     *
     * @param context The parent context.
     * @param ruleIndex The rule index to look for.
     *
     * @returns The matching child contexts.
     */
    public static childContexts(context: ParserRuleContext, ruleIndex: number): ParserRuleContext[] {
        const result: ParserRuleContext[] = [];
        for (const child of context.children) {
            if (child instanceof ParserRuleContext && child.ruleIndex === ruleIndex) {
                result.push(child);
            }
        }

        return result;
    }

    /**
     * Returns the first child terminal with the given token type.
     *
     * @param context The parent context.
     * @param tokenType The token type to look for.
     *
     * @returns The terminal node, if found.
     */
    public static terminalNode(context: ParserRuleContext, tokenType: number): TerminalNode | undefined {
        for (const child of context.children) {
            if (child instanceof TerminalNode && child.symbol.type === tokenType) {
                return child;
            }
        }

        return undefined;
    }

    /**
     * Returns all child terminals with the given token type.
     *
     * @param context The parent context.
     * @param tokenType The token type to look for.
     *
     * @returns The matching terminal nodes.
     */
    public static terminalNodes(context: ParserRuleContext, tokenType: number): TerminalNode[] {
        const result: TerminalNode[] = [];
        for (const child of context.children) {
            if (child instanceof TerminalNode && child.symbol.type === tokenType) {
                result.push(child);
            }
        }

        return result;
    }

    /**
     * Get the lowest level parse tree, which covers the given position.
     *
     * @param root The start point to search from.
     * @param column The position in the given row.
     * @param row The row position to search for.
     *
     * @returns The parse tree which covers the given position or undefined if none could be found.
     */
    public static parseTreeFromPosition = (root: ParseTree, column: number, row: number): ParseTree | null => {
        // Does the root node actually contain the position? If not we don't need to look further.
        if (root instanceof TerminalNode) {
            const token = root.symbol;
            const end = BackendUtils.tokenEndPosition(token);
            if (token.line > row || (token.line === row && column < token.column)) {
                return null;
            }

            if (end.line < row || (end.line === row && column > end.column)) {
                return null;
            }

            return root;
        } else {
            if (!(root instanceof ParserRuleContext)) {
                return null;
            }

            const context = root;
            if (!context.start || !context.stop) { // Invalid tree?
                return null;
            }

            if (context.start.line > row || (context.start.line === row && column < context.start.column)) {
                return null;
            }

            const end = BackendUtils.tokenEndPosition(context.stop);
            if (end.line < row || (end.line === row && column > end.column)) {
                return null;
            }

            for (const child of context.children) {
                const result = BackendUtils.parseTreeFromPosition(child, column, row);
                if (result) {
                    return result;
                }
            }

            return context;

        }
    };

    /**
     * Determines the end position of a token, accounting for tokens that span multiple lines (e.g. action blocks).
     *
     * @param token The token to inspect.
     *
     * @returns The line and column of the token's end.
     */
    private static tokenEndPosition(token: Token): { line: number; column: number; } {
        const text = token.text ?? "";
        let line = token.line;
        let column = token.column;
        for (let i = 0; i < text.length; ++i) {
            const code = text.charCodeAt(i);
            if (code === 10) {
                line++;
                column = 0;
            } else if (code !== 13) {
                column++;
            }
        }

        return { line, column };
    }

}
