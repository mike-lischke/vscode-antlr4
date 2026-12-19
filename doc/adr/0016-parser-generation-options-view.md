# 0016 — Parser generation options live in a panel view

- **Status:** Accepted
- **Date:** 2026-12-19
- **Refines:** [0014](0014-pre-language-service.md)

## Context

Parser generation used the workspace-wide `antlr4.generation` settings, and the extension could generate files
automatically after edits or saves in earlier versions. Users could not adjust the options for a single grammar
without changing the workspace configuration for all grammars. VS Code has no public extension API for modal or
floating editors, so the dialog cannot use the internal modal editor group that the Settings editor uses.

## Decision

- The parser generation options are edited in a WebviewView (`antlr4.parserGeneration`) docked in the panel next to
  Output and Debug Console, contributed through `viewsContainers.panel`. Every generation option can be edited for
  the current grammar: output directory, import directory, package/namespace, target language, listeners and
  visitors.
- The `antlr4.generation` workspace settings are removed. Generation options are only stored per grammar in
  `workspaceState`, keyed by the MD5 hash of the grammar path. A grammar without stored values starts with the
  built-in defaults (empty output/import directory, package and language, listeners enabled, visitors disabled).
- The Defaults button removes the per-grammar values and resets the view to the built-in defaults. Values equal to
  the built-in defaults are not stored.
- Generation only happens on explicit request from the Generate button in the view; there is no automatic generation
  after edits or saves. The `antlr.generate` command opens and focuses the view for the target grammar instead of
  generating immediately. The Generate button sends the validated options to `ExtensionHost`, which runs the
  generation with the existing progress, ATN update, tree refresh and error handling. The view stays bound to the
  active grammar and clears when that grammar document is closed.
- The pure option normalization lives in `src/webview-scripts/ParserGenerationOptions.ts` so the provider and the
  browser-side renderer share the same defaults and validation.
- The internal `antlr.parserGeneration.generate` command runs generation with the current per-grammar settings without
  opening the view; it is used by integration tests and automation.

## Consequences

- Each grammar is generated with its own options; there are no workspace-wide generation settings anymore.
- The options form is part of the webview-scripts browser project and is bundled by Vite like the other webview
  scripts.
- Closing the panel view does not lose the stored per-grammar settings; reopening the grammar restores them.
