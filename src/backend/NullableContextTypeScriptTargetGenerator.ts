/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TypeScriptTargetGenerator } from "@antlr-ng/antlr-ng-default-generators";

// Lexer actions receive a nullable context from the runtime. The default generator only emits nullable action
// handler parameters for lexers without modes, so adjust the context type for targets with lexer modes.
export class NullableContextTypeScriptTargetGenerator extends TypeScriptTargetGenerator {
    public constructor() {
        super();
        Object.defineProperty(this, "lexerRuleContext", {
            value: "antlr.ParserRuleContext | null",
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }
}
