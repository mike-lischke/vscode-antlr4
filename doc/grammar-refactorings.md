# Grammar Refactorings

The extension provides structural transformations for antlr-ng grammars. They are computed by the language service from the current grammar syntax tree and applied as `WorkspaceEdit`s, so VS Code's **Refactor Preview** and normal undo history work with them.

Refactorings that depend on a cursor or selection are offered as **Code Actions** in the lightbulb, the Quick Fix menu (`Ctrl+.` / `Cmd+.`), the built-in **Refactor** command (`Ctrl+Shift+R` / `Cmd+Shift+R`) and the refactoring menu. Document-level transformations are available in the `antlr-ng` context menu and the command palette. Actions that cannot run at the current position are shown disabled with a reason in the Refactor menu; the lightbulb hides disabled actions.

Style refactorings and **Improvements** are separate: improvements are structural suggestions anchored at a block or rule and can be dismissed independently. See [Improvements](#improvements) below.

## Extract Rule

Select a complete sequence of elements within one alternative, a subrule block or a whole rule body and choose **Extract rule**. The extension suggests a unique rule name, validates the name (parser rules start lowercase, lexer fragment rules start uppercase) and optionally offers to replace all identical occurrences in the same alternative. Extracting from a lexer rule creates a fragment rule. The selected text is trimmed, moved into the new rule and replaced by a reference; surrounding comments, indentation and line endings are preserved.

The action is refused when the selection crosses alternatives, lies outside a rule, includes rule arguments/returns/options or cannot be represented as a single rule element. The reason is shown in the Refactor menu or as an error message when applying the command.

## Inline Rule

Place the cursor on a rule reference and invoke **Inline rule**. Two actions are available when applicable:

* **Inline rule 'name'** replaces all references and removes the rule definition, unless another analyzed grammar depends on the rule, in which case the definition is kept.
* **Inline rule 'name' (this occurrence)** replaces only the reference at the cursor and keeps the definition.

Parser and lexer rules are supported. The inlined body is parenthesized when required (alternatives, blocks, labels or adjacent elements), single-element bodies are inserted without extra parentheses, and existing caller labels are preserved. Inlining is refused for references with arguments or element options, for rules with actions, predicates or other unsafe contents, for recursive rules, and for empty bodies.

## Left Factor Alternatives

Place the cursor on the first line of a block whose alternatives share a common prefix and choose **Left factor alternatives**. The refactoring extracts the common prefix and groups the remaining alternatives. It handles direct alternatives, partial prefixes and nested blocks, and can also factor across rule references after one level of inlining. Lexer blocks are supported too.

The action is anchored at the block start. Alternatives with actions or labels in the prefix and non-contiguous alternatives are refused with a reason. The same transformation is also reported as an improvement.

## Left Recursion Conversions

For a parser rule at the cursor the following rewrite actions may be offered:

* **Convert to precedence cascade** turns a directly left-recursive rule into a precedence-cascade form.
* **Convert to EBNF loops** removes direct left recursion and rewrites the rule with EBNF loops.
* **Edit precedence table** opens the [Precedence Assistant](#precedence-assistant).
* **Convert to left recursion** turns a precedence cascade back into a directly left-recursive rule.
* **Convert right recursion to EBNF loops** rewrites direct right-recursive alternatives as loops.

Indirect left recursion is not converted; the actions are disabled with a "break the cycle first" reason. Rules with arguments, options or named actions, unsafe labeled references, actions in recursive alternatives, missing primary alternatives, multiple precedence levels where a single cascade cannot preserve them, and alternative labels that cannot survive loop form are refused with the specific reason.

## Document-Level Refactorings

These commands work on the active grammar and are available from the `antlr-ng` submenu in the editor/explorer context menu and the command palette.

### Split Grammar into Lexer and Parser

Splits a combined grammar into two files, by default `<GrammarName>Lexer.g4` and `<GrammarName>Parser.g4`, and wires the parser's `tokenVocab` option. Implicit literal tokens receive generated names (or custom literal token names via the language service API). Imports, headers, options, actions, comments and line endings are distributed appropriately, and the two generated files are opened after applying the refactoring. Only combined grammars without grammar imports can be split; inline imports first. Name conflicts and grammar kind errors are reported as reasons.

### Combine Lexer and Parser Grammars

Combines a parser grammar with its lexer grammar (resolved via its `tokenVocab`, or selected in a file dialog) into a new combined grammar file. When the active grammar is a lexer, the command asks for the parser grammar. Combined headers, options and actions are merged; conflicting options are reported as warnings or refusals. Lexer modes, custom channels, grammar imports and missing grammar files prevent combining. Source grammars are not deleted; review the generated combined file and remove the old files manually when appropriate.

### Inline Grammar Imports

Recursively replaces all `import` statements of the active grammar with the imported grammar content. Missing files, non-grammar imports or a grammar without imports are reported. The result is a single grammar; existing comments are preserved where possible.

### Extract Rules to Imported Grammar

Place the cursor inside a rule or select one or more rules and choose **Extract Rules to Imported Grammar**. The command asks for the name of the new grammar (default `<GrammarName>Common`), creates the new `.g4` file and adds an import to the current grammar. Rules selected together must reference each other consistently; references to rules outside the selection are refused unless they are available through the new grammar kind. Lexer mode rules, literal tokens in parser rules and incompatible parser/lexer grammar kinds are refused with a reason.

## Improvements

Improvements are structural suggestions shown on the first line of their anchor block as Code Lenses with a `✨` marker and a count (for example `✨ Improvement (2)`). Clicking a lens opens a QuickPick with every improvement for that block, including a description of why it helps. Use the eye-closed button on an item to ignore it permanently for that grammar, or select it to apply it through the Refactor Preview.

The **Improvements** view in the antlr-ng sidebar groups all visible improvements by rule with their count, tooltip descriptions and jump navigation. The view title button **Reset Dismissed Improvements** (also a command) restores dismissed improvements for the active grammar. When there are no improvements the view shows a placeholder.

![Improvements in the editor and sidebar](../images/sidebar-improvements.png)

Current improvements include:

* **Left factor alternatives** for factorable parser and lexer blocks.
* **Remove left recursion** to rewrite directly left-recursive parser rules as EBNF loops.
* Improvements can mention rule references that were expanded by one level while checking for a common prefix.

Improvements are not diagnostics and do not appear in the Problems panel; style refactorings such as extract or inline are not offered as improvements. Dismissals are stored per grammar in the workspace state and filter the Code Lenses, the sidebar view and the QuickPick.

## Precedence Assistant

The **Precedence Assistant** is a webview view in the **antlr-ng Assistant** panel container. Open it with **Show Precedence Assistant** or the **Edit precedence table** code action on a directly left-recursive rule. It follows the active grammar and the rule at the cursor.

![Precedence Assistant](../images/precedence-assistant.png)

The view shows:

* the grammar and rule name;
* the **Primary alternatives** expression (non-recursive alternatives separated by `|`);
* a table of operators with **Level**, **Operator**, **Arity** (`prefix`, `infix`, `postfix`), **Associativity** (`left`, `right`) and optional **Label**;
* **+ Add operator** and per-row remove buttons;
* a live **Preview** of the generated rule;
* **Reload** to re-read the rule from the grammar and **Apply** to write the rule back.

Applying validates that the rule name starts lowercase, at least one operator and primary alternative exist, levels are positive integers and operator entries are not empty. It updates an existing rule or creates a new rule at the cursor/end of the grammar, using a normal `WorkspaceEdit` with refactoring metadata so the change can be reviewed and undone. Indirect left recursion, complex rule headers (arguments, options, named actions) and unsupported left-recursive alternatives block the assistant with an explanation; simplify the rule first.

## General Limits

* All refactorings operate on the current grammar document, except split/combine/extract which create or modify related files.
* Edits outside the changed regions are preserved; review multi-file changes in the Refactor Preview before applying.
* Transformations are syntax-directed. Target-language action code, semantic predicates and external dependencies are not analyzed semantically; when a transformation cannot preserve them safely it is refused or reported as a warning.
