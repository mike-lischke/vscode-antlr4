# 0004 — Strict TypeScript with green quality gates

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The root project only enabled individual compiler flags (`noImplicitAny`, `strictNullChecks`, `alwaysStrict`) and the
webview project had no strict mode at all. After the dependency update (antlr4ng 3.1, `@types/vscode` 1.150, new ESLint
and typescript-eslint versions) a large number of type errors and lint findings surfaced. A tolerated baseline makes
new regressions indistinguishable from old findings, so nobody fixes either.

## Decision

- `strict: true` (plus `noImplicitOverride`) in the root `tsconfig.json` (backend, frontend, parser, webview scripts,
  tests).
- `eslint.config.mjs` is taken over from the `antlr4ng` reference repository: flat config for ESLint 10 with
  `recommended`, typescript-eslint `strictTypeChecked` and `stylisticTypeChecked`, `eslint-plugin-jsdoc`, stylistic
  rules (120 columns, 4-space indentation, double quotes, braces, padding around returns, naming convention,
  member ordering) and `prefer-arrow`. Only the ignore list (generated parser files, `misc/railroad-diagrams.js`,
  `out/**`) and the default project entries for `vite.config.ts`/`vitest.config.ts` are adapted.
- Quality gates are `npm run check` (ESLint over `src/**/*.ts`, TypeScript 7 `tsc -b` and `vite build`) and
  `npm run test` (Vitest). CI runs both on push and pull request; `npm run build` alone only produces the Vite
  transpile output.
- Findings are fixed in the code. Rules are not disabled, types are not widened to `any` and unsound casts are not
  replaced by `!`. New `eslint-disable`, `@ts-ignore` or `@ts-expect-error` directives need explicit approval.
- Class type assertions are replaced by runtime narrowing (`instanceof`) - for parse tree contexts, tokens, ATN
  states and transitions - because typescript-eslint rejects casting to classes
  (`no-unsafe-class-instance-assignment`). Boundaries use `unknown` and narrow the value.
- Nullable values are modelled honestly: fields either have a default or a definite-assignment assertion where the
  constructor guarantees initialization, map lookups return `T | undefined`, and APIs accept `Token | null | undefined`
  where callers pass absent values.

## Consequences

- Every finding in a diff comes from the change, which makes reviews and agent runs predictable.
- The strict pass surfaced real defects instead of only noise, for example the parent search in
  `SourceContext.ruleFromPosition`, empty-string handling for `outputDir`/`baseDir`, and the parent walk in
  `GrammarDebugger.getVariables`.
- Dependency upgrades now surface API changes at compile time (`RuleStartState.isLeftRecursiveRule`, `Uri` icon paths
  in `TreeItem.iconPath`, `.mjs` entries of `@unicode/unicode-18.0.0`).
- Test files are part of the root `tsconfig.json` and therefore type checked by `npm run check` (via `tsc -b`), but
  `npm run lint` covers `src/**/*.ts` only; linting test files is a separate, not yet enforced step.
- Pre-existing suppressions that are still needed (for example `unbound-method` for the D3 zoom callback) are kept
  narrowly and documented at the line.

## Alternatives

- **Keep a tolerated baseline and lint only changed files.** No reliable signal; the "do not make it worse" rule
  cannot be enforced.
- **Relax type-checked lint rules.** Those rules caught exactly the recurring problems: unsafe casts, unnecessary
  conditions, unsafe enum comparisons and assignments.
- **Silence individual errors with `// @ts-expect-error`.** Hides the error from the next API change on the same line.
