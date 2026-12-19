# 0015 — Webviews are remembered per grammar

- **Status:** Accepted
- **Date:** 2026-12-19

## Context

The webview panels (all-rules RRD, single-rule RRD, ATN graph and sentence generation) are created on demand and
live independently of the grammar editor. The panels do not survive a VS Code restart, and after reopening a
grammar the user has to invoke the context menu commands again for every view.

## Decision

- `WebviewProvider` persists the last shown state of each restore-capable webview per grammar in
  `workspaceState`, keyed by the webview kind and the MD5 hash of the grammar path
  (`WebviewRestoreState.keyFor`). The state contains the panel title, the RRD `fullList` flag and the current rule
  name and index.
- The state is written whenever a webview is shown or updated and removed when the panel is closed by the user.
  `deactivate()` marks the providers as shutting down so panel disposal during shutdown does not forget the
  webviews to restore on the next start.
- When a grammar document is opened (including documents restored when the extension activates and files opened
  from the Explorer) or a grammar editor becomes active, `ExtensionHost` calls `restoreWebview` on the RRD, ATN
  and sentence generation providers. Restored panels are created without taking the keyboard focus and use the
  remembered rule state.
- When a grammar document is closed, all webviews for that grammar (including the parse tree webview) are closed
  programmatically through `closeWebview` without removing their remembered state. Reopening the grammar restores
  them.
- Providers decide whether they participate through `webviewKind`. The parse tree webview stays debug-session
  scoped and is not restored automatically.
- Async content generation captures the rule state before its first `await`, so restoring several grammars in one
  activation run does not mix up their selected rules.

## Consequences

- Reopening a grammar brings back the webviews that were open for it, both in the same session and after a VS Code
  restart.
- Remembered webviews are local to the workspace because they are stored in `workspaceState`.
- Closing a webview panel explicitly removes it from the remembered set.
