# Parser Generation

## General

When enabled the extension creates parser and lexer files after each change of your grammar, once editing pauses briefly, and also on save. This can either be used for internal operations only or to generate these files for your own use. Many features in the extension depend on generated interpreter data (e.g. to generate railroad diagrams or debug grammars, as well as ATN graphs). Grammar diagnostics also come from the generation run, so at least internal parser generation must be enabled for error reporting. It is strongly recommended to keep generation on.

There are a number of settings, which control the generation process. See [the related settings](extension-settings.md#parser-generation) for more details.

## The Generation Process

Parser and lexer files are generated in-process by [antlr-ng](https://github.com/mike-lischke/antlr-ng), which is bundled with the extension. No separate Java installation or antlr-ng jar is required. The default target generators shipped with antlr-ng support TypeScript, Java, C++, C#, Go, Python3, Dart, Swift and PHP. The target language is taken from the grammar's `language` option or the `antlr4.generation.language` setting; without either, Java is used.

The entire process runs in the background after a short delay following a grammar edit (and on save) and can take a few seconds for larger grammars. Unsaved editor content is passed directly to antlr-ng, so diagnostics do not require saving the file first. While the generation is in progress a dot animation is shown in the status bar of vscode.

## Generated Data and Information

Generating parser files with antlr-ng not only produces interpreter data, but also reports grammar errors and warnings. These antlr-ng diagnostics are the extension's only grammar diagnostics, covering syntax errors, unknown references, left recursion and other semantic problems. With the generation mode `none`, no antlr-ng run happens and no diagnostics are produced.
