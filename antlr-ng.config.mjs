import { defineConfig } from "@antlr-ng/antlr-ng";
import { TypeScriptTargetGenerator } from "@antlr-ng/antlr-ng-default-generators";

// Lexer actions receive a nullable context from the runtime. The default generator only emits nullable action
// handler parameters for lexers without modes, so keep the generated parser compilable for this grammar.
class NullableContextTypeScriptTargetGenerator extends TypeScriptTargetGenerator {
    constructor() {
        super();
        Object.defineProperty(this, "lexerRuleContext", {
            value: "antlr.ParserRuleContext | null",
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }
}

export default defineConfig({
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
