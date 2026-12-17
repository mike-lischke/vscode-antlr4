import { isBuiltin } from "node:module";

import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
    return {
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
                    "webview-scripts/RailroadDiagramRenderer": "src/webview-scripts/RailroadDiagramRenderer.ts",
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
                    return id === "vscode" || isBuiltin(id);
                },
                output: {
                    chunkFileNames: "chunks/[name]-[hash].mjs",
                    // Bundled CommonJS dependencies still call require() for Node builtins. The extension itself is
                    // an ES module, which has no require, so provide one for those calls. Webview scripts run in the
                    // browser and must not get this Node-only preamble.
                    banner: (chunk) => {
                        if (chunk.name === "main") {
                            return "import { createRequire } from \"node:module\";\n"
                                + "const require = createRequire(import.meta.url);";
                        }

                        return "";
                    },
                },
            },
        },
    };
});
