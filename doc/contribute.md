# How to Contribute

This document describes how to build the extension, run its test suites and debug both the extension and the tests.

## Requirements

* Node.js 24.x or 26.x (the CI matrix tests both).
* VS Code 1.150 or newer for the extension host E2E tests.
* No Java/JDK installation is required. Grammar analysis, parser generation, formatting and debugging run in Node.js using the bundled npm packages.

## Getting Started

Clone the repository and install the locked dependencies:

```bash
git clone --branch main https://github.com/mike-lischke/vscode-antlr4.git
cd vscode-antlr4
npm ci
```

Run the unit tests and quality checks:

```bash
npm run test
npm run check
```

The unit suite lives in `tests/backend/*.spec.ts` and runs with Vitest. Sentence generation is random by design; tests assert properties and filtering rather than fixed random output. The backend is independent of VS Code, while the language service under `src/language-service/` is transport-neutral and the VS Code providers live under `src/frontend/` and `src/ExtensionHost.ts`.

Open the project folder in VS Code (`code .`) to start developing.

## Building and Running

The extension entry point is `src/extension.ts`, bundled by Vite into the ESM file `out/main.mjs`; browser-side webview scripts are bundled separately into `out/webview-scripts/*.mjs`. Vite only transpiles. The TypeScript check uses the native TypeScript 7 CLI (`npm run tsc:native -- -b`), and ESLint uses the flat config in `eslint.config.mjs`.

Grammar syntax parsing uses the grammar syntax data from `@antlr-ng/antlr-ng` and interpreters from `antlr4ng`. There is no generated ANTLR parser in this repository and no `generate` script; the `src/generated/` folder is a gitignored leftover and is not used by the build or tests.

Useful npm scripts:

| Script | Purpose |
|--------|---------|
| `npm run lint` | Run ESLint over `src/**/*.ts` and `tests/**/*.ts`. |
| `npm run tsc:native -- -b` | Type-check the root project (including webview scripts) without emitting files. |
| `npm run check` | Lint, type-check and bundle the extension. |
| `npm run build` | Bundle the extension and webview scripts with Vite (transpile only). |
| `npm run test` | Run the Vitest backend suite. |
| `npm run test-coverage` | Run Vitest with coverage thresholds and an HTML/text report in `coverage/`. |
| `npm run test:e2e` | Build, compile and run the extension-host E2E tests. |
| `npm run bundle:package` | Build the production bundle. |
| `npm run package` | Package the extension as a `.vsix` with VSCE. |
| `npm run publish` | Publish the extension locally with a stored Marketplace Personal Access Token. CI uses Trusted Publishing instead. |
| `npm run vscode:prepublish` | Runs `check`, `test`, `test:e2e` and the production bundle before packaging. |

To run the extension, open the Run and Debug view and start the **Launch Extension** configuration (its `build` pre-launch task bundles the extension). A new VS Code window titled `[Extension Development Host]` opens with the extension loaded from your checkout. Open a `.g4` grammar, click the antlr-ng logo in the activity bar and use the views and commands. For type checking while developing, start the `tsc` task or re-run `npm run check`. Close the Extension Development Host window to stop the debug session.

![The extension in the Extension Development Host](../images/feature-overview.png)

## Debugging Tests

Open a spec file such as `tests/backend/base.spec.ts`, select the **Debug Current Test File** launch configuration in the Run and Debug view and start it. The configuration runs the current file with `vitest run`; breakpoints in the spec or the source code stop the test run.

The extension-host tests live in `tests/e2e/`. `npm run test:e2e` builds the extension, compiles the tests into `.vscode-test-out/`, downloads a stable VS Code build into `.vscode-test/` (if needed) and runs them with `@vscode/test-cli` against the fixture workspace `tests/e2e/workspace`. The tests create temporary output in `.e2e-tmp/` and clean it up after each test. On Linux without a display run `xvfb-run -a npm run test:e2e`.

## Quality Gates and Conventions

`npm run check` must stay clean: ESLint, TypeScript with strict settings, and the Vite build are all checked. Never suppress diagnostics without prior approval (no `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, relaxed compiler options or `any` just to silence an error).

Code style and architecture rules are documented in [.github/copilot-instructions.md](../.github/copilot-instructions.md) and [AGENTS.md](../AGENTS.md); structural decisions are recorded in [doc/adr/](adr/README.md).

CI runs on pushes and pull requests to `main` with Node 24.x and 26.x: `npm ci`, `npm run check`, `npm test` and the E2E suite under `xvfb-run`. On tags matching `v<version>`, CI verifies the tag against `package.json` and that the lockfile uses registry packages, then packages the `.vsix` and publishes it to the Visual Studio Marketplace through Trusted Publishing (GitHub OIDC). No Personal Access Token is stored in the repository. The Marketplace publisher must have a Trusted Publishing policy for this repository and the workflow file `nodejs.yml`.

To publish a release, update the version in `package.json` and `package-lock.json`, add the release notes, commit the changes and push a matching `v<version>` tag. The tag workflow publishes the extension automatically.
