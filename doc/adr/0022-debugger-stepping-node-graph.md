# 0022 Debugger stepping follows a grammar node graph

## Context

The debugger executes a grammar through the ATN, while a user sees terminals, rule references, alternatives and
rule boundaries in grammar source and railroad diagrams. Showing the raw ATN state positions makes the marker skip
rules, optional elements and alternative markers, and breaks down when prediction reaches a state without a directly
matching symbol.

## Decision

- `GrammarDebugModelBuilder` builds a `GrammarDebugModel` from the grammar syntax trees and an antlr-ng analysis run.
  Every rule gets a directed graph of marker nodes: rule start, rule end, terminals, non-terminals and block
  alternative ends (`)` for blocks, `;` for rules). Alternatives connect directly from their decision point to the
  first node of the chosen alternative. An optional block (`?` or `*`) gets a skip node at its opening parenthesis so a
  skipped block is visited as one node instead of walking through its contained elements, while entering it still
  follows the contained elements.
- The analysis maps ATN states to those source nodes by grammar file and token position, including left-recursive
  transformed rules and token sets. State-to-node lookup is the translation layer between the ATN and the debugger
  marker.
- The marker walks the graph one node per user step. Paths include skipped optional/loop elements, select the branch
  that contains the target alternative, and jump through rule starts and ends around calls and returns. Rule
  transitions mark the called rule, while left-recursive rules loop back to their recursive alternatives.
- `GrammarParserInterpreter` keeps the remaining graph path in a pending path and advances it without executing the
  parser. Step-in/step-over consume the graph path node by node.
- Breakpoints are resolved to all marker nodes on their source line, so they can target rule boundaries and individual
  grammar elements. Continuing stops when the marker enters a breakpoint line; repeated nodes on the same line don't
  retrigger the breakpoint until the marker leaves and re-enters that line.

## Consequences

- Stack frames report their marker node range, so editor decorations and stack-trace synchronization point at grammar
  source positions rather than ATN state guesses.
- The debug model needs an analysis run when a debug session is created. It resolves imported grammars and
  `tokenVocab` grammars in memory so mapping does not depend on generated `.tokens` files.
- Changes to grammar syntax structure or antlr-ng AST transformations must keep the node graph builder and ATN state
  mapping in sync.

## Alternatives

- Deriving positions from the antlr4-c3 symbol table was rejected: structural symbols, transformed left-recursive rules
  and block-set optimization obscure the source-level path.
- Stepping directly over ATN states was rejected because it cannot represent rule names, semicolons and optional paths
  as user-visible steps.
