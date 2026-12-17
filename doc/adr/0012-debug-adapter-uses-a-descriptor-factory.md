# 0012 — The debug adapter uses a descriptor factory

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The extension contributed the `antlr-debug` debugger without `languages` and without `initialConfigurations`, while
its configuration provider injected a `debugServer` port into the launch configuration and VS Code connected to
that server. `debugServer` is documented as a debug-extension development feature, and the debugger was not associated
with the `antlr` language, so VS Code did not offer it for grammar files or create a matching launch configuration.

Debugger extension points do not generate implicit activation events. The extension only activated for
`onLanguage:antlr-injection`, so starting a configured debug session without an open grammar did not even register
the configuration provider.

## Decision

- The debugger contribution declares `languages: ["antlr"]`, `initialConfigurations` and the
  `onDebugResolve:antlr-debug` activation event.
- `AntlrDebugAdapterFactory` implements `DebugAdapterDescriptorFactory` and returns a `DebugAdapterServer` for a
  server created per debug session. `AntlrDebugConfigurationProvider` only resolves the configuration and no longer
  writes `debugServer` into it.
- The configuration provider resumes and completes the launch configuration: it uses the active grammar editor when
  `grammar` is omitted, fills missing `type`, `request`, `name`, `input` and `printParseTree`, and rejects sessions
  when no grammar can be determined.

## Consequences

- VS Code offers `antlr-ng Debug` as the default debugger for `.g4`/`.g` grammar files and can create a launch
  configuration from the contributed initial configuration.
- Debug configurations work without an open grammar editor, and each session owns its own adapter server.
- The extension activates for ANTLR debug sessions through `onDebugResolve:antlr-debug` instead of loading the full
  backend for every debug session.

## Alternatives

- **Keep `config.debugServer`.** Relies on a development-only field and leaves the provider dependent on resolving
  before the adapter descriptor exists.
- **Use `DebugAdapterInlineImplementation`.** Would avoid the local socket, but the current `DebugSession` base class
  is not a `vscode.Disposable` subclass, which conflicts with the strict class-instance lint rules.
