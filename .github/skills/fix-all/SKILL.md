---
name: fix-all
description: >-
  Use when: the user says "fix all errors", "make everything green", "run all
  checks", "fix everything", or "green build". Runs the project pipeline —
  build/type check, lint, unit tests — fixing errors at each stage before
  moving to the next.
---

# Fix All — Project Pipeline

Run the stages in order. Do not move on until the current stage is clean. Fix the cause; do not hide problems behind
suppressions, disabled rules, skipped tests or relaxed compiler options.

## Stage 0: Generated backend parser

- The backend imports the checked-in ANTLRv4 parser from `src/parser/` (`ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`, …).
  Those files are generated from `grammars/ANTLRv4Lexer.g4`, `grammars/ANTLRv4Parser.g4` and `grammars/LexBasic.g4` by
  `npm run generate` and are committed.
- Regenerate only when a grammar file changed or a generated file is missing. `npm run generate` needs Java and changes
  tracked files; tell the user which files changed. Never edit generated files under `src/parser/` by hand.
- `src/generated/` is an unused gitignored leftover; do not build on it or regenerate into it.

## Stage 1: Build and type check (`npm run build`)

- Runs `npm run tsc:native -- -b` (native TypeScript 7 CLI from `typescript-native`; type-checks the root project and
  compiles the referenced `src/webview-scripts` project into `out/src/webview-scripts`) and then bundles
  `src/extension.ts` with Vite (`vite.config.ts`) into `out/main.mjs` as an ES module library build with `vscode` and
  Node builtins external and `emptyOutDir: false`. Collect all errors and fix them.
- Common causes: missing `.js` extension in relative imports, missing `import type` for type-only imports, nullable
  values used without a check, unused imports/variables, wrong types in generic helpers, duplicated types in
  `src/types.ts` versus `src/webview-scripts/types.ts` drifting apart, and changes that compile in the root project but
  not in the separate `src/webview-scripts/tsconfig.json` (webview scripts are browser code; only type imports from
  `vscode`/`d3` are available there).
- Do not "fix" errors by widening types to `any`, weakening strict options (`strict`, `noImplicitOverride`), or adding
  `@ts-ignore`/`@ts-expect-error`. If a suppression seems necessary, stop and ask the user.
- Re-run until the build succeeds.

## Stage 2: Lint (`npm run lint`)

- `npm run lint` runs ESLint (flat config `eslint.config.mjs`, ESLint 10) over `src/**/*.ts`; generated files
  (`**/generated/**`, `**/.antlr/**`, `src/parser/ANTLRv4*.ts`, `src/parser/LexBasic.ts`, `misc/railroad-diagrams.js`,
  `out/**`) are ignored.
- The config enables `strictTypeChecked` and `stylisticTypeChecked`. ESLint is the convention gate: 120 columns,
  4-space indentation, double quotes, semicolons, braces on every block, member ordering, explicit accessibility, JSDoc
  rules, no `any`, no unnecessary conditions, no unsafe enum comparisons/assignments, no unsafe class-instance
  assertions, no floating promises. Prefer `instanceof`/type guards over casts. Fix findings in the code; do not add
  rules to an ignore list and do not add `eslint-disable` comments.
- `npx eslint --fix <changed files>` is safe for formatting-only issues, but review the result; re-run until clean.
- Test code is not covered by the `npm run lint` script; still keep it in the same style.

## Stage 3: Unit tests (`npm run test`)

- Runs Vitest (`vitest.config.ts`, node environment, `isolate: false`, pool threads) over `tests/backend/*.spec.ts`;
  `npm run test` runs `vitest run --no-watch --no-coverage`.
- Fix failures one at a time. If a test fails because of an unintended behavior change, fix the implementation. Only
  update an expectation when the new behavior is explicitly intended and correct, and explain why.
- Specs import the test API from `vitest` (`describe`/`it`/`expect`/`beforeAll`) like existing specs.
- `vitest.config.ts` sets `isolate: false`; do not rely on module or static state from another spec. Tests that
  generate code must clean up their output folder and release grammars.
- Sentence generation is random; do not "fix" it by asserting one random output or by skipping the test without a
  documented reason.
- Use `it.only` inside the affected spec while debugging, then remove it.
- Re-run until all tests pass and nothing is skipped without a documented reason.
- If the suite still has unrelated pre-existing failures, report them separately instead of changing them.

## Final report

Report:
- What was broken per stage and what you changed.
- Any files that needed non-obvious changes, with the reason.
- Anything you could not fix, and why.

Do not run `npm run package`, `npm run publish`, the VS Code extension host or dependency installations as part of this
skill unless the user asks.
