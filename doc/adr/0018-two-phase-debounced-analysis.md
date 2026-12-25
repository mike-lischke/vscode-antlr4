# 0018 — Two-phase debounced grammar analysis

- **Status:** Accepted
- **Date:** 2026-12-20

## Context

Grammar edits and caret navigation must feel instant. Running the complete antlr-ng analysis on every keystroke or
selection change blocks the extension host, especially for large grammars. The expensive work has two different
urgency levels: diagnostics need to be refreshed quickly, while grammar models (symbol metadata, interpreter data and
actions) are only needed by model-dependent features and can lag slightly behind.

## Decision

`LocalAntlrLanguageService` runs two debounced analysis stages for every document:

- The fast diagnostics stage runs after a short debounce, calls `AntlrNgAnalyzer.analyzeDiagnostics` and publishes
  diagnostics plus an `onDidChangeAnalysis` event with `phase: "diagnostics"`.
- The deferred model stage runs after the normal debounce, builds the grammar model from the grammar objects already
  produced by the diagnostics stage (`AntlrNgAnalyzer.buildModels`) and emits `phase: "model"`.

The delays are exposed as `antlr4.analysis.diagnosticsDebounce` and `antlr4.analysis.modelDebounce`. The service
keeps the last complete model available while an open document is being edited. Getters such as
`getRuleAtPosition`, `getGrammarInfo`, `getActions`, `getDiagnostics` and `getAnalysisSnapshot` return the cached result
immediately instead of forcing a synchronous analysis. Only a document without any cached result is analyzed on
demand. Editing resets both pending timers, so keystrokes within the debounce windows never run the model stage. The
frontend refreshes model-dependent UI (code lenses, tree views, diagrams) only after the model phase; code lenses cache
their last result for document versions that have not been analyzed yet. Grammar syntax parsing for refactorings is
cached per URI and text, so caret navigation in the precedence assistant and other refactoring entry points reuses the
already parsed syntax tree.

## Consequences

Errors appear without waiting for model construction, and navigation during edits remains responsive because it uses
the previous model until the deferred model is ready. Extensions must tolerate a model that briefly lags behind a
document version and refresh it on the model phase event. Because both phases run in the extension host, a single
large grammar analysis still blocks while it executes; moving antlr-ng into a worker is a possible follow-up.

## Alternatives

- A single debounce for the complete analysis was rejected because diagnostics would wait for unrelated model work.
- Running a full analysis whenever a provider asks for a symbol or rule was rejected because VS Code requests providers
  during every edit and caret move.
