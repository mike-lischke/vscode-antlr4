# 0013 — Railroad diagrams use the extension's own layout engine

- **Status:** Accepted
- **Date:** 2026-12-17
- **Supersedes in part:** [0009](0009-webview-scripts-are-bundled-by-vite.md)

## Context

Railroad diagrams were rendered in the webview by the vendored `misc/railroad-diagrams.js` script. The backend
`SVGGenerator` emitted JavaScript constructor calls for that library, and the webview evaluated them inline. That
kept a third-party runtime asset in the extension and tied diagram layout and DOM creation to its untyped global API.
The ATN graph meanwhile uses its own TypeScript layout and renderer modules in `src/webview-scripts/`.

## Decision

- `SVGGenerator` emits a serializable railroad diagram model (`IRRDDiagramNode`) instead of JavaScript constructor
  calls.
- `src/webview-scripts/RailroadDiagramLayout.ts` computes the deterministic recursive layout, including dimensions,
  wrapping stacks, arcs, alignment and SVG primitives.
- `src/webview-scripts/RailroadDiagramRenderer.ts` turns the layout primitives into SVG DOM elements. It keeps the
  existing CSS classes (`railroad-diagram`, `terminal`, `non-terminal`, `comment`, `rrd-warning`, `rrd-predicate`)
  so the light/dark theme colors, fonts and custom CSS continue to apply.
- The RRD webviews load the bundled `RailroadDiagramRenderer.mjs` through `FrontendUtils.getOutPath`; the vendored
  `misc/railroad-diagrams.js` was removed.
- Wrapping (`antlr4.rrd.wrapAfter`) remains a backend model decision, and the wrapped flag continues to select
  left alignment instead of centered alignment.

## Consequences

- Railroad diagram layout can be unit tested without a browser, like the ATN layout.
- Vite bundles `RailroadDiagramRenderer.ts` alongside the other webview entries.
- No third-party railroad diagram library is needed at runtime; the styles in `misc/light.css` and `misc/dark.css`
  remain the single styling contract.

## Alternatives

- **Port `railroad-diagrams.js` into `src/webview-scripts/` as-is.** Removes the copied asset but keeps a large
  untyped library and its imperative DOM API instead of the project's typed layout/renderer split.
- **Generate SVG strings in the backend.** Avoids a webview script entry, but makes layout tests depend on string
  output and mixes presentation with the backend grammar model.
