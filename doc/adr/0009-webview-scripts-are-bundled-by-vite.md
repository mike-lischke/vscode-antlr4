# 0009 — Webview scripts are bundled by Vite

- **Status:** Accepted
- **Date:** 2026-12-16
- **Supersedes:** [0007](0007-webview-scripts-are-a-separate-browser-project.md)
- **Partially superseded by:** [0013](0013-railroad-diagrams-use-own-layout-engine.md), [0014](0014-pre-language-service.md)

## Context

The webview scripts in `src/webview-scripts/` were compiled by a separate composite TypeScript project
(`src/webview-scripts/tsconfig.json`) into unbundled `out/src/webview-scripts/*.js` files, while Vite only bundled
`src/extension.ts` and had to keep `emptyOutDir: false` to preserve the `tsc` output. Since the extension is built as
an ES module and Vite supports multiple library entries, the separate emit step is unnecessary: both the extension and
the webview scripts are TypeScript modules that need to be transpiled and bundled into `.mjs` files. The webview
scripts still run in a browser iframe without Node.js or `vscode` runtime access, so they must not import Node builtins
or the `vscode` module at runtime.

## Decision

- The root `tsconfig.json` includes `src/webview-scripts/**/*.ts` and keeps `noEmit: true`. `tsc -b` is a pure
  type-check run by `npm run check`; it produces no JavaScript and no declaration files. There is no separate
  composite webview project anymore.
- `vite.config.ts` declares all build entries in one Vite library build (`formats: ["es"]`): `out/main.mjs` for
  `src/extension.ts` and `out/webview-scripts/*.mjs` for `ATNGraphRenderer.ts`, `GraphExport.ts`,
  `ParseTreeRenderer.ts`, `RailroadDiagramRenderer.ts`, `RailroadMinimap.ts` and `SentenceGenerationRenderer.ts`.
  Shared chunks are emitted as `out/chunks/*.mjs`.
- The `createRequire` banner for bundled CommonJS dependencies is only added to the `main` entry; webview entries must
  stay free of Node-only imports. `emptyOutDir` is back to Vite's default so `out/` only contains current build
  artifacts.
- Webview providers load the `.mjs` files from `out/webview-scripts/` via `FrontendUtils.getOutPath`. Webview scripts
  use `import type` for `vscode` and `d3`; runtime imports are limited to browser-safe modules such as the shared enum
  definitions from `src/types.ts`, which Vite bundles.
- The extension package still ships `out/main.mjs`; no `.d.ts` files are needed for running or debugging the extension.
- Local debug builds (`npm run build`, mode `debug`) use inline source maps so the extension
  and webview scripts can be debugged against their TypeScript sources in the VS Code debugger and Webview Developer
  Tools. DevTools cannot fetch `.map` files through the webview resource scheme, hence inline maps. Packaged builds
  (`npm run build:package`, triggered by `vscode:prepublish` after checks, unit tests and E2E tests) use mode
  `production` without source maps; `.vscodeignore` additionally excludes `**/*.map`.

## Consequences

- One TypeScript configuration and one build tool produce all runtime artifacts. `npm run generate` creates the
  ignored parser files, `npm run bundle` creates the extension and webview bundles, `npm run build` runs both, and
  `npm run check` runs `generate`, ESLint, `tsc -b` (type-check) and `bundle`.
- Vite does not type-check; `tsc -b` in `npm run check` remains the type-check gate and covers webview scripts in
  the root project.
- A shared type change must still be made in `src/types.ts` and `src/webview-scripts/types.ts`; both are type-checked
  together, so a mismatch surfaces as a type error.
- Webview module imports are bundled; D3 remains a global script. The railroad diagram renderer is bundled like the
  other webview scripts (see [0013](0013-railroad-diagrams-use-own-layout-engine.md)).
- Webview scripts are browser code: Node builtins or runtime imports of `vscode`/`d3` are not caught by the compiler
  alone and must be avoided in review (the provider HTML and CSP also assume browser-only bundles).

## Alternatives

- **Keep the separate `tsc` emit project.** Worked, but duplicated TypeScript configuration, emitted unused `.d.ts`
  files and forced `emptyOutDir: false`.
- **Use Vite only without `tsc`.** Faster, but loses type-checking; `tsc -b` stays as a pure type-check in
  `npm run check`.
