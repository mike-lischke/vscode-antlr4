# 0005 — The ANTLRv4 parser is generated and checked in

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The backend parses ANTLR4 grammar files (`*.g`, `*.g4`) with a parser for the ANTLR4 grammar language itself. The
parser is generated from the grammar definitions in `grammars/`: `ANTLRv4Lexer.g4` and `ANTLRv4Parser.g4` with the
`predefined.tokens` vocabulary from the antlr-ng repository. Target code generation for user grammars also needs the
ANTLR4 tool, which the extension runs as
a Java process with the jar shipped by `antlr4ng-cli`. An earlier in-flight migration to `antlr-ng` generated the
parser into a gitignored `src/generated/`; that migration was dropped.

## Decision

- The generated backend parser lives in `src/parser/` and is checked in: `ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`,
  `ANTLRv4ParserListener.ts`, `ANTLRv4ParserVisitor.ts` and the matching `.interp`/`.tokens` files.
- It is regenerated with `npm run generate`, which calls the `antlr4ng-cli` 2.0.0 CLI. This requires a JDK on `PATH`
  or `JAVA_HOME`:

  ```shell
  antlr4ng -Dlanguage=TypeScript -visitor -Xexact-output-dir grammars/ANTLRv4Lexer.g4 \
      grammars/ANTLRv4Parser.g4 -o src/parser
  ```
- `src/parser/LexerAdaptor.ts` is hand-written. `ANTLRv4Lexer.g4` declares `superClass = LexerAdaptor` and imports the
  class from `./LexerAdaptor.js`; lexer behavior belongs in the grammar or in `LexerAdaptor`, never in generated files.
- Generated files are never edited by hand. They are excluded from ESLint by name (`src/parser/ANTLRv4*.ts`). A
  grammar change means editing the `.g4` file, regenerating with `npm run generate`, rebuilding and fixing type errors
  in the backend consumers (`SourceContext`, `DetailsListener`, `SemanticListener`, `helpers.ts`, `SVGGenerator`).
- The `ANTLRv4Lexer.g4` and `ANTLRv4Parser.g4` definitions mirror the ANTLR4 grammar from the antlr-ng repository,
  using `tokenVocab = predefined` and the local `LexerAdaptor` import path.
- Because the generated parser is checked in, a clean checkout builds and tests without Java. Java (the `antlr4ng-cli`
  jar in `node_modules/antlr4ng-cli/antlr4-4.13.2-SNAPSHOT-complete.jar`) is only needed for target code generation,
  for interpreter data (`.interp`) created during an internal generation run, and for the tests that exercise these
  paths. CI runs on `ubuntu-latest`, which provides a JDK.
- `src/generated/` stays gitignored and unused. Nothing imports it and nothing regenerates into it.

## Consequences

- Grammar changes produce diffs in generated files; those diffs are reviewed as part of the change instead of being
  treated as noise.
- A grammar edit without regeneration is caught by the type check or by the tests; there is no stale parser that
  silently builds.
- Most of the extension (parsing, symbols, diagnostics, formatting, visualizations of existing data) works without a
  JDK; only generation needs Java.
- The pinned `antlr4ng-cli` version determines both the checked-in parser and the runtime generator. Bumping it is a
  deliberate change with generated-output churn.

## Alternatives

- **Generate at build or test time.** Every developer and CI job would need Java for a normal build, and a clean
  checkout would need a generation step before `npm run build` or `npm run test`.
- **Move generation in-process to `antlr-ng`.** Was attempted in a previous branch and dropped; it would remove the
  Java dependency but reopens the whole grammar bootstrap and parser migration.
- **Edit the generated parser by hand.** Changes are lost on the next regeneration and hide grammar-level bugs.
