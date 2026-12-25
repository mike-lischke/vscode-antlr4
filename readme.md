[![Build & Test](https://img.shields.io/github/actions/workflow/status/mike-lischke/vscode-antlr4/nodejs.yml?branch=main&style=for-the-badge&color=green&logo=github)](https://github.com/mike-lischke/vscode-antlr4/actions/workflows/nodejs.yml) ![License](https://img.shields.io/github/license/mike-lischke/vscode-antlr4?style=for-the-badge&color=lightgreen) [![Downloads](https://vsmarketplacebadges.dev/downloads-short/mike-lischke.vscode-antlr4.svg?style=for-the-badge&color=blue&label=Downloads)](https://marketplace.visualstudio.com/items?itemName=mike-lischke.vscode-antlr4) [![Rating](https://vsmarketplacebadges.dev/rating-short/mike-lischke.vscode-antlr4.svg?style=for-the-badge&color=yellow&label=Rating)](https://marketplace.visualstudio.com/items?itemName=mike-lischke.vscode-antlr4)

<p align="center">
<img src="misc/antlr-ng-logo.png" title="ANTLR Next Generation" alt="antlr-ng the parser generator" height="200"/><br/>
<label style="font-size: 90%">Part of the Next Generation ANTLR Project</label>
</p>
<hr />

# VS Code Extension for antlr-ng Grammars

**The** VS Code extension for [antlr-ng](https://antlr-ng.org) grammars: complete language support, in-process parser generation, a grammar debugger, visualizations, refactorings and legacy grammar conversion.

## What's New in 3.0

* **antlr-ng in-process engine**: grammar analysis, diagnostics, interpreter data and target parser generation run directly in Node.js with `@antlr-ng/antlr-ng` — no Java, antlr-ng jar or separate generation step required.
* **Parser Generation panel**: per-grammar settings for target language, package, output/import directories, listeners and visitors, with explicit **Generate**.
* **Grammar debugger and live parse tree**: node-graph stepping through grammar elements, breakpoints on any grammar line (including imports), Debug Input/Parsing views, automatic reparsing on input or grammar changes, stack-trace synchronization and a redesigned vertical parse tree.
* **Visualizations**: railroad diagrams with inline rule-reference expansion, minimap, regex filter and multi-file export; ATN graphs with routed edges, state inspector, transition filters and persisted node positions.
* **Refactorings and improvements**: extract/inline rules, left factoring, left-recursion conversions, split/combine grammars, inline imports, extract rules to imported grammars, improvement Code Lenses and the Precedence Assistant.
* **Legacy grammar conversion**: convert ANTLR v2/v3 `.g`, `.g2` and `.g3` grammars to antlr-ng syntax with a diff view and conversion report.
* **Sentence generation view**: configure and run sentence generation directly in an editor webview.
* **What's New page**: opens once after installing or updating to a new version; reopen it with **Show What's New** from the Command Palette.

## Features

![Feature Overview](images/feature-overview.png)

### Syntax Coloring & File Icons

* Syntax coloring for antlr-ng grammars (`.g4`), legacy ANTLR v2/v3 grammars (`.g`) and Markdown fenced code blocks tagged `antlr`.
* Comes with the `Complete Dark` and `Complete Light` color themes, covering all [recommended groups](http://manual.macromates.com/en/language_grammars) plus grammar-specific elements such as alternative labels, options and actions.
* Dedicated icons for `.g4`, `.g` and `.interp` files in file explorers and webview tabs.

### Editing and Navigation

* Code completion for rules, tokens, channels, modes, built-in symbols and options.
* Hover information, Go to Definition, Find References, Rename and workspace-wide symbol navigation across imports and `tokenVocab` dependencies.
* Standard Outline view plus the extension's antlr-ng sidebar views (Improvements, Grammar Dependencies, Token Channels, Lexer Modes, Actions & Predicates, Conversion Report). See [The antlr-ng View](doc/antlr4-view.md).
* Optional reference-count Code Lenses and precedence-predicate Code Lenses.

![Code completion](images/code-completion.png)

### Diagnostics

* antlr-ng analyzes the current editor content in the background and reports syntax errors, unknown references, left-recursion and semantic problems in the Problems panel. There is no separate enable switch; diagnostics update automatically with two-phase debouncing (see [Extension Settings](doc/extension-settings.md#analysis)).

### Parser Generation

* Generate lexer/parser target code in-process for Java, TypeScript, C++, C#, Go, Python3, Dart, Swift and PHP.
* Configure target language, package/namespace, output/import directories, listeners and visitors per grammar in the **Parser Generation** panel. See [Parser Generation](doc/parser-generation.md).

![Parser Generation panel](images/parser-generation.png)

### Grammar Debugging

* Start debugging from a launch configuration (or the command palette) with the grammar in the active editor, a grammar webview or the only open grammar.
* Step through grammar elements (rule starts/ends, terminals, rule references, alternatives and optional blocks) with breakpoints on any grammar line, including imported grammars.
* Enter test input in the **Input** view; enable **Update on grammar save** and **Update on input change** in the **Parsing** view to reparse an open parse tree automatically.
* The live parse tree uses a vertical clustered/unclustered layout, collapsible unary chains, error cards, node inspector, zoom/reset controls, SVG export and bidirectional stack-trace synchronization.
* Evaluate JavaScript actions and semantic predicates from an optional action file. See [Grammar Debugging](doc/grammar-debugging.md).

![Grammar debugging](images/debugging.png)

### Graphical Visualizations

* **Railroad diagrams**: deterministic layout, single-rule or full-grammar view, expandable rule references (including lexer rules via imports/`tokenVocab`), minimap, regex filter, HTML/SVG export. See [Graphical Visualizations](doc/graphical-visualizations.md).
* **ATN graphs**: routed transitions, state inspector, transition-type filters, draggable nodes and edge lanes with persisted positions, SVG export.
* **Parse tree**: interactive live view of debug runs with clustered/unclustered layouts, error summary and SVG export.

![Railroad diagrams](images/railroad-diagrams.png)

### Refactorings and Improvements

* **Code Actions**: extract rule, inline rule, left factor alternatives, left recursion conversions (precedence cascade, EBNF loops, convert to left recursion, right recursion to loops) and precedence-table editing.
* **Document-level commands**: split grammar into lexer/parser, combine lexer and parser grammars, inline imports, extract rules to an imported grammar.
* **Improvements**: structural suggestions shown as `✨ Improvement` Code Lenses and in the sidebar; dismiss or reset them per grammar.
* **Precedence Assistant**: edit an operator precedence table with live preview and apply it as a refactoring.
* See [Grammar Refactorings](doc/grammar-refactorings.md).

![Precedence Assistant](images/precedence-assistant.png)

### Legacy Grammar Conversion

* Convert ANTLR v2/v3 `.g`, `.g2` and `.g3` grammars to `.g4` via the `antlr-ng` context menu or command palette.
* Review a side-by-side diff and a clickable conversion report with warnings and information entries.
* Write the converted grammar as a new file next to the source (with overwrite confirmation); the original file is never modified.
* See [Legacy Grammar Conversion](doc/legacy-grammar-conversion.md).

![Legacy grammar conversion](images/legacy-conversion.png)

### Sentence Generation

* Open the sentence generation webview for a parser, lexer or fragment rule; configure sentence count, convergence, parser/lexer iteration limits, recursion limits, rule mappings and an optional JavaScript action file.
* Settings are remembered per grammar; generated sentences are displayed in the same view. See [Sentence Generation](doc/sentence-generation.md).

### Formatting

* Format grammar documents and selections with `antlr-format`, controlled by the `antlr4.format` settings or `// $antlr-format` comments. See [Grammar Formatting](doc/formatting.md) and [Extension Settings](doc/extension-settings.md#formatting).

### More Information

Documentation for specific topics:

* [Extension Settings](doc/extension-settings.md)
* [Parser Generation](doc/parser-generation.md)
* [Grammar Debugging](doc/grammar-debugging.md)
* [Graphical Visualizations](doc/graphical-visualizations.md)
* [The antlr-ng View](doc/antlr4-view.md)
* [Grammar Refactorings](doc/grammar-refactorings.md)
* [Legacy Grammar Conversion](doc/legacy-grammar-conversion.md)
* [Grammar Formatting](doc/formatting.md)
* [Sentence Generation](doc/sentence-generation.md)
* [How to Contribute](doc/contribute.md)

## Known Issues

See the [Git issue tracker](https://github.com/mike-lischke/vscode-antlr4/issues).

## Release Notes

See [release-notes](./release-notes.md).

## How To Contribute

If you want to create your own version of this extension or plan to contribute to its development, follow the steps in [contribute.md](./doc/contribute.md).

## License

MIT — see [License.txt](./License.txt).
