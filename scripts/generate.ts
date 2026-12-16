/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { defineConfig, Tool } from "@antlr-ng/antlr-ng";
import { TypeScriptTargetGenerator } from "@antlr-ng/antlr-ng-default-generators";

import { AntlrNgFileSystem } from "../src/backend/AntlrNgFileSystem.js";

// Lexer actions receive a nullable context from the runtime. The default generator only emits nullable action
// handler parameters for lexers without modes, so adjust the context type for targets with lexer modes.
class NullableContextTypeScriptTargetGenerator extends TypeScriptTargetGenerator {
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

const configuration = defineConfig({
    grammarFiles: [
        "grammars/ANTLRv4Lexer.g4",
        "grammars/ANTLRv4Parser.g4",
    ],
    lib: "grammars",
    generationOptions: {
        outputDirectory: "src/parser",
        generateListener: true,
        generateVisitor: true,
        generateBaseListener: false,
        generateBaseVisitor: false,
        generateInterpreterData: true,
    },
    generators: [new NullableContextTypeScriptTargetGenerator()],
});

// The antlr-ng CLI resolves grammar paths before generating code, which puts absolute local paths into the
// checked-in parser headers. Running the configuration through the API keeps relative paths in the generated files.
const tool = new Tool(new AntlrNgFileSystem());
const success = tool.generate(configuration);

if (!success) {
    process.exitCode = 1;
}
