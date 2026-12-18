---
name: grammar-change
description: >-
  Use when: the user changed or added an ANTLR grammar for the extension, says
  "I changed the grammar", "regenerate the parser", or after editing any file
  matching grammars/*.g4. Regenerates the backend parser, rebuilds and verifies.
---

# Grammar Change Checklist

The extension no longer ships a generated parser for the antlr-ng grammar language. Syntax parsing uses the
serialized syntax data exported by antlr-ng (`grammarSyntax`) through `GrammarSyntaxParser`/`GrammarSyntaxLexer` in
`src/language-service/syntax/`. Changes to the grammar language itself belong in the antlr-ng repository.

## 1. Locate the affected grammar

| File | Purpose |
|---|---|
| `grammars/ANTLRv4Lexer.g4`, `grammars/ANTLRv4Parser.g4` | mirror of the antlr-ng grammar, used as test fixtures for generation, ATN and sentence generation |
| `grammars/predefined.tokens` | vocabulary used by the fixture grammars |
| `tests/backend/test-data/*.g4` | test fixtures, used directly by tests |

`src/generated/` is an unused gitignored leftover — do not rely on it.

## 2. Change and verify

- After editing a grammar definition consumed by antlr-ng itself, update the antlr-ng repository and rebuild its
  distribution; syntax data (`grammarSyntax`) comes from there.
- After editing a fixture under `grammars/` or `tests/backend/test-data/`, no parser regeneration is needed. Run
  `npm run check` and the affected tests.
- `npm run check` runs ESLint, the native TypeScript 7 type check (`tsc -b`, including `src/webview-scripts`) and the
  Vite bundle. `npm run build` runs the Vite bundle only.
- `npm run test` runs the Vitest suite in `tests/backend`; `atn.spec.ts`, `bugs.spec.ts`, `symbol-info.spec.ts`,
  `advanced-symbol-info.spec.ts`, `code-generation.spec.ts`, `SentenceGenerator.spec.ts` and `debugger.spec.ts`
  parse or generate from the active fixture grammars.

## 3. Judge changed expectations carefully

- A grammar change can legitimately change the parse tree, ATN node numbers/labels, diagnostics or generated output in
  tests. Decide explicitly whether the new expectation is correct and explain the decision to the user.
- Never edit temporary test output folders to make a test pass. Fix the grammar, interpreters or the expectation
  instead.

## 4. New tests

- For a new grammar feature, add or extend a fixture under `tests/backend/test-data/` and a matching spec in
  `tests/backend/` (or a case in the existing spec of that area).
- Tests instantiate `new AntlrFacade(".", process.cwd())`, use paths relative to the repository root, call
  `backend.releaseGrammar(...)` and clean up any generated output folders.

## 5. Report

Tell the user:
- Which grammars changed and whether the change belongs to antlr-ng or to a local fixture.
- The build, lint and test results.
- Any expectations that changed and why.
