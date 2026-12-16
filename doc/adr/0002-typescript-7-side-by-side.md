# 0002 — Run TypeScript 7 side by side with the 6.x API

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

TypeScript 7 ships a native compiler (`tsgo`) that type checks and emits dramatically faster, but the tooling
ecosystem — most notably `typescript-eslint` — still consumes the TypeScript API of the 6.x line. The repository wants
the fast compiler for its gates without breaking the linter or the editor integration.

## Decision

Install both compilers as dev dependencies:

```jsonc
"typescript": "6.0.3",                       // API for typescript-eslint and editors
"typescript-native": "npm:typescript@7.0.2", // the tsc used by the npm scripts
```

The `tsc:native` script calls the native compiler explicitly, and `build` runs it with `-b` for the root project and the
referenced `src/webview-scripts` project before esbuild bundles the extension.

## Consequences

- `npm run build` and `npm run tsc:native -- -b` use TypeScript 7 and stay fast enough to run before every change.
- `npx tsc --version` reports the 6.x compiler, because that is the `typescript` package. The native one is reached
  through `typescript-native`; `npm run tsc:native -- --version` is the reliable check.
- `tsconfig.json` sets `strict: true`, explicit `types` and a `references` entry for the webview project, so both
  compilers see the same configuration.
- The alias is upgraded deliberately: bumping one compiler without the other is a two-line change, not an accident of
  `npm update`.

## Alternatives

- **Plain `typescript@7`.** Breaks the linter, which needs the TypeScript <7 API.
- **Stay on TypeScript 6 and accept slower checks.** The gates are meant to be run often; the native compiler is what
  makes that practical.
