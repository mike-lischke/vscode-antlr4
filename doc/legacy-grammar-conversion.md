# Legacy Grammar Conversion

The extension can convert legacy ANTLR v2 and v3 grammars (`.g`, `.g2`, `.g3`) to antlr-ng syntax (`.g4`). Conversion is a syntax and structure migration aid, not a guarantee that target-language action code or tree-building logic will work unchanged. Always review the conversion report and the diff before writing the result.

## Starting a Conversion

Open a legacy grammar and choose **Convert To antlr-ng** from the `antlr-ng` submenu in the editor or Explorer context menu. The command is also available in the command palette; when no legacy grammar is active it opens a file dialog filtered to `.g`, `.g2` and `.g3`. For `.g4` files the extension explains that the grammar is already in the target syntax.

`.g` files are registered as the `antlr-legacy` language with the legacy grammar file icon; `.g2` and `.g3` files are handled by the conversion command directly. The source file is never modified by conversion.

Conversion runs the tolerant in-process converter on the current editor content. It reports syntax it did not fully understand in the conversion report and still produces a best-effort result when possible. If the input contains no recognizable ANTLR v2/v3 constructs, an error notification explains that the grammar could not be converted.

## Diff and Conversion Report

A successful conversion opens a VS Code diff between the original grammar (left) and a generated preview named `<GrammarName>.g4` (right, titled `<source> ↔ <GrammarName>.g4`). The preview is a virtual document; it is not written to disk automatically.

![Legacy grammar conversion diff and report](../images/legacy-conversion.png)

The **Conversion Report** view appears in the antlr-ng sidebar. Its description shows the source label and the number of warnings and information entries. Each report entry shows:

* a severity icon (warning or info);
* a title and line number (`Ln <n>`);
* a tooltip with the detailed explanation and source line;
* click navigation that opens the diff and reveals the corresponding line on the original grammar side.

The report view title offers three actions:

* **Write Converted Grammar**: writes the converted text as `<GrammarName>.g4` in the source grammar's folder. If the file already exists, a confirmation dialog asks before overwriting. A notification reports the written path.
* **Show Conversion Diff**: reopens the diff for the last conversion result (for example after closing the tab).
* **Clear Conversion Report**: closes the generated preview tabs, clears the report and hides the view.

Conversion output keeps the original grammar kind where possible (`lexer grammar`, `parser grammar` or combined grammar). Rule and token declarations are rewritten into the standard antlr-ng layout; comments and line endings are preserved, including comments inside options and token blocks and whitespace inside action blocks.

## What Is Converted

The converter recognizes common ANTLR v2/v3 constructs, including:

* grammar declarations and v2 parser/lexer class declarations, `lexclass`, and tree grammars (tree grammars are converted as parser grammars with a warning);
* grammar options, `tokens` blocks and token declarations, literal aliases and implicit literal token rules;
* `import` statements, options, scopes, headers and named/unnamed actions;
* parser rule headers (`returns`, arguments, `throws`, `options`, `@init`, `@after`, exceptions), alternative labels and element labels;
* lexer rules, fragments, character ranges, character sets, negated sets, case-insensitive options and common lexer actions (`skip`, `more`, channel assignments and similar) converted to lexer commands;
* left-recursion-style legacy syntax where it maps cleanly, and rule modifiers such as `protected` (converted to `fragment`).

Renamed rules and tokens, converted ranges/sets and adjusted options are recorded in the report. Rules whose names clash with antlr-ng reserved words or naming rules are renamed, and lexer rules whose names do not start uppercase are corrected.

## What Needs Manual Follow-Up

Some v2/v3 concepts have no direct antlr-ng equivalent. The converter preserves them where safe, removes them with a report entry or inserts a `TODO(antlr-ng)` comment; none of these are silently ignored:

* **AST construction** (`output = AST`, `buildAST`, tree construction/rewrite operators `^`, `!`, `->` and tree grammar rewrites): antlr-ng does not build ASTs this way. Migrate tree building to a Visitor/Listener or rule return values. The converter strips rewrite operators and AST operators and reports each removal.
* **Scopes** (grammar and rule scopes): removed with a warning/TODO; use rule parameters, return values or Visitor/Listener state instead.
* **Syntactic predicates** (`(...) =>`) and gated predicates: syntactic predicates are removed; semantic predicates are preserved but need manual migration to a JS/target-language action file for debugging or target code.
* **Actions and exception handlers**: target-language action blocks are preserved where possible but not semantically analyzed. Removed actions, preserved `@header`/`@rulecatch`/exception handlers and moved lexer actions are listed in the report.
* **Grammar options** such as `k`, `backtrack`, `output`, `ASTLabelType` and other v2/v3-only options are removed or converted where applicable; warnings mark options that require attention.
* **Case-insensitive matching**: `caseInsensitive` is set as an antlr-ng option where supported. Literals that cannot be converted safely, and parser literals under case-insensitive mode, are reported for manual review.
* **Character ranges, negated sets, nested negations and v2 escapes**: converted where possible; approximations and unsafe escapes are reported as warnings.
* **Unsupported or ambiguous syntax**: reported as `Syntax not fully understood` with the source line; the converter may preserve the offending text or skip only the affected construct so you can fix it manually.

After conversion, write the `.g4` file and check the Problems panel. The converted grammar can then be used with all antlr-ng features; you can also split a converted combined grammar with [Split Grammar into Lexer and Parser](grammar-refactorings.md#split-grammar-into-lexer-and-parser). For action and semantic-predicate simulation, see [Grammar Debugging](grammar-debugging.md#actions-and-semantic-predicates).
