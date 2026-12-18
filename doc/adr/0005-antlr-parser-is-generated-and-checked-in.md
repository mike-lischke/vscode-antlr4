# 0005 — The ANTLRv4 parser is generated and checked in

- **Status:** Superseded by [0011](0011-generated-parser-files-are-build-output.md) and [0014](0014-pre-language-service.md)
- **Date:** 2026-12-16

## Context

The backend parses antlr-ng grammar files (`*.g`, `*.g4`) with a parser for the antlr-ng grammar language itself. The
parser is generated from the grammar definitions in `grammars/`: `ANTLRv4Lexer.g4` and `ANTLRv4Parser.g4` with the
`predefined.tokens` vocabulary from the antlr-ng repository. Target code generation for user grammars is done in
process with the `@antlr-ng/antlr-ng` library and its default target generators
([0010](0010-target-code-generation-uses-antlr-ng.md)). An earlier in-flight migration to `antlr-ng` generated the
parser into a gitignored `src/generated/`; that migration was dropped.

## Decision

- The generated backend parser lives in `src/parser/` and is checked in: `ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`,
  `ANTLRv4ParserListener.ts`, `ANTLRv4ParserVisitor.ts` and the matching `.interp`/`.tokens` files.
- It is regenerated with `npm run generate`, which runs `scripts/generate.ts` with an inline antlr-ng configuration.
  The antlr-ng CLI would resolve the grammar paths to absolute paths before generation and put local paths into the
  generated headers, so the script calls the antlr-ng API directly to keep the checked-in output reproducible. No Java
  installation is required.
- `src/parser/LexerAdaptor.ts` is hand-written. `ANTLRv4Lexer.g4` declares `superClass = LexerAdaptor` and imports the
  class from `./LexerAdaptor.js`; lexer behavior belongs in the grammar or in `LexerAdaptor`, never in generated files.
- Generated files are never edited by hand. They are excluded from ESLint by name (`src/parser/ANTLRv4*.ts`). A
  grammar change means editing the `.g4` file, regenerating with `npm run generate`, rebuilding and fixing type errors
  in the backend consumers (`SourceContext`, `DetailsListener`, `helpers.ts`, `SVGGenerator`).
- The `ANTLRv4Lexer.g4` and `ANTLRv4Parser.g4` definitions mirror the antlr-ng grammar from the antlr-ng repository,
  using `tokenVocab = predefined` and the local `LexerAdaptor` import path.
- Because the generated parser is checked in, a clean checkout builds and tests without a generation step. Target code
  generation and interpreter data (`.interp`) are produced in-process by antlr-ng; no JDK is needed for builds, tests
  or a running extension.
- `src/generated/` stays gitignored and unused. Nothing imports it and nothing regenerates into it.

## Consequences

- Grammar changes produce diffs in generated files; those diffs are reviewed as part of the change instead of being
  treated as noise.
- A grammar edit without regeneration is caught by the type check or by the tests; there is no stale parser that
  silently builds.
- The whole extension, including target code generation and tests, works without a JDK.
- The pinned `@antlr-ng/antlr-ng` and `@antlr-ng/antlr-ng-default-generators` versions determine both the checked-in
  parser and the runtime generator. Bumping them is a deliberate change with generated-output churn.

## Alternatives

- **Generate at build or test time.** Every developer and CI job would need a generation step before `npm run build` or
  `npm run test` and the generated output would still be checked in for distribution.
- **Use the antlr-ng CLI for `npm run generate`.** The CLI resolves relative configuration paths against the working
  directory; that puts absolute local paths into generated file headers and makes the checked-in output machine
  dependent.
- **Edit the generated parser by hand.** Changes are lost on the next regeneration and hide grammar-level bugs.
