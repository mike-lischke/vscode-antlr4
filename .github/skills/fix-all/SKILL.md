---
name: fix-all
description: >-
  Use when: the user says "fix all errors", "make everything green", "run all
  checks", "fix everything", or "green build". Runs the project pipeline —
  build/type check, lint, unit tests, E2E tests — fixing errors at each stage
  before moving to the next.
---

# Fix All — Project Pipeline

Run the stages in order. Do not move on until the current stage is clean. Fix the cause; do not hide problems behind
suppressions, disabled rules, skipped tests or relaxed compiler options.

## Stage 1: Lint, type check and build (`npm run check`)

- `npm run check` runs ESLint, `npm run tsc:native -- -b` (native TypeScript 7 CLI from `typescript-native`;
  type-checks the root project, including `src/webview-scripts`, without emitting files) and the Vite bundle
  (`npm run bundle`, transpiling `src/extension.ts` and the webview scripts into `out/main.mjs` and
  `out/webview-scripts/*.mjs` as ES module builds with `vscode` and Node builtins external). Collect all errors and
  fix them.
- Common causes: missing `.js` extension in relative imports, missing `import type` for type-only imports, nullable
  values used without a check, unused imports/variables, wrong types in generic helpers, duplicated types in
  `src/types.ts` versus `src/webview-scripts/types.ts` drifting apart, and Node.js APIs or runtime `vscode`/`d3`
  imports in webview scripts (they are browser code).
- Do not "fix" errors by widening types to `any`, weakening strict options (`strict`, `noImplicitOverride`), or adding
  `@ts-ignore`/`@ts-expect-error`. If a suppression seems necessary, stop and ask the user.
- Re-run until the build succeeds.

## Stage 2: Lint (`npm run lint`)

- `npm run lint` runs ESLint (flat config `eslint.config.mjs`, ESLint 10) over `src/**/*.ts` and `tests/**/*.ts`;
  generated files (`**/generated/**`, `**/.antlr/**`, `out/**`) are ignored.
- The config enables `strictTypeChecked` and `stylisticTypeChecked`. ESLint is the convention gate: 120 columns,
  4-space indentation, double quotes, semicolons, braces on every block, member ordering, explicit accessibility, JSDoc
  rules, no `any`, no unnecessary conditions, no unsafe enum comparisons/assignments, no unsafe class-instance
  assertions, no floating promises. Prefer `instanceof`/type guards over casts. Fix findings in the code; do not add
  rules to an ignore list and do not add `eslint-disable` comments.
- `npx eslint --fix <changed files>` is safe for formatting-only issues, but review the result; re-run until clean.
- Test code is covered by `npm run lint` and follows the same rules as source code.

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

## Stage 4: E2E tests (`npm run test:e2e`)

- Runs the extension-host smoke tests in `tests/e2e/` with `@vscode/test-cli` and `@vscode/test-electron`. The script
  builds the extension, compiles the tests with `tsconfig.e2e.json` into `.vscode-test-out/`, downloads stable VS Code
  into `.vscode-test/` and opens `tests/e2e/workspace`. On Linux run `xvfb-run -a npm run test:e2e`.
- The runner skips unrelated built-in extensions (Copilot chat, git) and `scripts/RunE2e.ts` filters VS Code platform
  logs; fix any failure in the extension or test, and keep the output free of platform noise.
- Tests must clean generated fixture output (`generated/`, `.e2e-tmp/`) in `finally`/`afterEach`.
- Re-run until all tests pass.

## Final report

Report:
- What was broken per stage and what you changed.
- Any files that needed non-obvious changes, with the reason.
- Anything you could not fix, and why.

Stage 4 starts the VS Code extension host as part of the E2E suite. Do not run `npm run package`, `npm run publish` or
dependency installations as part of this skill unless the user asks.
