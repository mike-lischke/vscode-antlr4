# 0011 — Generated parser files are build output

- **Status:** Superseded by [0014](0014-pre-language-service.md)
- **Date:** 2026-12-16

## Context

The ANTLRv4 parser used by the backend was generated into `src/parser/` and checked in
([0005](0005-antlr-parser-is-generated-and-checked-in.md)). Generation is deterministic, runs in-process with
antlr-ng and needs no Java, so the checked-in copies mainly produced review churn whenever the grammar or generator
version changed. The antlr-ng project follows the same pattern as a normal build step: its workflow runs the build
(which generates the parser) before the tests.

## Decision

- The generated files under `src/parser/` (`ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`, `ANTLRv4ParserListener.ts`,
  `ANTLRv4ParserVisitor.ts`, the matching `.interp`/`.tokens` files) are ignored by Git (`src/parser/ANTLRv4*`).
  `src/parser/LexerAdaptor.ts` and the `grammars/` definitions remain tracked.
- `npm run generate` recreates the files from `grammars/ANTLRv4Lexer.g4` and `grammars/ANTLRv4Parser.g4`.
- The grammars under `grammars/` mirror the antlr-ng grammar of the ANTLR grammar language and use the
  `predefined.tokens` vocabulary from the antlr-ng repository. `ANTLRv4Lexer.g4` declares `superClass = LexerAdaptor`
  and imports `./LexerAdaptor.js`; lexer behavior belongs in the grammar or in the hand-written `LexerAdaptor`, never
  in generated files. Grammar options and imports must stay aligned.
- `npm run build` runs `npm run generate` and then the Vite bundle (`npm run bundle`). `npm run check` runs
  `npm run generate`, ESLint, `tsc -b` and `npm run bundle`. The build itself stays transpile-only.
- On a clean checkout run `npm run build` or `npm run check` before type checking or `npm run test`. CI runs
  `npm run check` followed by `npm test`.
- The generated parser is never edited by hand; a grammar change means editing the `.g4` or `LexerAdaptor.ts` files
  and regenerating.

## Consequences

- Generated parser changes no longer appear in diffs; only grammar and hand-written changes are reviewed.
- A clean checkout has no parser files until `npm run generate`, `npm run build` or `npm run check` has run, and
  editor type checking needs those generated files as well.
- `npm run test` requires the generated files and therefore relies on a preceding build/check in CI or locally.
- The generated files remain ignored by ESLint (`src/parser/ANTLRv4*.ts`) and excluded from the VSIX (`src/`).

## Alternatives

- **Keep the generated parser checked in** ([0005](0005-antlr-parser-is-generated-and-checked-in.md)): no generation
  step before testing, but repeated generated diffs and a stale-parser risk.
- **Generate only in a separate manual step.** Easy to forget on a clean checkout; tying generation to `build` and
  `check` keeps the local and CI workflows consistent.
