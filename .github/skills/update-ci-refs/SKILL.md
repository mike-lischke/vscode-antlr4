---
name: update-ci-refs
description: >-
  Use when: a new vscode-antlr4 push or PR needs the pinned unreleased
  dependency SHAs updated, the CI workflow values ANTLR_NG_REF or
  GENERATORS_REF are stale, or the user says "update CI refs", "update the
  antlr-ng SHA", "refresh workflow refs", or "bump CI dependencies".
---

# Update CI Dependency Refs

The `Build & Test` workflow in `.github/workflows/nodejs.yml` checks out unreleased commits of
`antlr-ng/antlr-ng` and `antlr-ng/antlr-ng-default-generators`, builds them locally next to `vscode-antlr4` and tests
against them. Keep `ANTLR_NG_REF` and `GENERATORS_REF` aligned with the commits required by the current `vscode-antlr4`
state.

## When to use

- Before pushing `vscode-antlr4` changes that depend on new `antlr-ng` or default-generator commits.
- When a push automation asks to refresh the CI refs after a new `vscode-antlr4` push.
- When the user asks to update or inspect the pinned dependency SHAs.

## 1. Read the current workflow values

Read `.github/workflows/nodejs.yml` and locate the two values in the root `env` block:

- `ANTLR_NG_REF`
- `GENERATORS_REF`

If either key is missing, stop and report the mismatch instead of guessing.

## 2. Resolve the target commits

Prefer the local sibling checkouts when they exist next to `vscode-antlr4`, because they contain the unreleased work
being developed together:

```bash
git -C ../antlr-ng status --porcelain
git -C ../antlr-ng rev-parse HEAD
git -C ../antlr-ng-default-generators status --porcelain
git -C ../antlr-ng-default-generators rev-parse HEAD
```

- If a sibling worktree has uncommitted changes, stop and report it: the CI checkout only sees committed and pushed
  commits.
- Verify that each resolved commit exists on GitHub, for example with
  `gh api repos/antlr-ng/antlr-ng/commits/<sha> --jq .sha` and the corresponding command for
  `antlr-ng-default-generators`. If a commit is not pushed, stop and report it instead of pinning an unavailable
  commit.

When no sibling checkouts exist (for example in a GitHub-hosted automation), resolve the latest commit of each
repository's default branch unless the calling task provides explicit target commits:

```bash
gh api repos/antlr-ng/antlr-ng/commits/main --jq .sha
gh api repos/antlr-ng/antlr-ng-default-generators/commits/main --jq .sha
```

Require both values to be full 40-character lowercase hexadecimal SHAs.

## 3. Update the workflow

- Change only `ANTLR_NG_REF` and `GENERATORS_REF` in `.github/workflows/nodejs.yml`; preserve all other lines.
- Use the file edit tool, not a shell rewrite or `sed`.
- If both values already match, report that no update is needed and stop.
- Do not change `package.json`, `package-lock.json`, dependency versions or workflow steps as part of this skill.

## 4. Verify and report

- Check `git diff -- .github/workflows/nodejs.yml` and `git diff --check`; only the two SHA values may differ.
- Do not run the full build or test suite for a SHA-only change unless the user asks.
- Report the old and new SHAs, where each target came from (local checkout or remote default branch), whether both
  commits exist remotely, and that no commit or push was performed unless explicitly requested.
