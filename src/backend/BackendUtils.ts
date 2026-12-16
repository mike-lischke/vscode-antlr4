/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParseTree, ParserRuleContext, TerminalNode, Token } from "antlr4ng";

export class BackendUtils {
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
