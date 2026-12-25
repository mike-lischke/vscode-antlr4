# Debugging antlr-ng grammars

## Introduction

Grammar debugging runs entirely inside the extension and uses the interpreter data produced by the in-process antlr-ng analysis. No Java installation, antlr-ng jar or manually generated interpreter files are required. Both combined and separate `.g4` grammars can be debugged. Legacy `.g`, `.g2` and `.g3` grammars must first be converted with [Convert To antlr-ng](legacy-grammar-conversion.md). The grammar must analyze without errors before a debug session can start.

The debugger steps through grammar elements in source order (rule starts and ends, terminals, rule references, alternatives and optional blocks), not just parser rule calls. See [Parser Generation](parser-generation.md) for details about analysis.

## Feature Overview

### Operations

* The following debug operations are supported:
	* **Run without debugging** - parse the test input and update the parse tree without stopping at breakpoints.
	* **Start debugging** - run the interpreter and stop at breakpoints.
	* **Step Into** - advance to the next grammar marker node, entering called rules.
	* **Step Over** - advance to the next marker node in the current rule without stopping inside called rules.
	* **Step Out** - finish the current rule and stop at the caller's next marker node.
	* **Continue** and **Pause** - resume to the next breakpoint or request a pause.

### Textual Parse Tree

Once a parse run finished a textual parse tree will be printed to the `DEBUG CONSOLE` panel in vscode (see the [Setup](#setup) section for how to enable it). This is a simple text-only representation much like a simple tree dump (but formatted).

### Live Graphical Parse Tree

When `visualParseTree` is enabled in the launch configuration, a live graphical parse tree opens in an own editor tab and updates while you step through the parse:

![Parse tree](../images/parse-tree.png)

The parse tree is always vertical and offers two layouts, switchable in the header:

* **Clustered**: align all terminal nodes on the deepest row and connect shifted leaves to their natural depth with a connector.
* **Unclustered**: keep every node at its natural depth.

The initial layout is controlled by `antlr4.parse-tree.layout`. Unary rule chains of two or more single-child rules can be collapsed into one pill node with the **Collapse Chains** button. Individual rule nodes can be collapsed or expanded by clicking their toggle, double-clicking the node or pressing Left/Right; **Collapse All** / **Expand All** toggles every branch. Collapsed branches that contain errors show a "Contains errors" note and highlight the branch in the parent node.

Header controls:

* **− / +** zoom buttons (also mouse wheel/trackpad zoom) and **Reset View** to fit the tree into the view.
* **Save SVG** exports the current tree, including expanded/collapsed state, with built-in and custom CSS.
* **Clustered / Unclustered** switches the layout.
* An error chip shows the error count (when errors exist) and jumps to the first error.
* The inspector toggle shows/hides the sidebar with error cards, the selected node inspector and the Rule/Terminal/Error legend.

Errors found by the interpreter are shown as error nodes and listed as error cards. Error cards can reveal the node in the tree. Selecting a node shows its kind, token range, rule/chain details and error information; selecting a node also selects the matching debug stack frame and reveals the rule definition in the editor, and selecting a stack frame highlights the matching node. `antlr4.parse-tree.hiddenTokenNames` hides matching terminal nodes (for example whitespace tokens). While an automatic update is running, the existing tree stays visible under an **Updating parse tree…** overlay instead of being blanked.

### Actions and Semantic Predicates

Grammars can contain code in the target language of the generated lexer/parser. This can be support code in named actions (e.g. `import` or `#include` statements), other code within rules to support the parsing process (unnamed actions) or semantic predicates, to guide the parser. The debugger will try to evaluate any such action/predicate code when it encounters it, using a standalone JS VM context. To make this work, however, this code must be written in JS.

Executing this code alone makes not much sense, usually. It often requires the infrastructure (base lexer/parser classes and so on) to interact with them. However, the debugger uses the antlr-ng interpreter classes, which do not have access to that infrastructure. Instead you have to provide a mock up, against which action and predicate code can be executed. The mock code should reside in a plain Javascript file (no module), which is loaded into the same JS VM context where the action code is evaluated (see the [Setup section](#setup) for how to enable it). On every launch of a debugging session a new JS context is created with the evaluated code of the specified action file using [`vm.runInNewContext`](https://nodejs.org/api/vm.html#vm_vm_runinnewcontext_code_contextobject_options). Because of that you can change your mock code between debugger runs to modify the parsing behavior.

For example:

```Javascript
"use strict";

const version = 2;
const doesItBlend = () => true;
```

Errors during execution are reported back to get a chance of fixing any problem. With that action JS file in place you can then use semantic predicates and actions during debugging. Action files are only evaluated when the workspace is trusted.

## Setup

What is needed to debug a grammar?

* A valid `.g4` grammar, either combined or as separate lexer/parser grammars, which analyzes without errors. Grammars that require a custom base lexer/parser class may need the corresponding support code in the action/predicate JS file.
* The antlr-ng analysis must be able to produce interpreter data for the grammar. This happens automatically in-process while you edit; there is no settings flag to enable it.
* Test input entered in the **Input** view in the Run and Debug sidebar. The input is saved per workspace. If the input is empty when a debug session starts, the view opens and waits for input; **Start Debugging** (or Ctrl/Cmd + Enter) submits it, and **Cancel** stops the launch.
* Optionally an action file for semantic predicates and actions. It is only evaluated in a trusted workspace.
* A launch configuration in VS Code to configure your debug sessions.

The **Parsing** view in the same sidebar sits above the **Input** view and contains two switches:

* **Update on grammar save** (default on): saving the grammar (or a grammar it depends on) reparses the open parse tree automatically.
* **Update on input change** (default on): changing the persisted debug input reparses the open parse tree automatically.

Both switches are stored per workspace. Automatic reparses reuse the last debug configuration and only run when a parse tree is open for the active grammar, no debug session is currently active and the input is not empty. They run without taking focus away from the sidebar and without showing the debug toolbar or status bar; the temporary debug session becomes the remembered configuration for subsequent updates.

A typical launch config looks like this:

```json
{
    "version": "2.0.0",
    "configurations": [
        {
            "name": "Debug antlr-ng grammar",
            "type": "antlr-debug",
            "request": "launch",
            "grammar": "grammars/Example.g4",
            "actionFile": "grammars/exampleActions.js",
            "startRule": "start",
            "printParseTree": true,
            "visualParseTree": true
        }
    ]
}
```

The value for `type` must be `"antlr-debug"` to denote a debug configuration for antlr-ng grammars. For `request`, `"launch"` must be set (attach is not supported). A name for the configuration is also mandatory. The test input is entered in the **Input** view instead of a launch configuration property. If `grammar` is omitted, the extension uses the active grammar editor, then the grammar of the active grammar webview, then a visible grammar editor, or the only open grammar document. The `actionFile` parameter refers to a file structured as described in [Actions and Semantic Predicates](#actions-and-semantic-predicates). `startRule` selects the entry rule; if omitted, the first parser rule is used. `trace` logs internal debugger messages to the debug console. `printParseTree` (default `true`) prints a textual parse tree to the debug console. `visualParseTree` opens the graphical parse tree; it is enabled in the suggested configuration and snippets, and can be set to `false` to suppress the webview. All file entries can [use variables](https://code.visualstudio.com/docs/editor/variables-reference) such as `${file}` or `${workspaceFolder}`.
If the variables provided by visual studio are not sufficient, the project [Command Variable](https://marketplace.visualstudio.com/items?itemName=rioj7.command-variable) can help.

Example:
```json
{
    "version": "2.0.0",
    "configurations": [
        {
            "name": "Debug antlr-ng grammar",
            "type": "antlr-debug",
            "request": "launch",
            "grammar": "${file}",
            "startRule": "grammar",
            "printParseTree": true,
            "visualParseTree": true
        }
    ]
}
```

Example of the use of Command Variable:

```json
{
    "version": "2.0.0",
    "configurations": [
        {
            "name": "Debug antlr-ng grammar",
            "type": "antlr-debug",
            "request": "launch",
            "grammar": "${file}",
            "startRule": "${input:fileBasenameNoExtensionLowerCase}",
            "printParseTree": true,
            "visualParseTree": true
        }
    ],
    "inputs": [
        {
          "id": "fileBasenameNoExtensionLowerCase",
          "type": "command",
          "command": "extension.commandvariable.transform",
          "args": {
            "text": "${fileBasenameNoExtension|lowerCase}"
          }
        }
      ]
}
```

To tell the interpreter where to start parsing we need a start rule. You can omit it, in which case the interpreter starts with the first parser rule in the grammar. Specifying a rule allows you to parse only a sublanguage (say, only expressions) or another subrule instead of the entire possible language, which is useful when focusing on the grammar parts that need fixing.

The boolean parameters control the visual output. `printParseTree` causes the debugger to print a textual parse tree to the **Debug Console** after a parse run (or on completion of a breakpoint run). `visualParseTree` creates or shows the graphical parse tree webview and updates it on each step. Running without debugging still updates the graphical parse tree when it is open, but does not stop at breakpoints.

## Debugging

#### Breakpoints

Breakpoints are line-based and are resolved to all grammar marker nodes on that source line. They can be set on rule starts and ends, individual terminals, rule references, alternative markers and block elements. The marker represents the user-visible grammar element that the debugger is currently executing; a breakpoint on an imported grammar file is supported as well. Lines without any marker node are reported as invalid (unverified) by VS Code. When a marker enters a line with a breakpoint, execution stops; repeated markers on the same line do not retrigger the breakpoint until the marker leaves and re-enters that line.

#### Debugger Stepping

The debugger does not expose raw ATN states. A graph of grammar nodes is built from the syntax tree and the antlr-ng analysis, and each user step walks one node of that graph. Paths include skipped optional or loop elements, choose the alternative that is actually taken, and show rule starts and ends around calls and returns. For a rule call, the call node marks the referenced rule, and after the return the next node in the caller is marked. Left-recursive rules are mapped through the transformed left recursion so steps still point at the source grammar.

The call stack contains one frame per active rule with the marker node's source file and range. Selecting a frame in the debug view moves the grammar editor to that position; selecting a parse tree node selects the corresponding stack frame and reveals the rule definition.

#### Debug Information

During debugging the following information is shown:

* **Globals**: the test input, input size, current error count and the remaining input tokens. Expanding a token shows its text, type, line, offset, channel, token index and source range.
* **Call stack**: the active grammar rules with their source positions, including rules from imported grammars.
* **Breakpoints**: validated and unverified breakpoints on grammar lines and imported files.
* **Parse tree**: textual output in the Debug Console and/or the live graphical parse tree.

#### Limitations

1. The debugger uses the lexer and parser interpreters from antlr-ng. They use the same prediction engine as the generated parser but cannot execute target runtime code, except for action/predicate code evaluated in the JS context described above.

2. The interpreters are implemented in TypeScript and run in the extension host, so parsing is slower than a generated parser. It is intended for error search and grammar exploration, not production parsing.

3. Left-recursive rules cache and unroll parser rule contexts on exit. Incremental parse-tree updates therefore may not show a recursive rule's final shape until that recursive invocation has been left.

4. Parser rule context variables, parameters and return values are not available in the interpreter parse tree and cannot be inspected.

5. The debugger maps analysis results to grammar source markers rather than stepping through predictions lookahead. The editor and stack trace point at the grammar element being executed, not at an intermediate ATN state.
