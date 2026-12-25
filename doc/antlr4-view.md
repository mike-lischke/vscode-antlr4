# The antlr-ng View

The extension adds its own logo icon to the activity bar. Clicking it opens the antlr-ng view container, which contains views for the currently active grammar file. The views update after a grammar edit once the deferred antlr-ng model phase finishes. Which views are visible depends on the grammar type and its content.

![antlr-ng improvements view](../images/sidebar-improvements.png)

## Improvements

Visible for combined, parser and lexer grammars. Lists the rules that currently have structural improvements, grouped by rule name and with a count and tooltip explanations. Selecting an entry jumps to the improvement anchor in the editor and highlights it with the navigation marker. Clicking the **Reset Dismissed Improvements** button in the view title (or running the command with the same name) shows all dismissed improvements again. When no improvements exist, the view shows a placeholder.

Improvements are computed from the grammar syntax tree, for example left-factoring alternatives with a common prefix or rewriting direct left recursion as EBNF loops. They are also shown as `✨ Improvement` Code Lenses. See [Grammar Refactorings](grammar-refactorings.md#improvements) for details.

## Grammar Dependencies

Visible when the grammar has an `import` statement or a `tokenVocab` option. Lists imported grammars and the token vocabulary and opens the referenced file when selected. For a `tokenVocab` pointing to an external lexer grammar, the entry opens that grammar; a plain tokens file is shown as a dependency but cannot be opened as a grammar.

## Token Channels

Visible for combined and lexer grammars. Lists built-in and user-defined token channels. Selecting an entry navigates to its declaration.

## Lexer Modes

Visible for combined and lexer grammars. Lists built-in and user-defined lexer modes. Selecting an entry navigates to its declaration.

## Actions & Predicates

Visible for all grammar types. Lists the actions and semantic predicates defined in the grammar, grouped by kind (for example grammar actions, rule actions, predicates and lexer actions). Selecting an entry jumps to its definition and highlights it with the navigation marker. Long or multiline actions are shown with a placeholder summary in the tree.

## Conversion Report

Visible after converting a legacy ANTLR v2/v3 grammar. Its title description shows the source grammar and the counts of warnings and information entries. The tree lists conversion report entries with severity icons, title, line number and a tooltip with details. Selecting an entry opens the conversion diff and reveals the referenced line on the original grammar side. The title bar offers **Write Converted Grammar**, **Show Conversion Diff** and **Clear Conversion Report**. See [Legacy Grammar Conversion](legacy-grammar-conversion.md).

## Note on Tokens and Parser Rules

The former **Lexer Tokens** and **Parser Rules** views have been replaced by VS Code's standard **Outline** view and the symbol picker (Ctrl/Cmd + Shift + O), which use the document symbol provider and also cover imports and nested grammar symbols.