# 0006 — Tests target the VS Code-independent backend

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The extension separates a VS Code-independent backend (`src/backend/`) from the VS Code glue (`src/frontend/`,
`src/ExtensionHost.ts`, `src/extension.ts`). The backend owns grammar parsing, symbol tables, diagnostics, completion,
formatting, parser generation, debugging and the data for the webviews. The `vscode` module can only be loaded inside
an extension host, and an extension-host test harness is heavy and slow. The existing suite in `tests/backend/`
already drives the backend directly with real grammar files.

## Decision

- Tests live in `tests/backend/*.spec.ts` and run in plain Node with Vitest (node environment, `isolate: false`, pooled
  threads, 30 s timeout; see [0003](0003-vitest-vite-and-tsx-tooling.md)). Specs import
  `describe`/`it`/`expect`/hooks from `"vitest"`.
- Tests instantiate `new AntlrFacade(".", process.cwd())`, use paths relative to the repository root (for example
  `tests/backend/test-data/TParser.g4`) and call `AntlrFacade.initialize()` in `beforeAll` when the test relies on the
  static symbol/sentence initialization.
- Fixture grammars and inputs live under `tests/backend/test-data/`. Tests that generate target code write into
  temporary folders in the repository root (`generated-general`, `generated-atn`, `generated-debugger`), release the
  grammars with `backend.releaseGrammar(...)` and remove the folder again in `afterEach`/`finally`
  (`fs.rmSync(..., { recursive: true, force: true })`). These folders are test artifacts: never edit or commit them.
- Because `isolate: false` shares modules and static caches between spec files, tests reset their own state and must
  not depend on execution order.
- Assertions check concrete values: symbol names and kinds, definition ranges, diagnostics, generated files, ATN
  nodes/links, RRD models/layouts and parse trees. The repository does not use snapshot tests. Sentence generation is
  random; its assertions use filtering, options or other seed-independent checks instead of exact strings.
- `src/backend/` never imports `vscode`. That boundary is what keeps the suite runnable without a VS Code instance and
  is enforced in review.
- `npm run test` is the CI gate and runs without coverage. `npm run test-coverage` uses the V8 coverage provider with
  the thresholds inherited from the former Jest configuration and is not enforced in CI.
- A separate extension-host smoke suite lives in `tests/e2e/` and uses Mocha globals with `@vscode/test-cli` and
  `@vscode/test-electron` (`npm run test:e2e`). The script builds the extension, compiles the tests with
  `tsconfig.e2e.json` into `.vscode-test-out/`, opens the fixture workspace `tests/e2e/workspace` in a downloaded
  stable VS Code and covers activation, commands, diagnostics, providers, formatting, code lenses, generation and
  webview creation. It is separate from `npm test`, runs in CI (wrapped in `xvfb-run` on Linux) and is part of
  `vscode:prepublish` during packaging; it needs a VS Code download (`.vscode-test/`), Electron and a display. The
  runner skips unrelated built-in extensions (Copilot chat, git) and `scripts/RunE2e.ts` filters VS Code platform
  logs from the test output; tests clean their generated fixture output (`generated/`, `.e2e-tmp/`).

## Consequences

- The unit suite runs in a few seconds on every change and needs no VS Code, display, Electron or JDK. Target code
  generation runs in-process with antlr-ng ([0010](0010-target-code-generation-uses-antlr-ng.md)).
- Frontend providers and the main VS Code wiring are covered by the extension-host smoke suite, which runs in CI and
  before packaging; the debug adapter and the webview scripts still have no automated tests and are verified manually
  or by review. The backend contract continues to cover their shared logic.
- The legacy coverage thresholds need a deliberate decision (raise coverage or lower thresholds) before they can become
  a gate.
- Cleanup discipline is mandatory: leaked grammars or generated folders in one spec affect later specs.

## Alternatives

- **Run the full test suite in the VS Code extension host (`@vscode/test-electron`).** Enables provider tests, but
  requires Electron, a display and a much slower loop; not suitable as the default unit suite. A small smoke suite is
  kept separately instead.
- **Mock the `vscode` module.** The backend avoids the import; mocking would hide boundary violations instead of
  exposing them.
- **Snapshot tests for graphs and parse trees.** Rejected; snapshots churn with unrelated output changes and hide
  semantic differences. Concrete assertions are used instead.
