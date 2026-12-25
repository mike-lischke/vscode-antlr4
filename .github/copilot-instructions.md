---
description: Project-wide engineering guidelines for the vscode-antlr4 VS Code extension (antlr-ng grammar support). Load these instructions whenever a new session starts and follow them consistently. Do not change these instructions without explicit approval from the user.
---

# vscode-antlr4 — Project Instructions

`vscode-antlr4` is the VS Code extension for antlr-ng grammar files (`.g`, `.g4`). It targets VS Code `^1.150.0` and is
written in TypeScript as an ESM package (`"type": "module"`) whose extension entry point is bundled by Vite into the
ES module `out/main.mjs`. It builds on `antlr4ng` (antlr-ng runtime), `@antlr-ng/antlr-ng` and its default target
generators (in-process grammar processing and target parser generation, currently `@antlr-ng/antlr-ng` 2.1.0 and
`@antlr-ng/antlr-ng-default-generators` 2.0.0), `antlr4-c3` (symbol tables and code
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
- Never suppress ESLint or TypeScript diagnostics without explicit prior approval from the user — no
  `eslint-disable`/`eslint-disable-next-line`, inline rule overrides, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`,
  global rule/file exclusions, relaxed `tsconfig*.json` options, or `any`/unsafe casts used to silence an error.
  Fix the underlying cause; if a suppression seems unavoidable, stop and ask the user with the exact diagnostic, file
  and location first. Existing suppressions are not a pattern to copy. The same approval rule applies to
  `// cspell: disable`.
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
- Each TS file contains at most one class (`max-classes-per-file`), and its file name must match the class name
  (`local/class-file-name`).
- Do not collect multiple module-level functions in one TS file. Group cohesive local helper/API functions in a
  class with static methods (for example `AnalysisInterpreter`). Data-oriented utility modules made up of top-level
  constants and lookup functions (such as `unicode.ts`) are exempt.
- Avoid small TS files that only contain a few interface declarations. Group interfaces that serve the same task in an
  existing type module (for example `GrammarModel.ts`).
- Implement parameterless methods that mainly return state or data as getters (for example `private get backend()`).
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
  `npm run test-coverage` runs the same suite with coverage thresholds. `npm run test` runs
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
  generated file existence, graph nodes/links, RRD models/layouts, parse trees). The repo does not use snapshot tests.
- Focus a single test with `it.only`/`describe.only` while debugging inside the spec file, and remove it before
  finishing. Do not skip tests without a documented reason (existing skipped tests are leftovers, not a pattern to
  copy).
- `npm run lint` lints `src/**/*.ts` and `tests/**/*.ts` with the same rules.
- Extension-host E2E tests live in `tests/e2e/*.test.ts` and use Mocha globals with `@vscode/test-cli` and
  `@vscode/test-electron`. `npm run test:e2e` builds the extension, compiles the tests with `tsconfig.e2e.json` into
  `.vscode-test-out/`, downloads a VS Code build into `.vscode-test/` and opens the fixture workspace
  `tests/e2e/workspace`. `npm run test:e2e` runs in CI (wrapped in `xvfb-run` on Linux) and in `vscode:prepublish`
  during packaging; it needs Electron and a display. The runner skips unrelated built-in extensions (Copilot chat,
  git) and `scripts/RunE2e.ts` filters VS Code platform log lines from the runner output, so only build/test output
  remains. Clean fixture output such as `generated/` and `.e2e-tmp/` in the tests.
- Note: existing failures that are unrelated to your change should be reported, not silently fixed.

---

## Commands

| Purpose | Command |
|---------|---------|
| Install dependencies | `npm i` |
| Lint, type-check and build | `npm run check` |
| Build the extension bundle (transpile only) | `npm run build` |
| Lint sources and tests | `npm run lint` |
| Lint one file | `npx eslint <file>` |
| Unit tests (Vitest) | `npm run test` |
| Extension-host E2E tests | `npm run test:e2e` |
| Unit tests with coverage | `npm run test-coverage` |
| One test file | `npm run test -- tests/backend/base.spec.ts` |
| Package the extension (`.vsix`) | `npm run package` |
| Publish to the Marketplace | `npm run publish` |

`npm run build` bundles `src/extension.ts` and the webview scripts with Vite (`vite.config.ts`) into `out/main.mjs` and
`out/webview-scripts/*.mjs` as ES module builds with `vscode` and Node builtins external; Vite only transpiles. The
type check runs in `npm run check`, which runs ESLint, `npm run tsc:native -- -b` (the native TypeScript 7 CLI from the
`typescript-native` alias, which type-checks the root project without emitting files) and the Vite bundle
(`npm run bundle`). The extension package entry is `./out/main.mjs` in `package.json`; the ESM entry point requires
VS Code 1.100 or newer, and `engines.vscode` is currently `^1.150.0` to match `@types/vscode` (see
[doc/adr/0008](../doc/adr/0008-esm-extension-entry-point.md)). The code uses `import.meta.dirname` instead of
`__dirname`. The `typescript` 6.0.3 package remains installed because `typescript-eslint` uses its API.

CI (`.github/workflows/nodejs.yml`) runs on push/pull request to `main` and on `v*` tags with Node 24.x and 26.x:
`npm ci`, `npm run check`, `npm test` and `npm run test:e2e` via `xvfb-run`. Tags additionally verify that the tag
matches `package.json` and that the lockfile only references the npm registry, then package the VSIX from the Node
24.x job and publish it through Marketplace Trusted Publishing (OIDC). `vscode:prepublish` runs `npm run check`, `npm test`, `npm run test:e2e` and `npm run bundle:package` before
`vsce package`/`publish`. Neither the build nor the tests need a JDK.

---

## Branding

- Always use the brand name `antlr-ng` when the product or tool is mentioned; do not refer to it as ANTLR or ANTLR4.
- Technical identifiers stay unchanged (for example the ANTLR grammar language, ANTLRv4 parser and generated files, the
  `antlr4.*` settings and commands, and package names) unless a rename is explicitly requested.

---

## Documentation

- User documentation (`readme.md`, `release-notes.md` and the user-facing `doc/*.md` files such as
  `doc/extension-settings.md`, `doc/parser-generation.md`, `doc/grammar-debugging.md`,
  `doc/graphical-visualizations.md`, `doc/grammar-refactorings.md`, `doc/legacy-grammar-conversion.md`,
  `doc/formatting.md`, `doc/sentence-generation.md`, `doc/antlr4-view.md`, `doc/contribute.md`) is updated only
  directly before a release. Do not update it while features are still in development; collect the changes for release
  preparation.
- Architecture decisions remain documented in `doc/adr/` when a structural decision is made.
- The `contributes` entries in `package.json` are part of the implementation and change together with the feature.
- Release notes are grouped by version (`## 2.4.7`) with short bullets in the style of the existing entries.
- Internal refactorings, test changes and type-only changes need no user documentation.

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
