# 0019 — Parse trees use vertical clustered and unclustered layouts

- **Status:** Accepted
- **Date:** 2026-12-21
- **Supersedes in part:** [0009](0009-webview-scripts-are-bundled-by-vite.md)

## Context

The parse tree webview rendered a horizontal or vertical D3 tree, optionally clustered, with fixed node sizes and an
input token ruler. That duplicated the token list already shown by the debug view and made large trees hard to read
because unary rule chains consumed a full row or column per rule.

The redesign uses a top-down layout that can switch between clustered (all leaves share one baseline) and
unclustered (every node stays at its natural depth), with nodes sized from their text, collapsible unary rule chains
and individually expandable/collapsible subtrees. Node colors come from the design palette; the surrounding webview
chrome follows the ATN graph view.

## Decision

- The parse tree is always vertical. The header switcher toggles between clustered and unclustered layouts; the
  `antlr4.debug.visualParseTreeHorizontal` and `antlr4.debug.visualParseTreeClustered` settings are removed.
- `src/webview-scripts/ParseTreeLayout.ts` computes the layout without D3: it builds the visible tree (applying
  manually collapsed nodes and optional unary chain collapsing), aligns leaves on the deepest row when clustered and
  keeps natural depths when unclustered, measures parents over their children and returns deterministic node positions
  for tests.
- `ParseTreeRenderer.ts` measures node widths from their rendered text and renders the tree and edges as SVG with the
  existing Zoom/Pan behavior. Unary chains of two or more single-child rules collapse into one pill node; rule nodes
  with children expose a collapse toggle and support double click and Left/Right keys.
- Leaves shifted to the deepest row in clustered mode keep a connector on their natural depth. The parent edge ends
  at the connector and a vertical stem continues to the leaf, keeping long edges out of sibling subtrees.
- The header uses the shared `graphHeader` structure. The sidebar holds error recovery cards, the selected node
  inspector and the Rule/Terminal/Error legend at its bottom. The term "Missing" is replaced by "Error" in the UI.
- Parser syntax error messages are captured by `GrammarDebugger` and attached to the corresponding error node as
  `IParseTreeNode.error`, so the webview shows what the interpreter reported.

## Consequences

- Parse tree layout, chain collapsing and error node collection can be unit tested under Node.
- `antlr4.parse-tree.saveDir` SVG export continues to work because the complete tree is SVG DOM and its styles live
  in `misc/light.css`.
- Custom CSS that targeted the old `.tree-node`/`.tree-leaf`/`.tree-error` classes no longer matches the parse tree.

## Alternatives

- **Keep D3 hierarchy layouts.** D3's tree/cluster layouts use uniform node sizes and cannot collapse unary chains or
  align measured text boxes without a custom layout pass anyway.
- **Render HTML nodes with an SVG edge overlay.** Auto-sizing is convenient but pan/zoom and SVG export need extra
  handling; measured SVG nodes keep the existing zoom behavior and export path.
