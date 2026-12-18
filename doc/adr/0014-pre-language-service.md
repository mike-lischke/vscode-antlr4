# 0014 — Pre-language-service architecture

- **Status:** Accepted
- **Date:** 2026-12-18
- **Supersedes:** [0005](0005-antlr-parser-is-generated-and-checked-in.md)
- **Supersedes in part:** [0003](0003-vitest-vite-and-tsx-tooling.md), [0009](0009-webview-scripts-are-bundled-by-vite.md), [0010](0010-target-code-generation-uses-antlr-ng.md), [0011](0011-generated-parser-files-are-build-output.md)

## Context

The backend (`AntlrFacade` and `SourceContext`) mixes VS Code-driven orchestration with grammar parsing, antlr-ng
generation and interpreter loading. Diagnostics only exist after a generation run that writes parser and `.interp`
files, and generation mode `none` disables diagnostics and debugging along with target code. Providers, webviews and
the debug adapter access the backend classes directly, so a later language server process or remote client would
require rewriting them.

antlr-ng 2.0 can analyze grammars (semantic checks, ATN construction, analysis pipeline) without a target generator,
but `Tool.generate()` still writes files, `tokenVocab` vocabularies are resolved from `.tokens` files on disk, and its
ANTLRv4 parser is not exposed publicly. The extension therefore still generates its own syntax parser from the same
grammar definitions.

## Decision

- The extension talks to grammars only through a transport-neutral `IAntlrLanguageService` in
  `src/language-service/`. The layer is split into `api/` (interface, DTOs, events), `workspace/` (document store,
  text utilities, event emitter) and the local implementation. All DTOs are JSON-serializable, documents are
  identified by URI strings, and positions use LSP conventions: 0-based lines and columns with an exclusive end
  position. The local in-process implementation is `LocalAntlrLanguageService`; it manages the document lifecycle,
  fires the diagnostics and analysis events and delegates all grammar work to `AntlrFacade`/`SourceContext`, which keep
  the syntax index, symbol table, antlr-ng processing, formatting and debugger/sentence/webview data. Backend objects
  are never part of the interface.
- Analysis and target code generation are separate concerns. Analysis runs in memory with antlr-ng, without target
  generators and without writing files. Diagnostics, grammar model, ATN and interpreter snapshot data are produced
  in memory. antlr-ng is the single source for semantic diagnostics and grammar metadata.
- The local analysis path is implemented by `AntlrNgAnalyzer` and `AnalysisScheduler`. `AntlrNgAnalyzer` calls
  antlr-ng's `Tool.analyze()` and maps its `Issue`s to 0-based language service diagnostics; `AnalysisScheduler`
  owns the per-document debounce, version checks, cooperative cancellation and the latest-result cache. antlr-ng
  resolves `tokenVocab` grammars from the vocabularies of the same analysis run and exposes the interpreter snapshot
  through `Grammar.createInterpreterData()`, so neither analysis step needs target generators, `.tokens` files or
  `.interp` files. `GrammarModelBuilder` turns the analyzed grammars into the grammar model (rules, tokens,
  vocabulary, channels, modes, actions, unreferenced rules and interpreter data including predicate texts);
  grammar info, sentence generation, lex/parse tests and the analysis snapshot are served from that model. ATN
  graph construction is a UI concern: the frontend builds the visual graph from the snapshot interpreter data.
  The host-side `LocalDebugService` builds the debugger from the snapshot interpreter data; the syntax index
  is still used for symbol-based breakpoint validation and rule symbols until phase 4.
- Language-service modules import only third-party packages (in particular antlr-ng packages, `antlr4ng`, `antlr-format`
  and the Unicode data), Node.js built-ins and their own modules. Features that still need the legacy syntax index,
  railroad diagrams or code generation delegate to a host-provided `IGrammarBackend`, implemented in the backend and
  injected into `LocalAntlrLanguageService`. Formatting, grammar actions and rule lookup at a position are served by
  the language service directly (`GrammarFormatter` and the analysis model). Lex/parse tests and sentence generation
  run inside the language service with `antlr4ng` interpreters built from the analysis snapshot
  (`AnalysisInterpreter`, `SentenceGenerator`). This keeps the language-service layer independent of backend,
  frontend, webview and root extension modules.
- The language service initially uses the default target generators for target availability. A grammar whose
  `language` option has no available target generator reports a diagnostic that target generators can be installed
  separately when one exists for that language. How such an installation is handled is still open and not part of
  the migration phases.
- The generated ANTLRv4 parser in `src/parser/` is removed. antlr-ng exports the serialized syntax data and token/rule
  constants of the grammar language (`grammarSyntax`); `GrammarSyntaxParser` and `GrammarSyntaxLexer` in
  `src/language-service/syntax/` interpret that data with `antlr4ng` and provide the syntax tree for symbols, references,
  completion and railroad diagrams. `scripts/generate.ts` and the `generate` npm script are removed.
- Target code generation stays local and in-process as a lazy-loaded service outside the analysis interface; the
  service declares an optional `generate` capability. `antlr4.generation.mode` is removed: the user triggers
  generation explicitly via the `antlr.generate` command (explorer/editor context menu or command palette) and files
  are only written on that request. The default target generators are loaded lazily on generation. The `.antlr`
  folder remains only for the ATN layout cache.
- Grammar debugging stays in the extension host on top of the analysis snapshot. The snapshot must carry the ATN,
  vocabulary, rule names, channels, modes and predicate/action texts so a host-side debugger can be built from it.
  Debug support is separate from the language service in every phase: during phase 1 the debug adapter uses a
  host-side `IDebugService` (`src/backend/DebugService.ts`) with its own `AntlrFacade` to load/release grammars and
  create the existing `GrammarDebugger`, while diagnostics are queried through `IAntlrLanguageService`. The service is
  replaced once debugging runs on the analysis snapshot.
- The service publishes `onDidChangeAnalysis` and `onDidChangeDiagnostics` events. The extension updates its
  diagnostics collection, tree providers and webviews from these events instead of polling or owning change timers.
- The transport-neutral LSP adapter lives in `src/language-service/lsp/`. `AntlrLanguageServer` maps standard LSP
  requests and notifications (document synchronization, diagnostics, document symbols, definition, references,
  completion, hover, rename, formatting) to the service API and exposes ANTLR-specific features as `antlr/*` requests
  (`getGrammarInfo`, `getDependencies`, `getAnalysisSnapshot`, symbol/rule queries, actions, railroad diagrams, lex
  and parse tests, sentence generation and explicit generation). Diagnostics are published with
  `textDocument/publishDiagnostics`; analysis changes use the `antlr/analysisChanged` notification. `LspConnection`
  implements the LSP base-protocol framing and JSON-RPC dispatch over Node.js streams, including `$/cancelRequest`
  handling. The adapter does not depend on VS Code or on any LSP client package.

### Migration phases

1. Language service API, DTOs, document store and events; wrap the existing backend in `LocalAntlrLanguageService`;
   switch providers, webviews and `ExtensionHost` to the service without changing behavior.
2. antlr-ng analysis without generation: `Tool.analyze()`, in-memory vocabulary resolution and interpreter snapshot;
   scheduler with debounce, versioning and cancellation; diagnostics independent of generation.
3. Grammar model and in-memory interpreter data: grammar info, vocabulary, ATN graph, sentence generation and
   debugging data come from the analysis snapshot; `.interp` files and `InterpreterDataReader` leave the normal
   language features.
4. Consolidate syntax and symbol features (done): formatting, actions and rule lookup use the analysis model; syntax
   parsing uses antlr-ng's exported grammar syntax data; `src/parser/` and `scripts/generate.ts` are removed.
5. Extract the generation service (done): remove `antlr4.generation.mode`, `loadOnly` and `generateIfNeeded`, add the
   explicit generation command, load target generators lazily and simplify the generation settings and documentation.
6. Prepare the LSP adapter (done): thin mapping from standard LSP requests to the service methods and custom
   `antlr/*` requests for the ANTLR-specific features.

## Consequences

- Providers, webviews and `ExtensionHost` import only the language service API; `SourceContext`, `AntlrFacade` and
  antlr-ng internals stay behind it.
- Diagnostics, ATN graphs, sentence generation and debugging no longer depend on generated files. The internal
  generation mode plus the `loadOnly`/`generateIfNeeded` options disappear.
- Generation only happens on explicit user request; `doc/extension-settings.md`, `doc/parser-generation.md`,
  `doc/grammar-debugging.md`, `package.json` and the generation-related parts of [0010](0010-target-code-generation-uses-antlr-ng.md)
  are updated when the generation service is extracted.
- With the syntax migration, `src/parser/`, `scripts/generate.ts` and the decisions in
  [0005](0005-antlr-parser-is-generated-and-checked-in.md) and
  [0011](0011-generated-parser-files-are-build-output.md) are obsolete.
- Positions at the service boundary are 0-based; conversion from the 1-based token rows of antlr4ng and antlr-ng
  happens inside the service implementation.
- The local implementation drives the ref-counted `loadGrammar`/`releaseGrammar` bookkeeping of `SourceContext` from
  document open/close; that bookkeeping stays intact while the later phases move analysis and snapshots.
- The LSP adapter is testable without a transport through `ILspMessageConnection`; `AntlrLanguageServer.connect()`
  wires `LspConnection` to Node streams for a future language-server process.

## Alternatives

- **Keep diagnostics coupled to generation.** Analysis would keep writing files and loading target generators only to
  report errors, and mode `none` would keep disabling diagnostics and debugging.
- **Keep 1-based rows in the service API.** Every provider, webview and debug adapter would keep converting positions
  at the boundary, and a later LSP adapter would have to map all ranges.
- **Run generation inside the language server.** A later server process should stay free of file-system writes and
  large target generators; generation needs host permissions and paths.
- **Keep the generated ANTLRv4 parser permanently.** It duplicates antlr-ng's grammar implementation; it is kept only
  until antlr-ng exposes the required syntax and symbol APIs.
