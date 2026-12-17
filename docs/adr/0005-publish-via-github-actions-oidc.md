---
status: accepted
date: 2026-08-24
superseded-by:
---

# ADR-0005: Publish via GitHub Actions with npm trusted publishing; retire Lerna and Jenkins

## Context

The repo historically published its packages with Lerna (`lerna.json` with `forcePublish`, lerna as root devDependency) and was built on the Eclipse Foundation's Jenkins (`Jenkinsfile`, ci.eclipse.org/sprotty). Both predate the migrations to npm workspaces and GitHub Actions. In August 2026 a `publish.yml` workflow was added using `TypeFox/gh-publish-npm` with OIDC trusted publishing (`id-token: write`, `environment: publish`). At that point no script or workflow invoked Lerna anymore, and the Jenkinsfile still assumed Node 16 and yarn.

## Options considered

1. **Keep Lerna-driven publishing** — familiar, but requires npm tokens and duplicates what the workflow now does.
2. **GitHub Actions + gh-publish-npm (OIDC trusted publishing)** — tokenless, SHA-pinned actions, gated by the `publish` environment.

## Decision

Publishing runs exclusively through `.github/workflows/publish.yml` (npm trusted publishing). Lerna, `lerna.json`, and the `Jenkinsfile` were removed (2026-08-24, confirmed by the maintainer).

## Consequences

- No npm tokens to manage; the `publish` environment gates releases.
- Version bumps are manual commits to `packages/*/package.json` (versions kept in lock-step by convention); the workflow triggers on `package.json` changes pushed to `main` or `maintenance/*` branches.
- The workflow's Test step is advisory (`if: success() || failure()`) — a failing test does not block the publish; the Build CI on PRs is the actual quality gate.
- Anything that still references ci.eclipse.org or Lerna is stale by definition and should be fixed on sight.

## Amendment 2026-12-16: tests gate publishing

The consequence above that calls the Test step advisory was wrong. `if: success() || failure()` only made the step run after a failed build; a failing test always failed the job and skipped Publish. The condition was removed on 2026-09-09.

## Amendment 2026-12-17: manual runs with verbose npm output

Besides the `package.json` push trigger above, the workflow has a `workflow_dispatch` trigger with a `verbose` input (off by default), so a maintainer can retry a failed publish without a version commit. The `publish` environment still gates manual runs: its branch policy allows only `main` and `maintenance/*`, and its required reviewers approve every run. `verbose` passes `--verbose` to `npm publish`. npm logs a failed OIDC token exchange only at that level and then falls back to the placeholder token from `actions/setup-node`, so without it the failure shows up as a bare `E404` on the PUT — which is how the first 2.0.0 publish attempt failed on 2026-12-17.
