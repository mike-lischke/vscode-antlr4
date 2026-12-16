---
name: grammar-change
description: >-
  Use when: the user changed or added an ANTLR grammar for the extension, says
  "I changed the grammar", "regenerate the parser", or after editing any file
  matching grammars/*.g4. Regenerates the backend parser, rebuilds and verifies.
---

# Grammar Change Checklist

The backend parses ANTLR4 grammars with a parser that is generated from this repository's own grammar definition. The
generated files live in `src/parser/` and are checked in; after a grammar change they must be regenerated with
`npm run generate` (the `antlr4ng` CLI, which needs Java), and the extension must be rebuilt and verified.

## 1. Locate the affected grammar

| File | Generator | Output |
|---|---|---|
| `grammars/ANTLRv4Lexer.g4` | `npm run generate` | `src/parser/` |
| `grammars/ANTLRv4Parser.g4` | `npm run generate` | `src/parser/` |
| `grammars/LexBasic.g4` | `npm run generate` | `src/parser/` |
| `tests/backend/test-data/*.g4` | test fixtures, not generated | used directly by tests |

`src/parser/LexerAdaptor.ts` is hand-written (the base class of the generated lexer); `src/parser/ANTLRv4Lexer.ts`,
`src/parser/ANTLRv4Parser.ts`, `ANTLRv4ParserListener.ts`, `ANTLRv4ParserVisitor.ts` and `LexBasic.ts` are generated.
`src/generated/` is an unused gitignored leftover — do not regenerate into it or rely on it.

## 2. Regenerate

- Run `npm run generate`. It runs the `antlr4ng` CLI with
  `-Dlanguage=TypeScript -visitor -Xexact-output-dir grammars/LexBasic.g4 grammars/ANTLRv4Lexer.g4
  grammars/ANTLRv4Parser.g4 -o src/parser`, producing `ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`,
  `ANTLRv4ParserListener.ts`, `ANTLRv4ParserVisitor.ts`, `LexBasic.ts` and the matching `.interp`/`.tokens` files.
- The generated parser files are checked in, so the changed files show up in `git status`; report them to the user.
- Never edit generated files under `src/parser/` to adapt them. If the grammar needs different code, change the grammar
  or the hand-written `src/parser/LexerAdaptor.ts` (the lexer superclass declared via `superClass = LexerAdaptor` and
  imported in the lexer grammar's `@header`).
- If the generated grammar changes rule/context names, update every backend consumer: `SourceContext.ts`, listeners
  (`DetailsListener`, `SemanticListener`), `helpers.ts`, `SVGGenerator.ts` and the symbol classes under
  `src/backend/parser-symbols/`. TypeScript errors from the build will point at stale context names.

## 3. Build and verify

- `npm run build` — native TypeScript 7 type check/build (`tsc -b`, including `src/webview-scripts`) and esbuild bundle;
  generated code imports `antlr4ng` and `LexerAdaptor` via relative `.js` imports.
- `npm run test` — Jest suite in `tests/backend`, especially `atn.spec.ts`, `bugs.spec.ts`, `symbol-info.spec.ts`,
  `advanced-symbol-info.spec.ts`, `code-generation.spec.ts` and `debugger.spec.ts`, which parse or generate from the
  active grammar.
- `npm run lint` — ESLint over `src/**/*.ts`; generated parser/lexer files and `src/parser/LexBasic.ts` are ignored.

## 4. Judge changed expectations carefully

- A grammar change can legitimately change the parse tree, ATN node numbers/labels, diagnostics or generated output in
  tests. Decide explicitly whether the new expectation is correct and explain the decision to the user.
- Never edit generated files under `src/parser/` or temporary test output folders to make a test pass. Fix the grammar,
  `LexerAdaptor`, listeners/interpreters or the expectation instead.

## 5. New tests

- For a new grammar feature, add or extend a fixture under `tests/backend/test-data/` and a matching spec in
  `tests/backend/` (or a case in the existing spec of that area).
- Tests instantiate `new AntlrFacade(".", process.cwd())`, use paths relative to the repository root, call
  `backend.releaseGrammar(...)` and clean up any generated output folders.

## 6. Report

Tell the user:
- Which grammars changed and which generated files under `src/parser/` were regenerated.
- The build, lint and test results.
- Any expectations that changed and why.
- That the generated parser files are checked in, so the regenerated files belong in the change.
