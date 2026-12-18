# 0008 — The extension entry point is an ES module

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The package is `"type": "module"` and all TypeScript sources are ESM, but VS Code used to load extension entry points
with `require()`, so the extension bundle had to be CommonJS (`out/main.cjs`). Since VS Code 1.100, the Node extension
host loads extensions as ES modules when the `package.json` declares `"type": "module"` or the `main` file ends in
`.mjs` (microsoft/vscode#245214). `import ... from "vscode"` works in ESM extensions, and ESM extension tests are
supported. Keeping a CommonJS bundle only preserved a format conversion that is no longer needed and left
CommonJS-only globals (`__dirname`) in the code.

## Decision

- `main` is `./out/main.mjs`; `vite.config.ts` emits a single ES module library build (`formats: ["es"]`) of
  `src/extension.ts`. No CommonJS build artifact of the extension is produced any more.
- `engines.vscode` is raised to `^1.150.0`, matching `@types/vscode`. ESM extension entry points exist since VS Code
  1.100, so the minimum version is well above the ESM requirement.
- CommonJS globals are gone from the source: the tree item icon paths use `import.meta.dirname` instead of
  `__dirname` (Node.js 20.11+, which VS Code 1.100 ships). `vscode` and Node builtins remain external imports. Because
  bundled CommonJS dependencies (`fs-extra`, `graceful-fs`, ...) still call `require()` for Node builtins, the build
  uses Rolldown's `esmExternalRequirePlugin` with all Node builtins as its externals. It converts those `require()`
  calls into ESM imports, so the entry point and its shared runtime chunks need no `require` function.
- The extension stays Node-only: it uses `fs` and antlr-ng for parser generation and has no `browser` entry, so the
  missing ESM support of the web worker extension host does not affect it.
- The webview scripts are built by Vite as additional browser ESM entries
  ([0009](0009-webview-scripts-are-bundled-by-vite.md)); the extension bundle does not contain them.

## Consequences

- The extension requires the VS Code version named in `engines.vscode` (currently `^1.150.0`); older versions reject
  it through the engine check.
- One module format throughout: sources, tests, webview scripts and the extension bundle are ESM, and
  `"type": "module"` describes reality.
- Code running in the extension host has no `__dirname`, `__filename` or `require`; it uses `import.meta.dirname` or
  `import.meta.url` and static imports. CJS dependencies are converted by Vite at bundle time; their builtin `require()`
  calls are converted to ESM imports by `esmExternalRequirePlugin`.
- `out/main.cjs` from earlier builds is no longer produced; stale files in a local `out/` folder are gitignored.
- The extension cannot run in VS Code for the Web until the web worker extension host supports ESM, and it would
  additionally need a browser-compatible implementation of its Node.js file system parts.

## Alternatives

- **Keep the CommonJS bundle.** Compatible with VS Code 1.92 and newer, but keeps the format mismatch, the bundler
  conversion and CJS-only globals.
- **Hybrid ESM in the Node extension host, CJS in the web worker host.** Only needed for extensions with a browser
  entry; this extension has none.
- **ESM entry point without raising `engines.vscode`.** VS Code versions before 1.100 would install the extension and
  fail at activation instead of refusing it up front.
