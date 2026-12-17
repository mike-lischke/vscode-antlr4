---
name: grammar-change
description: >-
  Use when: the user changed or added an ANTLR grammar for the extension, says
  "I changed the grammar", "regenerate the parser", or after editing any file
  matching grammars/*.g4. Regenerates the backend parser, rebuilds and verifies.
---

# Grammar Change Checklist

The backend parses antlr-ng grammars with a parser that is generated from this repository's own grammar definition. The
generated files live in `src/parser/` as ignored build output; after a grammar change they must be regenerated with
`npm run generate` or `npm run check` (antlr-ng via `scripts/generate.ts`, no Java needed), and the extension must be
rebuilt and verified.

## 1. Locate the affected grammar

| File | Generator | Output |
|---|---|---|
| `grammars/ANTLRv4Lexer.g4` | `npm run generate` | `src/parser/` |
| `grammars/ANTLRv4Parser.g4` | `npm run generate` | `src/parser/` |
| `grammars/predefined.tokens` | source: antlr-ng `predefined.tokens`, not generated | input for `tokenVocab = predefined` |
| `tests/backend/test-data/*.g4` | test fixtures, not generated | used directly by tests |

`src/parser/LexerAdaptor.ts` is hand-written (the base class of the generated lexer); `src/parser/ANTLRv4Lexer.ts`,
`src/parser/ANTLRv4Parser.ts`, `ANTLRv4ParserListener.ts` and `ANTLRv4ParserVisitor.ts` are generated.
`src/generated/` is an unused gitignored leftover — do not regenerate into it or rely on it.

## 2. Regenerate

- Run `npm run generate`. It executes `scripts/generate.ts`, which defines the antlr-ng configuration inline and calls
  the antlr-ng API, producing `ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`, `ANTLRv4ParserListener.ts`,
  `ANTLRv4ParserVisitor.ts` and the matching `.interp`/`.tokens` files. The API is used instead of the antlr-ng CLI so
  the generated headers contain relative grammar paths.
- The generated parser files are ignored by Git (`src/parser/ANTLRv4*`); only the grammar and hand-written files show
  up in `git status`. `npm run build` and `npm run check` run `generate` first, so a clean checkout has the files
  before type checking and tests.
- Never edit generated files under `src/parser/` to adapt them. If the grammar needs different code, change the grammar
  or the hand-written `src/parser/LexerAdaptor.ts` (the lexer superclass declared via `superClass = LexerAdaptor` and
  imported in the lexer grammar's `@header`).
- If the generated grammar changes rule/context names, update every backend consumer: `SourceContext.ts`, listeners
  (`DetailsListener`, `SemanticListener`), `helpers.ts`, `SVGGenerator.ts` and the symbol classes under
  `src/backend/parser-symbols/`. TypeScript errors from the build will point at stale context names.

## 3. Build and verify

- `npm run check` — runs `npm run generate`, ESLint, the native TypeScript 7 type check (`tsc -b`, including
  `src/webview-scripts`) and the Vite bundle; generated code imports `antlr4ng` and `LexerAdaptor` via relative `.js`
  imports.
- `npm run build` — runs `npm run generate` and the Vite bundle only; it does not type-check.
- `npm run test` — Vitest suite in `tests/backend`, especially `atn.spec.ts`, `bugs.spec.ts`, `symbol-info.spec.ts`,
  `advanced-symbol-info.spec.ts`, `code-generation.spec.ts` and `debugger.spec.ts`, which parse or generate from the
  active grammar.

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
- Which grammars changed and that the generated files under `src/parser/` were regenerated locally (they are ignored
  and not part of the diff).
- The build, lint and test results.
- Any expectations that changed and why.
