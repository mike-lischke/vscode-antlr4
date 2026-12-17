# Parser Generation

## General

When enabled the extension creates parser and lexer files on each save of your grammar. This can either be used for internal operations only or to generate these files for your own use. Many features in the extension depend on generated interpreter data ((e.g. to generate railroad diagrams or debug grammars, as well as ATN graphs). Also error reporting delivers more details, when at least internal parser generation is enabled. So, it's strongly recommended to keep the generation on.

There are a number of settings, which control the generation process. See [the related settings](extension-settings.md#parser-generation) for more details.

## The Generation Process

Parser and lexer files are generated in-process by [antlr-ng](https://github.com/mike-lischke/antlr-ng), which is bundled with the extension. No separate Java installation or antlr-ng jar is required. The default target generators shipped with antlr-ng support TypeScript, Java, C++, C#, Go, Python3, Dart, Swift and PHP. The target language is taken from the grammar's `language` option or the `antlr4.generation.language` setting; without either, Java is used.

The entire process runs in the background after a grammar has been saved and can take a few seconds for larger grammars. While the generation is in progress a dot animation is shown in the status bar of vscode.

## Generated Data and Information

Generating parser files with antlr-ng not only produces interpreter data, but also can output detailed error messages. These are picked up by the extension and replace the internally found problems. The internal error detection is mostly useful while changing a grammar, to avoid the lengthy process of generation. But with the native error reporting from antlr-ng you will also see more complex problems like indirect left recursion etc.
