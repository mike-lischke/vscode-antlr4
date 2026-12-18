# 0003 — Vitest, Vite and tsx replace the Jest/esbuild toolchain

- **Status:** Accepted; the CommonJS bundling format is superseded by [0008](0008-esm-extension-entry-point.md); the separate webview output and `emptyOutDir: false` are superseded by [0009](0009-webview-scripts-are-bundled-by-vite.md); the parser generation step in the build is superseded by [0014](0014-pre-language-service.md)
- **Date:** 2026-12-16

## Context

The extension was built with Jest 30 + ts-jest (started with `--experimental-vm-modules`), esbuild and ts-node. The
package is ESM (`"type": "module"`), while the extension entry point must be a CommonJS file that VS Code can load.
The old setup needed a separate configuration file per task, extra Node flags for ESM and a transformer configuration
that emitted warnings on every test run. The reference repository `antlr4ng` already uses Vitest, Vite and tsx, and
the updated dependencies (ESM-only Unicode range files, strict TypeScript) fit that stack better.

## Decision

- **Tests:** Vitest 5 with `@vitest/coverage-v8` in `vitest.config.ts` (node environment, `isolate: false`, pooled
  threads, `include: ["tests/**/*.spec.ts"]`, 30 s timeout).
  `npm run test` runs `vitest run --no-watch --no-coverage`; `npm run local-test` adds coverage. Specs import their test
  API from `"vitest"` ([0006](0006-tests-target-the-vscode-independent-backend.md)).
- **Bundle:** Vite 8 in `vite.config.ts` builds `src/extension.ts` as a CommonJS library into `out/main.cjs`
  (`formats: ["cjs"]`, `minify: false`, `sourcemap: false`, `target: "node20"`). `vscode` and all Node builtins are
  external (`isBuiltin`). `emptyOutDir: false` preserves the webview scripts emitted into `out/src/webview-scripts` by
  `tsc` ([0007](0007-webview-scripts-are-a-separate-browser-project.md)).
- **TypeScript scripts:** `tsx` replaces `ts-node` as the runner for TypeScript tooling. It is ESM-native and needs no
  loader or tsconfig configuration.
- **Build:** `npm run build` runs `npm run generate` and then `vite build` (transpile and bundle); `npm run check`
  runs ESLint, the TypeScript 7 check (`npm run tsc:native -- -b`, see [0002](0002-typescript-7-side-by-side.md)) and
  `npm run build`; `build-watch` runs `npm run generate` and Vite in watch mode.
- **Node baseline:** Vitest 5 requires Node `^22.12 || ^24 || >=26`; Vite 8 requires `^20.19 || >=22.12`. CI runs on
  Node 24.x and 26.x with `npm ci`, `npm run check` and `npm test`.
- `jest`, `ts-jest`, `@types/jest`, `ts-node`, the direct `esbuild` dependency and `jest.config.ts` are removed.
  `esbuild` remains only as a transitive dependency of Vite and tsx.

## Consequences

- Vitest transforms TypeScript and ESM natively; there is no `--experimental-vm-modules` flag, no ts-jest transformer
  and no `moduleNameMapper` for `.js` extensions any more.
- The suite is fast (a few seconds) and shares module state because of `isolate: false`; specs have to reset their
  state themselves.
- Vite resolves every non-external import into the bundle. Missing Node builtins show up as browser shims
  (`__vite-browser-external`) instead of `require("...")`, so any new Node import is covered by the `isBuiltin`
  predicate and `vscode` stays explicitly excluded.
- `npm run check` uses the native TypeScript compiler for type checking and Vite for bundling; `npm run build` itself
  only transpiles and skips the type check.
- The watch mode output (`built in ...ms`, `build started...`) is what the VS Code problem matcher in
  `.vscode/tasks.json` expects.

## Alternatives

- **Keep Jest + ts-jest + esbuild.** Works, but needs the experimental VM flag and a second configuration model, and
  drifts from the reference repository's tooling.
- **Keep esbuild as the bundler.** esbuild is fast and already present transitively, but Vite is required by Vitest
  anyway and one config covers the library build, `external` predicate and keeping the `out` folder intact.
- **Run tooling scripts with ts-node.** Requires ESM loader configuration and is slower than tsx.
