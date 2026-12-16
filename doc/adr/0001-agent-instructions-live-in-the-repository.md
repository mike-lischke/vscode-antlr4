# 0001 — Agent instructions live in the repository

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

AI coding agents work in this repository. Without repository-level instructions, every agent invents its own rules for
commits, file edits, parser generation and quality gates, and those rules contradict each other. Editor- or
vendor-specific configuration alone would also tie the rules to one tool.

## Decision

Keep the rules in the repository, in tools-neutral and tool-specific layers:

- `AGENTS.md` — machine and process rules that bind every agent (scope, file editing, permissions, generated code,
  quality gates, commits).
- `.github/copilot-instructions.md` — architecture, coding conventions, testing and commands; the reference for the
  project's conventions, linked from `AGENTS.md`.
- `.github/agents/*.agent.md` and `.github/skills/*/SKILL.md` — narrower roles and repeatable workflows (review, test
  authoring, "fix all", grammar changes).
- `.vscode/settings.json` — auto-approval for the read-only and gate commands, so routine checks do not interrupt.
- `doc/adr/` — the reasoning behind the rules (this folder).

## Consequences

- Conventions are reviewable and versioned like code, and a new agent picks them up without being told.
- The documents must be updated with the code: when a command, a folder layout or a gate changes, the affected
  document changes in the same change.
- Rules are addressed to humans as well; contributors get the same conventions as the agents.

## Alternatives

- **Only vendor-specific configuration (for example a single `copilot-instructions.md`).** Other agents and tools would
  miss the rules, and nothing would be reusable across editors.
- **Implicit conventions ("look at the code").** Ambiguous for process rules like commit approval, parser generation or
  file deletion, which are exactly where agents go wrong.
