/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { BaseErrorListener } from "antlr4ng";
import type { ATNSimulator, RecognitionException, Recognizer, Token } from "antlr4ng";

export class InterpreterErrorListener extends BaseErrorListener {
    public constructor(private readonly kind: "Lexer" | "Parser",
        private readonly eventSink: (message: string) => void) {
        super();
    }

    public override syntaxError<S extends Token, T extends ATNSimulator>(_recognizer: Recognizer<T>,
        _offendingSymbol: S | null, line: number, column: number, msg: string, _e: RecognitionException | null): void {
        this.eventSink(`${this.kind} error (${line}, ${column + 1}): ${msg}`);
    }
}
