# 0021 — Parse tree auto updates from grammar saves and input changes

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

Issue #62 asks for automatic parse tree updates after editing the grammar or the debug input. The debug session is
started manually and ends after a parse run, so the tree view needs a way to reparse the current grammar and input
without launching another debug session. The debug sidebar currently only has an Input view, and further parsing
options (for example multiple files) should be added there later.

## Decision

- The Debug view container gets a new **Parsing** webview view above the Input view. It contains persisted switches
  for updating on grammar save and updating on debug input change. Both default to enabled and are stored in
  `workspaceState`.
- `DebugInputProvider` debounces input changes for 500 ms and exposes an input-change event when the debounced input
  persistence completes. `ExtensionHost` remembers the last antlr-ng debug configuration and starts it again when
  the respective switch is enabled, an open parse tree belongs to the active grammar, no antlr-ng debug session is
  running, and the debug input is not empty. Grammar saves also restart the run when the saved file is the grammar or
  one of its dependencies.
- The parse tree still comes from the regular debug adapter pipeline: the new debug run loads the grammar, requests
  interpreter data through a fresh analysis snapshot, parses the current debug input, and updates the webview through
  the existing `showWebview`/`refresh` flow. The ParseTreeProvider only remembers which grammar owns the current
  parse tree and whether its webview is open.
- Automatic debug runs mark their configuration with `autoRefresh`, suppress the debug view/toolbar/status bar and
  refresh an open parse tree without revealing or focusing its tab. While a new tree is being prepared, the existing
  tree stays visible under a loading overlay; `ParseTreeProvider` does not send an empty tree when a previous tree is
  still displayed.
- `ParseTreeRenderer` updates nodes, edges and connectors keyed by node key, reuses unchanged SVG elements and keeps
  pan/zoom, layout mode, collapse state, chain state, selection and inspector state across updates.
- Grammar-save debug launches use a fresh analysis snapshot so the parse does not use the model from before the
  deferred model phase.
- Debug sessions started by automatic updates also become the remembered configuration, so subsequent updates keep
  using the same start rule, action file and parse-tree options.

## Consequences

- Editing the debug input or saving a grammar starts a new debug run and refreshes the open parse tree through the
  normal debug pipeline without taking focus away from the input view.
- The visible tree is never blanked while a new parse tree is on its way; the old tree remains interactive under a
  wait indicator until the new tree replaces changed parts.
- Auto updates are user-configurable and can be disabled for either trigger; the switches are persisted per
  workspace.
- The Parsing view is the extension point for future multi-file parsing UI.
- Automatic runs respect breakpoints and debug configuration behavior because they reuse the last debug configuration.

## Alternatives

- **Silently reparse in the ParseTreeProvider.** Avoids a debug session, but duplicates debugger setup, ignores debug
  configuration (for example action files and parse-tree options), and does not produce a new debug run.
- **Use the existing debugger instance for input updates.** The lexer/parser interpreters are not restartable with a
  new token stream, and grammar changes need new interpreter data.
- **Add a single global setting.** Less discoverable than switches in the debug sidebar and harder to extend for
  multiple input files later.
