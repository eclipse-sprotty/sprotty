# Sprotty

Sprotty is a web-based diagramming framework: TypeScript, SVG rendering through a snabbdom virtual DOM, InversifyJS dependency injection. This repo is an npm-workspaces monorepo (npm — the repo migrated off yarn) targeting Node 24 (CI) with TypeScript ~5.9, ESM with explicit `.js` extensions on relative imports. Published packages: `sprotty` (client framework), `sprotty-protocol` (shared actions/model, zero runtime deps), `sprotty-elk` (ELK layout integration), `sprotty-library` (prebuilt diagram elements), `generator-sprotty` (Yeoman scaffolding).

## Commands

```sh
npm install                       # ~10 s warm, longer on first clone
npm run build                     # tsc project build + webpack examples, ~7 s
npm run lint                      # eslint, ~3 s — every finding fails (all rules are errors, --max-warnings 0)
npm test                          # full vitest suite, ~2-5 s
npm run test -w sprotty           # tests of one package (any of the four lib packages)
npx vitest run --config vite.config.mts packages/sprotty/src/base/model/smodel.spec.ts   # single spec, <1 s
npm run coverage                  # v8 coverage report, ~2 s
npm run watch                     # tsc --watch (packages) + webpack --watch (examples)
npm run start -w examples         # examples at http://localhost:8080 (Express + WebSocket)
```

The suite is fast — run `npm test` after every change, not just at the end.

## Why and where

- `packages/sprotty-protocol/` — the wire format: serializable actions + model schema + server-side `DiagramServer`. Runs in browser and Node; **must stay free of runtime dependencies** (enforced by `test/package-layering.spec.ts`).
- `packages/sprotty/` — the client framework. `src/base/` is the kernel (action dispatcher, command stack, viewers, DI `types.ts` + `di.config.ts`); `src/features/<feature>/` are optional feature modules; `src/graph/` the SGraph element classes and views; `src/lib/` opt-in helpers (JSX factories, `loadDefaultModules`); `src/model-source/` the client-server glue (`LocalModelSource`, `DiagramServerProxy`).
- `packages/sprotty-elk/` — ELK layout; `src/elk-layout.ts` is Inversify-free, `src/inversify.ts` wraps it (inversify is an *optional* dependency here; `test/package-layering.spec.ts` enforces the split).
- `examples/` — demo apps bundled by a single webpack build; see `examples/AGENTS.md` before touching them.
- Architecture, runtime model, and extension idioms: `docs/ARCHITECTURE.md`. Public docs (tutorials, concepts, API): https://sprotty.org/docs/ — topic→URL map at the end of `docs/ARCHITECTURE.md`.

## Conventions

- **Two parallel type systems.** Model types come in pairs: the external model in `sprotty-protocol` (serializable interfaces: `SNode`, `BoundsAware`) and the internal model in `sprotty` (runtime classes with an `Impl` suffix, `SNodeImpl`, and interfaces with an `Internal` prefix, `InternalBoundsAware`). Data that crosses the wire or lives in a model source uses the protocol types; command/view code uses the internal ones. Auto-import can pick the wrong side of a pair — check it, above all for `ElementMove`, `Match` and `ModelLayoutOptions`, which both packages export under the same name.
- Feature folders follow a fixed template: `di.config.ts` (ContainerModule), `model.ts` (feature symbol, interfaces, type guards, element classes), `<feature>.ts` (commands/listeners), `views.tsx`, co-located `*.spec.ts`. New public API is re-exported from `packages/sprotty/src/index.ts`; new DI symbols go into `TYPES` in `src/base/types.ts`.
- Actions are plain data: `interface XAction extends Action` + namespace with `KIND` and `create()` — never classes.
- Views: `.tsx` files start with `/** @jsx svg */` and import `svg` from the JSX lib; subclass `ShapeView` (or a more specific base) and early-return on `!this.isVisible(...)`.
- Every source file carries the full 15-line EPL-2.0/GPL-2.0 header including the `SPDX-License-Identifier` line — copy it from a neighboring file and set the current year; `test/license-header.spec.ts` checks the full block. In the copyright line, name the contributing organization.
- Subclassing a class that has injected members needs `@injectFromBase()` next to `@injectable()` — inversify 8 does not pass injection metadata down, and a missing decorator fails silently at runtime; `test/inject-from-base.spec.ts` catches it statically (details in `docs/ARCHITECTURE.md`, gotchas).
- Public API is never removed directly: mark `@deprecated` with a pointer to the replacement and keep an alias; removals happen only at the next major release (ADR-0003; its addendum covers the one exception, a removal a dependency forces). API marked `@experimental` is exempt (ADR-0008).
- Tests build real Inversify containers (no mocks of the framework), assert views via `snabbdom-to-html`, use `happy-dom` for DOM. Helpers stay local to the spec file.

## Boundaries and definition of done

- Never edit generated output: `packages/*/lib/`, `packages/generator-sprotty/app/`, `examples/lib/`, `examples/resources/`, `*.tsbuildinfo`.
- Never bump version numbers or touch `.github/workflows/publish.yml` — releases are maintainer-driven.
- Do not edit `CHANGELOG.md` files per change; they are batched by maintainers at release time.
- Done means: `npm run build`, `npm run lint` (0 errors), and `npm test` all pass locally, output shown.
- A bugfix includes a co-located regression spec (`*.spec.ts` next to the fixed file).
- Behaviour documented on sprotty.org or promised in `docs/product-specs/` is a compatibility contract: changing it is a breaking change even when signatures stay the same. A change to intended behaviour updates the capability's spec in the same change; a change that alters a design recorded in `docs/design-docs/` adds a dated amendment to that doc in the same change.
- If reality contradicts this file or `docs/`, fix the doc as part of the change — never silently work around it.

## PR conventions

- Commit subjects: imperative sentence case, no `feat:`/`fix:` prefixes (squash-merge appends the `(#NNN)` PR number).
- External contributors need an Eclipse ECA and `Signed-off-by` (see `CONTRIBUTING.md`); committers omit the sign-off.

## Pointers

- `docs/ARCHITECTURE.md` — package topology, runtime cycle, extension points, gotchas.
- `examples/AGENTS.md` — how examples are built, run, and added.
- `test/` — repo-wide structural sensors (license header, `@injectFromBase()`, package layering), each failing with a message that says how to fix it; they run as part of `npm test`.
- `docs/adr/` — decision records; do not contradict accepted ADRs.
- `docs/design-docs/index.md` — design rationale as built (trade-offs, rejected alternatives, invariants), indexed with trust labels; check before refactoring a deliberate design away.
- `docs/product-specs/index.md` — behaviour contracts per capability; bug-vs-intended is adjudicated there.
- `docs/exec-plans/` — multi-session work gets a plan in `active/`; move it to `completed/` when done. Debt deferred on purpose is listed in `docs/exec-plans/tech-debt-tracker.md` with its reason.
- https://sprotty.org/docs/ — the public documentation (concepts live there, not in this repo).
