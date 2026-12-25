# Sentence Generation

## General

For testing, validation or other tasks it is often useful to create random sentences from a grammar definition. It's sometimes pretty entertaining what input your grammar would accept. Usually rules are accepting more than what you would normally allow as syntax. For example MySQL identifiers can be constructed from all code points in the Unicode Basic Multilingual Plane (BMP). However this block contains many entries which are simply not useful for identifiers (control codes, unassigned code points, combining marks and more). However, sentence generation will by default create identifiers from all of those code points. More about that below.

## Usage

Open an antlr-ng `.g4` grammar in VS Code and wait until the in-process analysis has finished (usually just a moment after opening or editing). Right-click in a rule and choose **Generate Sentences for Rule** from the `antlr-ng` submenu. The extension opens the sentence generation webview in an editor tab with the rule under the caret preselected. Select any parser, lexer or fragment rule from the rule list, adjust the options, and click **Generate** (or press Ctrl/Cmd + Enter). **Defaults** restores the default settings and **Clear** removes the generated results.

A generated sentence is a single line with no formatting (whitespace is usually on a hidden channel), with a single space character between tokens. Such a string should be parsable with the grammar it was created from, though it may be accepted through different rules because multiple rules can match the same input.

## Configuring Generation

All sentence generation settings are configured directly in the webview. No separate configuration file is needed and no workspace settings are added. The last used settings are remembered per grammar in the workspace state, so reopening the view restores them. The **Defaults** button resets them to the built-in defaults. The following options are available:

- **Rule**: The parser, lexer or fragment rule to generate input for.
- **Number of sentences** (default: 1, valid range 1–1000): The number of sentences to generate in one run.
- **Convergence factor** (default: 0.25, greater than 0 and at most 1): Determines how quickly the weight for a decision converges toward 0.
- **Min parser iterations** (default: 0): The minimum number of iterations used for `+` and `*` loops in the parser (0 means 1 iteration for `+` is used automatically). Must be a non-negative integer smaller than `Max parser iterations`.
- **Max parser iterations** (default: 1): The maximum number of iterations in the parser. Must be an integer greater than `Min parser iterations`.
- **Min lexer iterations** (default: 0): The minimum number of iterations in the lexer (0 means 1 iteration for `+` is used automatically). Must be a non-negative integer smaller than `Max lexer iterations`.
- **Max lexer iterations** (default: 10): The maximum number of iterations in the lexer. Must be an integer greater than `Min lexer iterations`.
- **Max recursions** (default: 3): The maximum number of recursions (rules calling themselves directly or indirectly). Must be an integer greater than or equal to 1.
- **Max recursion label** (default: `⨱`): The string used when the maximum recursion level is reached.
- **Rule mappings (JSON)** (default: empty object): A mapping of rule names to string literals or arrays of strings used instead of generating that rule. Invalid JSON, non-string values or non-string array entries are rejected with an error message. See below for details.
- **Action file** (default: none): The path to a JavaScript file containing code to evaluate grammar actions and predicates. Use **Browse…** to pick a file or enter a path relative to the grammar file. A missing file is reported before generation starts.

### Loops

Rule definitions in grammars often use loops:

- recursive invocations
- BNF operators: `?`, `*` and `+`

To avoid endless processing, maximum loop counts are used. These numbers can have smaller impact (e.g. the length of generated identifiers) or make generated output enormously more complex (when repeating large rules and their subrules). Therefore you should start experimenting with small values for `Max parser iterations`. There are also minimum counterparts for iterations, to specify how often iterations at least should be run through.

Recursions are relevant mostly for parser rules. They can be direct (a rule calls itself) or indirect (a rule calls another rule, which then calls the original rule again). Each invocation of a rule during a parse run is recorded in the so-called invocation stack. With this structure it is possible to determine how often a specific rules has already been invoked. The same can be applied to the generation process, which is a walk over the ATN. Potentially, recursions also can lead to endless processing, which is why there is `maxRecursions`, which determines how often a rule appears in the invocation stack (at any level).

### Rule Mappings

The rule mappings JSON editor provides a way to explicitly specify the value for lexer or parser rules, instead of having the generator create one for them. This is often used to make sentences more readable. For example you can define a fixed value for your string rules. Let's assume there's a rule `SingleQuotedString` in your lexer, which matches all strings that are delimited by single quotes. You could enter a mapping like:

```json
{
    "SingleQuotedString": "'Lorem Ipsum'"
}
```

There is also the possibility of using an array of strings as a mapping value. On this case, one of the items will be chosen randomly. This is useful to create a greater variety of tokens for more realistic sentences. As it is all random, these is no way to coordinate how the mappings are chosen. Note that an empty array will be treated as if no mapping was found, and an array with only one item is the same as having the mapping to a simple string. This could be a mapping for a calculator lexer:

```json
{
    "OPERATION": ["+", "-", "*", "/"],
    "OPERAND": ["0", "12", "3", "42", "1.456"]
}
```

The generator will check the rule mappings first, when it starts processing a rule (here `SingleQuotedString`) in the ATN. If it finds a match, it will use the value given in the mapping (here 'Lorem Ipsum'), instead of proceeding with the rule generation. Also for expressions this might be very useful, to avoid generating all kind of (possibly weird) expressions, when you are actually interested in the language elements that use expressions.

### Actions and Predicates

Like for the [Grammar Debugger](grammar-debugging.md) also the sentence generator supports actions and predicates in a grammar, provided they are executable in a Javascript context. The action file for the generator is selected in the `Action file` field of the sentence generation webview.

## Unicode

antlr-ng supports the [full Unicode range](https://github.com/antlr/antlr4/blob/master/doc/unicode.md). It is possible to construct lexer tokens from any code point defined in the Unicode standard. Especially typical identifier lexer rules encompass a large range of code points. Picking a random value from the range 0x00000-0x10FFFF can however lead to very unsatisfying results.

- Not all code points are assigned. There are many unused entries.
- There a code points which serve special purposes (control codes, surrogates, combining marks, box drawing, mathematical symbols and more). These are not printable on their own or produce unexpected output.
- The vast majority of assigned code points in the Unicode standard are asian characters. This almost guarantees that a random pick will return a chinese, japanese or korean (CJK) character.
- Many characters require special fonts to show up properly. Using them in the generated string will only show the default char for them, making the string difficult to use.

For this reason a special collection of code points is used to generate a random code point. Whenever a code point is requested, an intersection is computed between the code point's source set and this special collection. The resulting set is used to pick a code point from. If it is empty, the original, unchanged, source set is used instead.

This special collection contains characters from the Basic Multilingual Plane (BMP) from the Latin, Greek, Cyrillic and Common scripts, so it stays compatible with the font used for the generated output. Excluded are non-printable characters (control and formatting code points, surrogates and private use code points), unassigned code points, combining marks, separators other than the regular space, line terminators, right-to-left characters, and the large CJK and Korean scripts (CJK Unified Ideographs including Extensions A-J, CJK Compatibility Ideographs, Hangul Syllables and Yi Syllables). This leaves a readable collection of common characters for random Unicode input. If a grammar rule explicitly requires characters outside this collection, the fallback still generates matching characters from the original character set.

In fact I'm not so happy with this selection process and have therefore started to develop a new approach, based on configurable language block weight values. With these weights you can give a specific [Unicode block](https://en.wikipedia.org/wiki/Unicode_block) more or less weight, to determine how much it contributes to the random selection process. This is however still work in progress and currently not used.

## The Generation Process

Like for code completion and debugging, sentence generation is done by walking over the parser or lexer ATN. Each rule has a start and an end state, which can be looked up by the rule's index. The generation process follows the outgoing transitions of each ATN state, beginning with the start state of the selected rule. States with more than one outgoing transition are called decision states, because a decision must be made which transition to follow. In the normal parsing process such a decision is determined by the prediction engine (in fact this is its main purpose). For sentence generation the transition to follow is randomly selected. This way potentially all paths are taken over time (if a state is visited multiple times). However, because of certain aspects the selected indexes are not evenly distributed and some need special handling (like exit transitions in loop end states). Hence some correction is necessary.

This is done by using a transition weight value in the range of 0 through 1, which is derived from how often a transition was taken before. The more often that happened the smaller is the weight, so it gets less and less likely that a specific transition is selected again. There is however one exception to that rule: loop end states. They always have 2 outgoing transitions: one to enter the loop again and one to exit it. The exit transition always has a weight of 1, so it can never happen that a loop is not ended (though there's also the maximum iteration count, see generation configuration). Transitions counters are reset to zero each time the generator is started again.

The weight is computed by raising a convergence factor to the power of the transition count:

> w = convergenceFactor ^ count

where the convergence factor is configured in the sentence generation webview. Its default is 0.25 and the smaller it is, the quicker the weight approaches zero:

![Generation Convergence](../images/generation-convergence.png)

![Sentence generation view](../images/sentence-generation.png)

However, this is a rarely needed fine tuning value, but might nonetheless give you additional control over the process.
