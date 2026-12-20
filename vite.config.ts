import { builtinModules } from "node:module";

import { defineConfig, esmExternalRequirePlugin } from "vite";

const nodeBuiltins = builtinModules.flatMap((moduleName) => {
    return [moduleName, `node:${moduleName}`];
});

export default defineConfig(({ mode }) => {
    return {
        plugins: [
            // Bundled CommonJS dependencies still call require() for Node builtins. Convert those calls into ESM
            // imports so the extension entry point does not need a require function in the VS Code ESM host.
            esmExternalRequirePlugin({ external: nodeBuiltins }),
        ],
        build: {
            outDir: "out",
            target: "node20",
            minify: false,
            // Inline source maps work in Webview Developer Tools without fetching the map via the webview
            // resource scheme, which DevTools can't resolve. Packaged builds omit source maps entirely.
            sourcemap: mode === "debug" ? "inline" : false,
            lib: {
                entry: {
                    main: "src/extension.ts",
                    "webview-scripts/ATNGraphRenderer": "src/webview-scripts/ATNGraphRenderer.ts",
                    "webview-scripts/GraphExport": "src/webview-scripts/GraphExport.ts",
                    "webview-scripts/ParseTreeRenderer": "src/webview-scripts/ParseTreeRenderer.ts",
                    "webview-scripts/ParserGenerationRenderer":
                        "src/webview-scripts/ParserGenerationRenderer.ts",
                    "webview-scripts/PrecedenceAssistantRenderer":
                        "src/webview-scripts/PrecedenceAssistantRenderer.ts",
                    "webview-scripts/RailroadDiagramRenderer": "src/webview-scripts/RailroadDiagramRenderer.ts",
                    "webview-scripts/RailroadMinimap": "src/webview-scripts/RailroadMinimap.ts",
                    "webview-scripts/SentenceGenerationRenderer":
                        "src/webview-scripts/SentenceGenerationRenderer.ts",
                },
                formats: ["es"],
                fileName: (_format, entryName) => {
                    return `${entryName}.mjs`;
                },
            },
            rollupOptions: {
                external: (id) => {
                    return id === "vscode";
                },
                output: {
                    chunkFileNames: "chunks/[name]-[hash].mjs",
                },
            },
        },
    };
});
