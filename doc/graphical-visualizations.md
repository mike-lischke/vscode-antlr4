# Graphical Visualizations

The extension provides three kinds of graphical views: railroad diagrams (RRD), ATN graphs and parse trees. They open as editor tabs next to the grammar, use the grammar's file icon and share a common look and feel.

## Common Features

* All graphs support zooming with the mouse wheel or trackpad (in the RRD full-list view hold Ctrl/Cmd while scrolling) and panning by pressing and holding the left mouse button and dragging.
* Each graph has **Reset View** / **Reset Layout** controls in its header. In the RRD full-list view each rule section has its own reset button.
* Graphs can be detached into a separate VS Code window with the tab context menu item **Move into New Window**.
* Opening a graph panel is remembered per grammar. Closing the grammar closes its webviews; reopening the grammar restores them with their last rule and view state. The parse tree is tied to a debug session instead (see [Grammar Debugging](grammar-debugging.md)).
* All graphs can be exported to SVG, and the full railroad diagram list can also be exported to an HTML page or to one SVG per visible rule. Export adds the built-in CSS and all files listed in `antlr4.customCSS`. Exported SVGs use the light theme colors; exported HTML follows the active VS Code theme.
* CSS colors and fonts can be customized with `antlr4.customCSS`. See [Extension Settings](extension-settings.md#visualizations) for `saveDir`, `stripNamePart`, `wrapAfter`, `maxLabelCount`, hidden parse-tree tokens and the parse-tree layout mode.

## Railroad Diagrams

Railroad diagrams are available from the `antlr-ng` context menu for the rule under the caret (**Show Railroad Diagram for Rule**) or for the whole grammar (**Show Railroad Diagram for All Rules**). All parser rules, lexer rules and fragment rules are supported.

The diagrams are laid out and rendered by the extension's own deterministic layout engine. The single-rule view follows the caret and updates when the selected rule changes. The full-list view shows every rule with a regex filter in the header, a minimap for quick navigation and an individual reset button for each diagram. Typing a regular expression in the filter hides rules whose names do not match; **Save SVGs** and **Save HTML** only export the currently visible rules.

Non-terminal references in a diagram are interactive. Click a rule reference (or activate it with Enter/Space) to expand its definition inline in a bordered box with an **EXPANDED** badge. Expanded definitions can contain further expandable references and can be collapsed by clicking their header; nested expansions are removed when a parent is collapsed. Recursive rules can be expanded as long as you like, one level at a time. Terminal nodes and the synthetic "any token" node are not expandable. Expansion also works for lexer rules referenced through imports or a `tokenVocab` grammar. The current expansion state is included when exporting the diagram.

Settings: `antlr4.rrd.saveDir`, `antlr4.rrd.stripNamePart` (removes a regular-expression match from displayed rule names) and `antlr4.rrd.wrapAfter` (wraps long alternative sequences after the given number of rendered characters).

![Railroad diagram](../images/railroad-diagrams.png)

## ATN Graphs

**Show ATN Graph for Rule** opens a visualization of the internal ATN ([Augmented Transition Network](https://en.wikipedia.org/wiki/Augmented_transition_network)) that drives the lexer and parser. The graph follows the rule under the caret. It uses a routed layout that keeps transitions out of sibling subtrees, can show labels for transition targets and resolves the graph from the current in-memory analysis snapshot.

Interaction:

* Drag a node to move it. Positions snap to a grid and are saved per grammar/rule. Hold the Meta modifier key (Cmd on macOS, Windows/Super key on other platforms) while dragging to push nodes to the right along with the dragged node.
* Double-click a moved node to return it to its computed position.
* Drag a vertical transition segment to move its routing lane; edge routing is saved as well.
* Click a state to show its details in the sidebar inspector: state type, id, incoming/outgoing counts and descriptions. The sidebar also shows a state legend.
* Use the **Transitions** filter buttons (All, Epsilon, Atom, Rule) to show or hide transition types and see their counts.
* **Reset Layout** restores the initial zoom/pan and clears moved node positions and edge lanes for the current rule.
* **Save SVG** exports the current graph.

Settings: `antlr4.atn.saveDir` and `antlr4.atn.maxLabelCount`.

![ATN graph](../images/atn-graph.png)

## Parse Tree

The parse tree is a live view of a debug run. It uses a vertical clustered or unclustered layout, collapses unary rule chains, supports per-node and global collapse/expand, preserves view state across automatic reparses and synchronizes selection with the debugger stack. Errors are marked on nodes and summarized in the sidebar, and **Save SVG** exports the tree. See [Grammar Debugging](grammar-debugging.md#live-graphical-parse-tree) for all controls and settings.
