/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { defineConfig, Tool } from "@antlr-ng/antlr-ng";

import { AntlrNgFileSystem } from "../src/backend/AntlrNgFileSystem.js";
import { NullableContextTypeScriptTargetGenerator } from "../src/backend/NullableContextTypeScriptTargetGenerator.js";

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
