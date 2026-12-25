# 0010 — Target code generation uses antlr-ng in-process

- **Status:** Accepted
- **Date:** 2026-12-16
- **Superseded in part by:** [0014](0014-pre-language-service.md)

## Context

Target code generation and `.interp` interpreter data used to be produced by spawning Java with the antlr-ng jar from
`antlr4ng-cli`. That required a JDK on the user's machine, made generation asynchronous through a child process,
and tied the extension to an external CLI and its text error format. The grammar already comes from the antlr-ng
repository, and antlr-ng 2.0 provides a TypeScript API with target generators for all supported languages.

## Decision

- The extension depends on `@antlr-ng/antlr-ng` 2.1.0 and `@antlr-ng/antlr-ng-default-generators` 2.0.0 and runs
  `Tool.generate()` directly in the extension host. `antlr4ng-cli` and the Java process spawning code are gone.
- `SourceContext.generate` maps the extension's generation options to an antlr-ng `IToolConfiguration`:
  `outputDirectory`, listener/visitor generation, base listeners/visitors, interpreter data, declaration files for
  targets that need them (C++), package and grammar files. `AntlrNgFileSystem` adapts antlr-ng's normalized
  slash-separated paths to Node.js.
- The target generator is selected from the `language` generation option, the grammar's `language` option, or Java as
  the extension's default. All grammar dependencies are passed to antlr-ng together, so it can sort them by
  `tokenVocab`.
- antlr-ng reports structured `Issue` objects through its `ErrorManager`; `GenerationListener` converts them into the
  extension's diagnostics. Issues without a grammar file (tool failures such as internal errors) reject the
  generation run as before. These antlr-ng issues are the only grammar diagnostics; the earlier lightweight
  `ContextErrorListener`/`SemanticListener` analysis path was removed. Reference counts are updated while building
  the symbol table in `DetailsListener`.
- Generation runs automatically after a short debounce on every editor change, not only on save. `SourceContext`
  passes the current in-memory source of all participating grammars to `AntlrNgFileSystem`, so antlr-ng analyzes
  unsaved editor content and diagnostics appear without saving first.
- The `javaHomeOverride`, `alternativeJar` and `additionalParameters` settings are removed because they only described
  the external Java invocation.
- `npm run generate` runs `scripts/generate.ts`, which defines the repository's antlr-ng configuration inline and calls
  the antlr-ng API. Calling the antlr-ng CLI would resolve the grammar paths to absolute paths and write local paths
  into the generated headers.
- The TypeScript target generator is wrapped in `NullableContextTypeScriptTargetGenerator` (shared by runtime
  generation and `scripts/generate.ts`) to emit nullable lexer action handler parameters. The default generator only
  does this for lexers without modes; grammars with modes and actions (including the ANTLRv4 lexer) would otherwise
  generate TypeScript that does not type-check.

## Consequences

- No JDK is required for the extension, its tests or target code generation; generation runs in-process and completes
  synchronously inside `SourceContext.generate`.
- The bundled extension contains antlr-ng and the default target generators; the bundle is correspondingly larger,
  but no external jar lookup can fail at runtime.
- Adding a new target language means adding a generator to the runtime list in `SourceContext` (or configuring a
  generator package), not installing a jar.
- Diagnostics come from antlr-ng issues directly instead of parsing CLI output, and refresh while editing without
  requiring a save. Because generation must run for diagnostics, generation mode `none` produces no diagnostics.

## Alternatives

- **Keep spawning Java with `antlr4ng-cli`.** Requires a JDK for users and tests and keeps a secondary CLI error
  format parser alive.
- **Use the antlr-ng CLI for generation.** It always resolves paths against the working directory and writes absolute
  local paths into generated headers, which would make the generated output machine dependent.
