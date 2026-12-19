# Rules for All AI Agents

These rules apply to every AI model or automation working in this repository, independent of the tool. Read them before
the first command.

## The machine belongs to its owner

- Work exclusively inside this repository's folder. Every file an agent reads, creates, changes or deletes lives there —
  temporary files, backups and scratch data included. Paths outside the repository, the system temp directory among them,
  need the user's explicit permission for that case; a task alone is not such a permission.
- Change nothing on this computer without explicit permission from the user. That includes environment variables of a
  running shell (`export`, assigning `PATH`), dotfiles such as `~/.zshrc`, global tool configuration, package
  installations, `sudo` and anything outside this repository.
- Reading files and printing information is always allowed. Writing files inside the repository is the normal case;
  everything beyond that needs a request from the user.
- Announce every step that does more than reading or editing files in the repository — builds, package installations,
  parser generation, test runs, network calls with side effects. Verification commands named under Quality gates may be
  run to check your own changes; anything else happens only when the user asks.
- Pass environment variables per invocation (`VAR=… command`) instead of exporting them for the session.
- Never name a variable `path` or `PATH` in zsh. Both are bound to the `PATH` array, so `for path in …` empties `PATH`
  for the rest of the shell session.
- Use Node.js and TypeScript for tooling: `Vitest`, `Vite`, `tsx`, `@antlr-ng/antlr-ng`, `antlr4ng`, `antlr-format`
  and the `npm` scripts of this repository. Do not use python, perl, sed or awk for logic or file editing.
- Create files with `create` and change them with `edit`; a full rewrite replaces the previous content with `edit`
  instead of deleting and recreating the file. Never delete or move a file or folder with a shell command (`rm`, `mv`)
  and never write file content through redirection or heredocs — the IDE's language services cannot follow that, so
  diagnostics go stale. Creating the parent folder of a new file with `mkdir -p` is fine.

## Never suppress diagnostics without approval

- Never suppress ESLint or TypeScript diagnostics without asking the user first. This includes adding or extending
  `eslint-disable`, `eslint-disable-next-line`, inline ESLint rule overrides, `@ts-ignore`, `@ts-expect-error`,
  `@ts-nocheck`, global rule/file exclusions, relaxed `tsconfig*.json` options, and `any` or unsafe casts introduced
  only to silence a compiler or linter error.
- Fix the underlying cause instead. If a suppression seems unavoidable, stop before editing, report the exact
  diagnostic, file and location, explain why it cannot be fixed normally, and wait for explicit user approval.
- Existing suppressions are not a precedent: do not copy them into new code.

## What this repository is

`vscode-antlr4` is the VS Code extension for antlr-ng grammar files (`.g`, `.g4`). It provides syntax highlighting,
grammar validation and diagnostics, code completion, symbol navigation, references and rename, grammar formatting,
parser generation, grammar debugging, sentence generation and graphical visualizations (railroad diagrams, ATN
graphs and parse trees).

The extension is written in TypeScript. It has a VS Code-independent backend under `src/backend/`, a transport-neutral
language service layer under `src/language-service/`, VS Code-facing providers and commands under `src/frontend/` and
`src/ExtensionHost.ts`, and browser-side webview scripts under `src/webview-scripts/`. It builds on `antlr4ng`
(runtime), `@antlr-ng/antlr-ng` and its default target generators (in-process grammar processing and target parser
generation), `antlr4-c3` (symbol tables and code completion) and `antlr-format` (grammar formatting).

## Generated code

- Grammar syntax parsing uses the syntax data exported by `@antlr-ng/antlr-ng` (`grammarSyntax`) with `antlr4ng`
  interpreters in `src/language-service/syntax/`. The repository no longer contains a generated ANTLRv4 parser; grammar
  syntax changes belong in the antlr-ng repository.
- `src/generated/` is a gitignored folder left over from an earlier setup; the current build and tests do not import
  it. Do not rely on or edit it.
- Tests generate target code into temporary folders such as `generated-general`, `generated-debugger` and `.antlr`.
  They are test output, not sources: clean them up and never edit them.

## Quality gates

- `npm run check` runs ESLint (`src/**/*.ts`), the TypeScript 7 type check (`tsc -b`, without emitting) and the Vite
  bundle (transpiling the extension to `out/main.mjs` and the webview scripts to `out/webview-scripts/*.mjs`).
  `npm run build` produces the Vite bundles without type checking; `npm run test` runs Vitest over `tests/backend`.
  Run the checks after changes and keep them clean for the code you touch.
- Keep the linter and type checker clean. Fix findings in the code; never add `eslint-disable`, `@ts-ignore`,
  `@ts-expect-error`, `@ts-nocheck`, `any` or other suppressions without prior approval from the user (see above).
- `src/webview-scripts/` is part of the root TypeScript project and is bundled as separate browser entries by Vite.
  Keep webview scripts browser-compatible: no Node.js APIs or runtime `vscode`/`d3` imports, and use `import type` for
  type-only imports.
- Tests exercise the backend through `AntlrFacade` and `SourceContext` with relative paths from the repository root.
  The extension-host E2E suite in `tests/e2e/` runs with `npm run test:e2e`; it is part of CI (with `xvfb-run` on
  Linux) and `vscode:prepublish`, and needs a VS Code download, Electron and a display. Do not start the VS Code
  extension host, install packages or run `npm run package`/`publish` unless the user asks.
- If the repository has pre-existing failures unrelated to your change, report them; do not silently fix or hide them.

## Project conventions

The coding conventions of this repository live in [.github/copilot-instructions.md](.github/copilot-instructions.md).
They bind every agent, not only GitHub Copilot.

The reasoning behind structural decisions (extension layout, generated code, AI instructions) is recorded in
[doc/adr/](doc/adr/README.md). Read the relevant record before you change one of those areas, and add a new one when
you make a decision that later work should not silently undo.

## Language

Source code, comments, documentation and commit messages are written in English. Reply to the user in the language
they write in.

When the product or tool is mentioned, always use the brand name `antlr-ng`; do not refer to it as ANTLR or ANTLR4.
Technical identifiers stay unchanged (for example the ANTLR grammar language, ANTLRv4 parser and generated files, the
`antlr4.*` settings and commands, and package names) unless a rename is explicitly requested.

## Documentation

- User documentation (`readme.md`, `release-notes.md` and the user-facing `doc/*.md` files) is updated only directly
  before a release. Do not update it while features are still in development; collect the changes for release
  preparation.
- Architecture decisions remain documented in `doc/adr/` when a structural decision is made.
- The `contributes` section of `package.json` is part of the implementation and changes together with the feature.
- Refactorings, tests and internal fixes need no user documentation change.

## Commits

- Commit only when the user asks for it. A finished task or a green test run is no reason to commit.
- Show the commit message and wait for approval before committing, even when the user did not ask to review it.
- Use present tense, imperative mood, in English (for example "Fix symbol lookup", not "Fixed …" or "Fixes …").
