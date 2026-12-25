# Grammar Formatting

The extension formats grammar source code with [antlr-format](https://github.com/mike-lischke/antlr-format), using the options in the **antlr4.format** settings object (see [Extension Settings](extension-settings.md#formatting)). The [clang-format](http://clang.llvm.org/docs/ClangFormatStyleOptions.html) tool served as a model for option naming and some settings. Beyond usual block, empty-line and comment formatting, the formatter offers alignments for trailing comments, lexer commands, alternative labels, predicates and other elements. Alignments apply to consecutive lines containing the element when `groupedAlignments` is on, or to the whole file; multiple alignments can be active on the same line.

![Grammar formatting](../images/formatting.png)

Format the current document or selection with VS Code's **Format Document** / **Format Selection** (`Shift+Alt+F` / `Shift+Option+F` on macOS) while an antlr-ng grammar is active. To disable formatting globally set `antlr4.format.disabled` to `true`; formatting can also be switched on and off in source with formatting comments.

The formatting feature can be controlled dynamically by special comments in the grammar source, which allow changing a setting on the fly. You can even completely switch off formatting for a file or a part of it. Below are some examples. Boolean values may be written as `on`, `off`, `true` or `false`; numbers and identifiers are accepted for numeric and word options. Names are not case-sensitive.

```
// $antlr-format on
// $antlr-format false
// $antlr-format columnLimit 150
// $antlr-format allowShortBlocksOnASingleLine true, indentWidth 8
```

Don't put anything else in a comment with formatting settings. All comment types are allowed, but single-line comments are read line by line and therefore each line must start with the `$antlr-format` introducer.

To set all settings back to their default values use `// $antlr-format reset`. It can also be combined with other options on a line. A formatting comment can turn formatting off for the following region and turn it back on later.


