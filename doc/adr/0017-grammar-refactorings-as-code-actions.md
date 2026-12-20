# 0017 — Grammar refactorings are code actions, improvements are code lenses

- **Status:** Accepted
- **Date:** 2026-12-20
- **Refines:** [0014](0014-pre-language-service.md)

## Context

The umbrella issue for grammar refactoring and transformation (#358) adds a growing set of features: extract rule,
inline rule and left factoring first, later left recursion conversion, formatter improvements, merge/split, notation
conversion and grammar inference. Putting every transformation into `editor/context` would turn the context menu into
a long static list, and most transformations only apply to a specific selection, rule reference or block.

VS Code already provides the interaction model for refactorings: code actions with LSP code action kinds appear in
the lightbulb, the Quick Fix menu (`⌘.`), the Refactor command (`⌃⇧R`) and the built-in Refactor context menu entry.
VS Code's Refactor Preview shows the changes of a refactoring component action before applying when the action carries
a `WorkspaceEdit` and the user presses `⌃Enter` in the code action list.

## Decision

- Grammar refactorings are computed by the language service and exposed as code actions through
  `IAntlrLanguageService.getCodeActions(uri, range, context)` and the LSP request `textDocument/codeAction`. The
  refactoring engine lives in `src/language-service/refactoring/` and works on the grammar syntax tree from
  `GrammarSyntaxParser`, producing text edits that preserve the surrounding text.
- Each refactoring uses its LSP kind: `refactor.extract` for extract rule, `refactor.inline` for inline rule and
  `refactor.rewrite` for left factoring. The VS Code frontend registers a thin `CodeActionProvider` and maps the
  transport-neutral DTOs to `vscode.CodeAction` and `vscode.WorkspaceEdit`.
- Actions that can be computed without further input carry a `WorkspaceEdit`, so VS Code's Refactor Preview and undo
  apply. Actions that need user input (extract rule asks for a name and whether identical occurrences should be
  replaced) carry a command (`antlr.refactor.extractRule`) instead; the extension prompts and then applies the edit
  returned by `IAntlrLanguageService.getRefactoringEdits(uri, request)` with the `isRefactoring` metadata, which also
  routes it through VS Code's Refactor Preview.
- Refusals are part of the result: unsafe transformations (labels, actions/predicates, element options, rule
  arguments/return values/locals, lexer commands, recursive rules, block-local options, alternative labels) are not
  applied; the code action is returned disabled with a reason and `getRefactoringEdits` returns the same reason. The
  lightbulb hides disabled actions, while the Refactor menu and the refactoring menu show them with the explanation.
- Improvements (category name "Improvement") are strictly separated from style refactorings, quick fixes and
  diagnostics. An improvement is a structural change anchored at a block or rule, for example left factoring
  alternatives with a common prefix. The language service exposes them through
  `IAntlrLanguageService.getImprovements(uri)` and the LSP request `antlr/getImprovements`; each improvement carries
  its anchor range, a title and a description that explains why the change is an improvement.
- Improvements are shown as code lenses on the first line of their anchor block, next to the existing references
  code lens in the same provider. The lenses are controlled by `antlr4.improvementsCodeLens.enabled` (default on),
  references by `antlr4.referencesCodeLens.enabled`. Clicking an improvement lens calls
  `antlr.refactor.showImprovements`, which opens a QuickPick for that anchor and applies the chosen improvement with
  Refactor Preview. Style refactorings such as extract or inline are not offered as improvement lenses.
- Every improvement carries a structural id (kind, rule name and position in the rule tree) so the user can dismiss
  it permanently for a grammar. Dismissals are stored per grammar in `workspaceState`; dismissed improvements are
  filtered from the code lenses, the sidebar list and the QuickPick. The QuickPick offers a per-item button to dismiss
  an improvement, and the command `antlr.refactor.resetImprovements` (also a button in the Improvements view title)
  clears the dismissals of the active grammar.
- Refactorings that concern several alternatives of a block are anchored at the block: the position-based code action
  is only offered on the first line of the block instead of on every alternative.
- Quick fixes stay reserved for diagnostics and are a separate layer; improvements are never published as diagnostics.
- There is no separate antlr-ng "Refactor..." command in the editor context menu. The built-in VS Code Refactor
  entry already lists the refactoring code actions at the cursor or selection, and the improvement code lenses cover
  block anchors. The editor and explorer context menus group the existing and future commands in `antlr-ng` submenus
  instead of individual top-level entries; future document-level transformations from #353–#357 get explicit commands
  in these submenus.
- All refactorings operate on the current grammar document. Inline rule only removes a rule definition when no local
  reference remains and no other analyzed grammar depends on the file; otherwise the rule definition is kept.

## Consequences

- The context menu and the code action list only show what applies to the current position; adding a transformation
  does not grow a static menu. Improvement code lenses mark factorable blocks without requiring the cursor to be
  placed on an alternative.
- The refactoring logic is testable without VS Code through the language service, and available to other LSP clients
  through `textDocument/codeAction`, `antlr/getRefactoringEdits` and `antlr/getImprovements`.
- Edits produced by the engine are text-based and keep comments and formatting outside the edited ranges; multi-line
  extractions keep the original indentation inside the moved body.
- Interactive actions need client-side commands; LSP clients that do not handle the `antlr.refactor.extractRule`
  command still see the action title and can call `antlr/getRefactoringEdits` themselves.
- Improvements do not appear in the Problems panel and do not create quick fixes; users see them as code lenses and
  the why is shown in the QuickPick description.
- The Improvements sidebar view replaces the former parser rules list (the standard Outline view covers that) and
  lists the rules that have improvements, including a placeholder when none are found.

## Alternatives

- Individual commands for every refactoring in the context menu: rejected because the menu does not scale and does
  not use the position context.
- A custom preview webview: rejected because VS Code's Refactor Preview covers `WorkspaceEdit`-based actions and
  keeps the native apply/discard workflow.
- Eagerly precomputing default names and offering only a direct edit for extract rule: rejected because the name is
  the central part of the operation; renaming afterwards with F2 was not wanted.
