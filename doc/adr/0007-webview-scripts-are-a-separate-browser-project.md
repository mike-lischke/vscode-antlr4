# 0007 — Webview scripts are a separate browser project

- **Status:** Superseded by [0009](0009-webview-scripts-are-bundled-by-vite.md)
- **Date:** 2026-12-16

## Context

The extension renders ATN graphs, call graphs, parse trees and the graph export helpers inside VS Code webviews.
Those scripts run in a browser iframe: no Node.js builtins or module loading and no `vscode` module at runtime. D3 is
loaded into the webview as a global script from `node_modules/d3/dist/d3.js`, and the only VS Code bridge is
`acquireVsCodeApi()` (typed as `IVSCode` in `src/webview-scripts/types.ts`). At the same time the scripts share data
shapes with the backend and frontend (`SymbolKind`, ATN state types, message payloads). They cannot be part of the
extension bundle that runs in the extension host.

## Decision

- `src/webview-scripts/` is a separate TypeScript project (`src/webview-scripts/tsconfig.json`: `composite`, `strict`,
  `module`/`moduleResolution` Node16, `target` ES2022, `rootDir ../..`, `outDir ../../out`), referenced from the root
  `tsconfig.json`. `tsc -b` compiles it into `out/src/webview-scripts/*.js` (plus `.d.ts`) and `out/src/types.js`.
- The scripts are emitted unbundled as ESM and loaded directly by the webview HTML; the providers build the URLs with
  `FrontendUtils.getOutPath("src/webview-scripts/...js", ...)`. D3 and the vendored `railroad-diagrams.js` are injected
  by the HTML.
- The Vite build of the extension entry point does not touch this folder and must not clear `out/`
  (`emptyOutDir: false`, see [0003](0003-vitest-vite-and-tsx-tooling.md)).
- `src/webview-scripts/types.ts` duplicates the webview-facing data shapes and imports only types from `vscode` and
  `d3` (erased at compile time, so the emitted JavaScript has no runtime dependency on them); shared enums come from
  `src/types.ts`. Duplicated interfaces stay in sync with `src/types.ts`.
- Webview scripts use browser DOM/SVG APIs only. D3 typings work through `allowUmdGlobalAccess` in the project's
  tsconfig.

## Consequences

- A shared shape change must be made in both `src/types.ts` and `src/webview-scripts/types.ts`; a missed field shows up
  as a type error in the webview project or as missing data at runtime.
- `npm run build` must run `tsc -b` before `vite build` and Vite must keep `emptyOutDir: false`, otherwise the webview
  scripts disappear from the packaged extension.
- The webview project is type checked and linted (the lint script covers `src/**/*.ts`), but has no automated tests
  because rendering needs a browser ([0006](0006-tests-target-the-vscode-independent-backend.md)).
- `out/src/webview-scripts` is build output and ignored via `out`.

## Alternatives

- **Bundle the webview scripts with Vite (multiple entries).** Would allow npm imports and deduplication, but needs
  extra Vite configuration and different script loading in the webview HTML; not needed while D3 is the only
  third-party global besides the vendored railroad library.
- **Keep the webview scripts inside the extension bundle.** Not possible: the webview iframe has no access to the
  extension's module context.
