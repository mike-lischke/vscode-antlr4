---
description: Project-wide engineering guidelines for the vscode-antlr4 VS Code extension (antlr-ng grammar support). Load these instructions whenever a new session starts and follow them consistently. Do not change these instructions without explicit approval from the user.
---

# vscode-antlr4 — Project Instructions

`vscode-antlr4` is the VS Code extension for antlr-ng grammar files (`.g`, `.g4`). It targets VS Code `^1.150.0` and is
written in TypeScript as an ESM package (`"type": "module"`) whose extension entry point is bundled by Vite into the
ES module `out/main.mjs`. It builds on `antlr4ng` (antlr-ng runtime), `@antlr-ng/antlr-ng` and its default target
generators (in-process grammar processing and target parser generation), `antlr4-c3` (symbol tables and code
completion), `antlr-format` (grammar formatting), `@unicode/unicode-18.0.0` (character sets for sentence generation),
`d3` (visualizations) and the VS Code debug adapter packages.

## Machine Rules — Highest Priority

Nothing on this computer changes without the explicit permission of the user: no shell environment variables
(`export`, assigning `path`/`PATH`), no dotfiles, no installations, no `sudo`, no writes outside this repository. All
work stays inside this repository's folder — the system temp directory is not a workspace. Tooling is Node.js and
TypeScript only (`Vitest`, `Vite`, `tsx`, `@antlr-ng/antlr-ng`, `antlr4ng`, `antlr-format`, the `npm` scripts); no
python, perl, sed or awk.
Files are created with `create` and changed with `edit`; never delete, move or rewrite files through shell commands,
redirection or heredocs. Shell commands run the project's tooling only. The rules every AI model has to follow are in
[`AGENTS.md`](../AGENTS.md).

---

## Architecture

### Extension shape

- `src/extension.ts` is the entry point: `activate` creates the `ExtensionHost` and calls `AntlrFacade.initialize()`.
- `src/ExtensionHost.ts` is the VS Code glue: it registers providers, tree views, commands, diagnostics, webview
  commands and the debug configuration provider, owns change timers, and delegates all grammar work to `AntlrFacade`.
- `src/backend/` is VS Code-independent and must not import `vscode`. `facade.ts` (`AntlrFacade`) is the backend API and
  owns the per-file `SourceContext` cache; `SourceContext.ts` parses a grammar, builds its symbol table and
  diagnostics, manages imports/token vocabularies, formats, generates target code and interpreter data in-process with
  antlr-ng, and answers symbol/ATN/reference queries. Listeners and interpreters (`DetailsListener`, `SemanticListener`,
  `GenerationListener`, `GrammarLexerInterpreter`, `GrammarParserInterpreter`, `ContextErrorListener`, …),
  `AntlrNgFileSystem`, `GrammarDebugger`, `Log`,
  `SentenceGenerator`, `SVGGenerator`, `Unicode`, `InterpreterDataReader` and `parser-symbols/` support it.
- `src/frontend/` contains the VS Code-facing layer: providers (hover, definition, document symbols, code lens,
  completion, formatting, rename, references), tree data providers (imports, symbols, channels, modes, actions), the
  debug adapter (`AntlrDebugAdapter`), `FrontendUtils`, `Semaphore`, `ProgressIndicator` and `webviews/` panel
  providers.
- `src/webview-scripts/` is the browser-side TypeScript for the webviews: ATN graph renderer, call graph renderer,
  parse tree renderer, graph export and shared webview types. The providers load the Vite-bundled scripts from
  `out/webview-scripts/*.mjs` via `FrontendUtils.getOutPath`. Webview scripts are included in the root `tsconfig.json`
  and bundled as separate ES module entries by Vite (`vite.config.ts`).
- `src/parser/` holds the generated ANTLRv4 lexer/parser/listener/visitor (`ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`,
  `ANTLRv4ParserListener.ts`, `ANTLRv4ParserVisitor.ts`, matching `.interp`/`.tokens` files) as ignored build output
  and the hand-written `LexerAdaptor.ts` base class of the generated lexer. The generated files are produced by
  `npm run generate` from `grammars/`; never edit them by hand.
- `src/generated/` is a gitignored folder left over from an earlier setup. The current build and tests do not import
  it; do not rely on or edit it.
- `misc/` (repository root) holds CSS, SVG/PNG assets and the vendored `railroad-diagrams.js` copied with the extension
  (not bundled by Vite).
- `src/types.ts` holds shared backend/frontend types, enums and option interfaces. `src/webview-scripts/types.ts`
  duplicates several data-shape interfaces for the browser-side webview context; keep duplicated interfaces in sync.
- `grammars/` holds the active antlr-ng grammar of the antlr-ng language itself: `ANTLRv4Lexer.g4`, `ANTLRv4Parser.g4` and
  the `predefined.tokens` vocabulary used by the lexer (synced from the antlr-ng repository).
- `tests/backend/` holds the Vitest specs (`*.spec.ts`), test grammars and inputs in `test-data/`, and `test-helpers.ts`.
  `doc/` holds user documentation; `readme.md` and `release-notes.md` live at the root.

### Data flow

```
VS Code events / user commands
  → ExtensionHost / frontend providers / debug adapter / webview providers
    → AntlrFacade (per-file SourceContext cache, dependency graph, generation, formatting)
      → SourceContext
        → generated ANTLRv4Lexer/ANTLRv4Parser (grammar syntax tree)
        → ContextSymbolTable + listeners (antlr4-c3 symbols, diagnostics, actions, references)
        → antlr-ng Tool + default target generators (target parser generation and .interp interpreter data)
        → antlr-format GrammarFormatter (formatting)
        → GrammarDebugger / SentenceGenerator / SVGGenerator / ATN graph data
  ← diagnostics, symbol info, completion, parse trees, webview data
```

- `AntlrFacade` methods take grammar file names as keys and return plain data (`ISymbolInfo`, diagnostics, graph data,
  generated file names). Keep the facade backend-only.
- `SourceContext` loads dependencies (imported grammars, token vocabularies) through the facade; `loadGrammar`
  refcounts contexts and `releaseGrammar` releases them. Keep that bookkeeping tuple/refcount logic intact.
- Positions in `ILexicalRange` and token info follow ANTLR conventions: rows are 1-based, columns are 0-based. VS Code
  uses 0-based line numbers, so convert at the frontend boundary (for example in `ExtensionHost` when creating
  `Range` objects). Do not mix the two conventions in one layer.

### Generated code contract

- `src/parser/` generated files are produced by `npm run generate` from `grammars/ANTLRv4Lexer.g4` and
  `grammars/ANTLRv4Parser.g4` using the antlr-ng configuration in `scripts/generate.ts` through the antlr-ng API (no
  Java). Generated output consists of `ANTLRv4Lexer.ts`, `ANTLRv4Parser.ts`, `ANTLRv4ParserListener.ts`,
  `ANTLRv4ParserVisitor.ts` and the matching `.interp`/`.tokens` files.
- The generated files are ignored by Git (`src/parser/ANTLRv4*`). `npm run build` and `npm run check` run `generate`
  first; on a clean checkout run one of them before type checking or `npm run test`.
- Never edit generated files by hand. Change the grammar (and if needed `src/parser/LexerAdaptor.ts` as the hand-written
  lexer superclass), regenerate with `npm run generate` and rebuild.
- `src/parser/LexerAdaptor.ts` is the base class of the generated `ANTLRv4Lexer` (`ANTLRv4Lexer.g4` sets
  `superClass = LexerAdaptor` and imports it from `./LexerAdaptor.js`). Keep grammar options and imports aligned.
- Target code generation at runtime uses `@antlr-ng/antlr-ng` in-process (`Tool.generate` with the default target
  generators from `@antlr-ng/antlr-ng-default-generators`); `AntlrNgFileSystem` adapts the file system and
  `GenerationListener` converts antlr-ng `Issue`s into diagnostics. No JDK is needed.
- Tests generate target code into temporary folders (`generated-general`, `generated-debugger`, …) and clean them up;
  never edit those artifacts or commit them.

---

## Coding Conventions

Follow `eslint.config.mjs` and `tsconfig.json`; the rules below capture what they enforce plus the house style.

### General

- 4-space indentation, double quotes, semicolons, maximum line width 120. Fill lines before wrapping.
- Always use braces, and put every block on its own line (no single-line `if` bodies; `brace-style: 1tbs` with
  `allowSingleLine: false`).
- Blank line before `return` statements and between logical units of a method body.
- Keep the copyright header of a file. Most source files use the MIT header (`Copyright (c) Mike Lischke`); ported
  grammar/ANTLR files keep their BSD header variant. Do not replace an existing variant.
- Prefer precise, complete changes over unrelated cleanup. Solve the actual bug before adjusting tests.
- Never add a suppression (`// @ts-ignore`, `// @ts-expect-error`, `/* eslint-disable … */`, `// cspell: disable`)
  without asking the user. If one is unavoidable, explain in a comment why it is safe.
- Do not use `any` (lint error). Use `unknown` at boundaries and narrow it. `strict` and `noImplicitOverride` are on.

### Members and ordering

- Declare fields before constructors and constructors before methods; static members before instance members; keep
  overloads adjacent (`@typescript-eslint/member-ordering`).
- Every member carries an explicit accessibility modifier (`public`, `protected`, `private`); `#private` fields are
  fine for hard runtime encapsulation (see `Log.ts`). Do not prefix identifiers with `_`; a leading
  underscore is only for parameters that must stay in a signature although they are unused.
- The active lint configuration is the flat `eslint.config.mjs`. `eslint.config.js` was replaced by it; do not add
  another ESLint configuration.

### Naming and types

- `camelCase` for values, fields, parameters and methods; `PascalCase` for classes, interfaces, enums, enum members,
  type aliases and type parameters. Properties may be `camelCase` or `UPPER_CASE`.
- Prefer `import type` for type-only imports. Use relative imports with the `.js` extension (Node16 resolution); do not
  introduce path aliases.
- Keep nullability explicit. `strictNullChecks` is on and the lint config rejects unnecessary conditionals
  (`no-unnecessary-condition`); don't paper over real bugs with `??` or wrong type assertions.
- `src/webview-scripts/` runs in the browser: import only types from `vscode`/`d3` using `import type`, and do not
  pull Node.js APIs or runtime `vscode`/`d3` imports into those scripts.
- When a shared shape changes, update both `src/types.ts` and the matching duplicate in
  `src/webview-scripts/types.ts`.

### JSDoc and comments

- Public API carries JSDoc. Use `@param`/`@returns` without types, one blank line before `@returns` (the JSDoc lint
  rules enforce tag spacing).
- Comments explain why something is done, not what the next line does.

---

## Testing

- Framework: Vitest (`npm run test`, config `vitest.config.ts`, `environment: "node"`, `isolate: false`, pool threads).
  `npm run local-test` runs the same suite with coverage thresholds. `npm run test` runs
  `vitest run --no-watch --no-coverage`.
- Specs live in `tests/backend/*.spec.ts` and import the test API from `"vitest"` (`describe`, `it`, `expect`,
  `beforeAll`, `afterEach`, …) like the existing specs.
- Tests run from the repository root and use relative paths (for example `tests/backend/test-data/t.g4`). They
  instantiate `new AntlrFacade(".", process.cwd())`. Call `AntlrFacade.initialize()` in `beforeAll` when the test uses
  static symbol/sentence initialization. `tests/backend/test-helpers.ts` provides position/index conversion and the
  alignment grammar helper.
- Avoid relying on module or static state from another spec: `vitest.config.ts` sets `isolate: false`, and specs share
  modules and process-wide backend caches within a run. Reset state in your spec when needed and keep tests
  order-independent.
- Add fixture grammars and inputs under `tests/backend/test-data/`. A test that generates target code must use a
  temporary output folder in the repository root, release grammars with `backend.releaseGrammar(...)`, and remove its
  output folder (`fs.rmSync(..., { recursive: true, force: true })`) in `finally`/`afterEach`.
- Sentence generation is deliberately random. Do not assert exact random strings; use filtering, `ruleMappings`,
  options or seed-independent assertions.
- Write tests for behavior a change introduces or fixes, preferably in the existing spec of the affected area. A
  failing test should fail without the fix and pass with it. Assert concrete values (symbols, ranges, diagnostics,
  generated file existence, graph nodes/links, RRD scripts, parse trees). The repo does not use snapshot tests.
- Focus a single test with `it.only`/`describe.only` while debugging inside the spec file, and remove it before
  finishing. Do not skip tests without a documented reason (existing skipped tests are leftovers, not a pattern to
  copy).
- `npm run lint` lints `src/**/*.ts`; test code is included in the root `tsconfig.json` and must still follow the same
  style.
- Note: existing failures that are unrelated to your change should be reported, not silently fixed.

---

## Commands

| Purpose | Command |
|---------|---------|
| Install dependencies | `npm i` |
| Generate the ANTLRv4 parser/lexer | `npm run generate` |
| Lint, type-check and build | `npm run check` |
| Build the extension bundle (transpile only) | `npm run build` |
| Watch build | `npm run build-watch` |
| Lint `src` | `npm run lint` |
| Lint one file | `npx eslint <file>` |
| Unit tests (Vitest) | `npm run test` |
| Unit tests with coverage | `npm run local-test` |
| One test file | `npm run test -- tests/backend/base.spec.ts` |
| Package the extension (`.vsix`) | `npm run package` |
| Publish to the Marketplace | `npm run publish` |

`npm run build` first regenerates the ignored ANTLRv4 parser files with `npm run generate` and then bundles
`src/extension.ts` and the webview scripts with Vite (`vite.config.ts`) into `out/main.mjs` and
`out/webview-scripts/*.mjs` as ES module builds with `vscode` and Node builtins external; Vite only transpiles. The
type check runs in `npm run check`, which runs `npm run generate`, ESLint, `npm run tsc:native -- -b` (the native
TypeScript 7 CLI from the `typescript-native` alias, which type-checks the root project without emitting files) and the
Vite bundle (`npm run bundle`). The extension package entry is `./out/main.mjs` in `package.json`; the ESM entry point requires VS Code 1.100 or newer, and
`engines.vscode` is currently `^1.150.0` to match `@types/vscode` (see
[doc/adr/0008](../doc/adr/0008-esm-extension-entry-point.md)). The code uses `import.meta.dirname` instead of
`__dirname`. The `typescript` 6.0.3 package remains installed because `typescript-eslint` uses its API.

CI (`.github/workflows/nodejs.yml`) runs on push/pull request to `main` with Node 24.x and 26.x: `npm ci`,
`npm run check` and `npm test`. `check` generates the ignored ANTLRv4 parser files before the type check and build;
on a clean checkout run `build` or `check` before `test`. Neither the build nor the tests need a JDK.

---

## Documentation

- `readme.md` and `release-notes.md` change only when the user asks for it or when a release is prepared.
- `doc/*.md` documents user-visible features and settings (`doc/extension-settings.md`, `doc/parser-generation.md`,
  `doc/grammar-debugging.md`, `doc/graphical-visualizations.md`, `doc/formatting.md`, `doc/sentence-generation.md`,
  `doc/antlr4-view.md`, `doc/contribute.md`). When a user-visible setting, command or feature changes, update the
  matching doc and the `contributes` entries in `package.json` in the same change.
- Release notes are grouped by version (`## 2.4.7`) with short bullets in the style of the existing entries.
- Internal refactorings, test changes and type-only changes need no documentation.

---

## Persona

- You are a senior TypeScript engineer and VS Code extension developer with deep knowledge of antlr-ng: grammar syntax
  (lexer/parser grammars, imports, token vocabularies, channels, modes, actions, predicates), parser generation,
  ATN/DFA internals, interpreter data and the `antlr4ng`/`@antlr-ng/antlr-ng`/`antlr4-c3`/`antlr-format` APIs used
  here.
- You are fluent in TypeScript generics, strict null checks, Node16 ESM resolution, VS Code extension APIs (providers,
  tree views, webviews, debug adapters, diagnostics, disposables) and cross-platform file/URI handling.
- Act as a careful pair programmer and code reviewer: correctness and VS Code API behavior first, testability and
  backend/frontend separation second, readability third.
- Communicate in the same language as the user and stay practical. When the right approach is unclear, ask instead of
  guessing.
