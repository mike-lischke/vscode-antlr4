# 0020 — Railroad diagrams expand rule references in place

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

Issue #24 asks for expanding and collapsing rule reference nodes in the railroad diagram view. A reference such as
`LineContinuation` should be replaceable by its full definition without leaving the current diagram. Rules can
reference each other recursively, so embedding all reachable definitions into the initial diagram model would make the
payload grow without bound and would couple the layout to the whole grammar instead of the displayed rule.

## Decision

- `IRRDTextNode.ruleName` keeps the original grammar rule name of a non-terminal reference, independent of
  `stripNamePart`. Terminal nodes and the synthetic `any token` node stay non-interactive.
- `RailroadDiagramLayout` accepts an expansion map keyed by a deterministic node path. When a reference at a path is
  expanded, the layout inserts a bordered container with a clickable header and lays out the referenced definition
  inside it. Nested references get paths below the expansion and can be expanded independently. No additional model
  node kind is needed.
- Clicking a non-terminal reference (or activating it with Enter/Space) posts a `getRailroadDiagram` message to the
  extension. `RailroadDiagramProvider` resolves it through the language service with the current RRD settings and
  answers with a `railroadDiagram` message containing the requested diagram. The renderer caches expansions per
  rendered diagram and re-runs the layout without rebuilding the webview.
- Clicking the header of an expanded definition collapses it and drops expansions nested below that path. Expanded
  diagrams still contain regular SVG groups with `data-rrd-node`, `data-rrd-rule` and `data-rrd-expanded` attributes,
  so SVG/HTML export captures the current state and keyboard interaction remains available.
- The full-list view updates the minimap preview through a layout-change callback when a diagram expands or collapses.

## Consequences

- Layout and reference metadata remain unit-testable without a browser.
- Webview payloads stay proportional to the displayed rule; referenced diagrams are fetched lazily.
- Expansion state is per rendered diagram and lasts while the webview is open; it is not persisted in the webview
  state across reloads.
- Expanding recursive rules is user-driven and can nest until collapsed; no grammar-wide cycle analysis is needed.

## Alternatives

- **Embed all referenced rule definitions in the initial diagram.** Avoids message round-trips, but makes recursive or
  heavily shared grammars produce unbounded payloads and requires expansion state in the backend model.
- **Open the definition in a separate diagram view.** Avoids nested layout, but loses the in-place context requested by
  the issue.
- **Render expanded definitions as HTML overlays.** Keeps the SVG layout untouched, but breaks SVG export and makes
  nested railroad layout geometry inconsistent with the surrounding diagram.
