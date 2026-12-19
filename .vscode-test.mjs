import { defineConfig } from "@vscode/test-cli";

export default defineConfig({
    files: ".vscode-test-out/**/*.test.js",
    version: "stable",
    workspaceFolder: "tests/e2e/workspace",
    launchArgs: ["--disable-gpu"],
    env: {
        NODE_NO_WARNINGS: "1",
        // Skip unrelated built-in extensions that otherwise flood the test output with chat, agent and git logs.
        VSCODE_SKIP_BUILTIN_EXTENSIONS: "GitHub.copilot-chat,TypeScriptTeam.jsts-chat-features,vscode.git",
    },
    mocha: {
        ui: "bdd",
        timeout: 60000,
    },
});
