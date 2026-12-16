import { isBuiltin } from "node:module";

import { defineConfig } from "vite";

export default defineConfig({
    build: {
        outDir: "out",
        // The webview scripts are emitted into out/src/webview-scripts by tsc, so the folder must not be cleared.
        emptyOutDir: false,
        target: "node20",
        minify: false,
        sourcemap: false,
        lib: {
            entry: "src/extension.ts",
            formats: ["es"],
            fileName: () => {
                return "main.mjs";
            },
        },
        rollupOptions: {
            external: (id) => {
                return id === "vscode" || isBuiltin(id);
            },
            output: {
                // Bundled CommonJS dependencies still call require() for Node builtins. The extension itself is an
                // ES module, which has no require, so provide one for those calls.
                banner: "import { createRequire } from \"node:module\";\n"
                    + "const require = createRequire(import.meta.url);",
            },
        },
    },
});
