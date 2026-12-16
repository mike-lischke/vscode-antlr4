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
            formats: ["cjs"],
            fileName: () => {
                return "main.cjs";
            },
        },
        rollupOptions: {
            external: (id) => {
                return id === "vscode" || isBuiltin(id);
            },
        },
    },
});
