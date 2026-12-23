# Architecture Decision Records

Short records of the decisions that shape this repository. Each file states the context, the decision, its
consequences and the alternatives that were considered, so a later change can be judged against the reasoning instead
of the outcome.

| ADR | Title |
|---|---|
| [0001](0001-agent-instructions-live-in-the-repository.md) | Agent instructions live in the repository |
| [0002](0002-typescript-7-side-by-side.md) | Run TypeScript 7 side by side with the 6.x API |
| [0003](0003-vitest-vite-and-tsx-tooling.md) | Vitest, Vite and tsx replace the Jest/esbuild toolchain |
| [0004](0004-strict-typescript-and-green-gates.md) | Strict TypeScript with green quality gates |
| [0005](0005-antlr-parser-is-generated-and-checked-in.md) | The ANTLRv4 parser is generated and checked in |
| [0006](0006-tests-target-the-vscode-independent-backend.md) | Tests target the VS Code-independent backend |
| [0007](0007-webview-scripts-are-a-separate-browser-project.md) | Webview scripts are a separate browser project |
| [0008](0008-esm-extension-entry-point.md) | The extension entry point is an ES module |
| [0009](0009-webview-scripts-are-bundled-by-vite.md) | Webview scripts are bundled by Vite |
| [0010](0010-target-code-generation-uses-antlr-ng.md) | Target code generation uses antlr-ng in-process |
| [0011](0011-generated-parser-files-are-build-output.md) | Generated parser files are build output |
| [0012](0012-debug-adapter-uses-a-descriptor-factory.md) | The debug adapter uses a descriptor factory |
| [0013](0013-railroad-diagrams-use-own-layout-engine.md) | Railroad diagrams use the extension's own layout engine |
| [0014](0014-pre-language-service.md) | Pre-language-service architecture |
| [0015](0015-webviews-are-restored-per-grammar.md) | Webviews are remembered per grammar |
| [0016](0016-parser-generation-options-view.md) | Parser generation options live in a panel view |
| [0017](0017-grammar-refactorings-as-code-actions.md) | Grammar refactorings are code actions, improvements are code lenses |
| [0018](0018-two-phase-debounced-analysis.md) | Two-phase debounced grammar analysis |
| [0019](0019-parse-tree-clustered-layout.md) | Parse trees use vertical clustered and unclustered layouts |
| [0020](0020-railroad-diagrams-expand-rule-references-in-place.md) | Railroad diagrams expand rule references in place |
| [0021](0021-parse-tree-auto-updates.md) | Parse tree auto updates from grammar saves and input changes |
| [0022](0022-debugger-stepping-node-graph.md) | Debugger stepping follows a grammar node graph |

The operational rules for agents and contributors are in [../../AGENTS.md](../../AGENTS.md) and
[../../.github/copilot-instructions.md](../../.github/copilot-instructions.md); the ADRs explain *why* those rules
look the way they do.
