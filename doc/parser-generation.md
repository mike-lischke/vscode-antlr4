# Parser Generation

Parser generation in the extension has two separate parts:

1. **Automatic analysis** runs in the background and is always used for diagnostics, symbols, interpreter data, railroad diagrams, ATN graphs, debugging and sentence generation. It works on the current editor content and does not require saving the grammar or installing Java.
2. **Explicit target code generation** is started by you from the Parser Generation panel. It writes lexer/parser files for the configured target language and options into the output directory.

## Automatic Analysis

After an edit the extension runs antlr-ng in-process in two debounced phases. The fast phase refreshes diagnostics after `antlr4.analysis.diagnosticsDebounce` milliseconds; the deferred phase rebuilds the grammar model (symbols, actions and interpreter data) after `antlr4.analysis.modelDebounce`. A caret move or a provider request uses the last complete model until the deferred phase finishes.

Diagnostics come exclusively from this antlr-ng analysis. They cover syntax errors, unknown references, left recursion, unsupported target languages and other semantic problems. They are published directly in the Problems panel and in the editor. There is no `none` mode that disables diagnostics; the model is also the source for debugging and visualization features.

The analysis resolves imports and `tokenVocab` grammars relative to the grammar file. The target language declared in the grammar is checked against the available default generators; if a language has no generator, a diagnostic is shown. No target source files are written by the automatic analysis.

## Opening the Parser Generation Panel

Use **Generate Parser** from the `antlr-ng` submenu (or the command palette) to open and focus the **Parser Generation** view in the bottom panel. The view follows the active grammar editor and shows the grammar name in its header.

![Parser Generation panel](../images/parser-generation.png)

The view stores its settings per grammar in the workspace state. Changing a value saves it for that grammar; the **Defaults** button resets the form to the built-in defaults. Closing the view does not discard the stored settings.

### Options

* **Target language**: overrides the grammar's `language` option. **From grammar (default)** keeps the grammar setting. If neither the panel nor the grammar specifies a language, Java is used. The bundled default generators support Java, TypeScript, C++, C#, Go, Python3, Dart, Swift and PHP.
* **Package / namespace**: package or namespace for generated code.
* **Output directory**: destination for generated files. Relative paths are resolved against the grammar file's folder; when empty, the grammar folder is used.
* **Import directory**: additional folder used to resolve grammar imports. Relative paths are resolved against the grammar file's folder; when empty, the grammar folder is used.
* **Generate listeners**: also generate listener classes/interfaces (enabled by default).
* **Generate visitors**: also generate visitor classes/interfaces (disabled by default).

The output and import directory fields have a **Browse…** button.

### Generating

Click **Generate** (or submit the form) to run target generation with the current settings. Generation happens in-process with the bundled [antlr-ng](https://antlr-ng.org) and the default target generators; no separate Java installation or antlr-ng jar is required. Generation is never triggered automatically by edits or saves.

While generation runs, the panel disables the button and shows progress. On success, the status line reports the output directory. On failure, the error is shown in the panel and as an error notification, and open grammars are rechecked so diagnostics are up to date. The progress indicator also appears in the status bar. Unsaved editor content is passed to antlr-ng, so saving before generating is not necessary.

The generated output is written to the configured output directory. Existing files in that directory can be overwritten by the target generator.
