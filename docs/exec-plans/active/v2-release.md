# Exec plan: Sprotty 2.0 release

- **Status**: active (in `docs/exec-plans/active/`; move the file to `completed/` when done)
- **Goal**: ship Sprotty 2.0.0 with the breaking changes collected in discussion [#489](https://github.com/eclipse-sprotty/sprotty/discussions/489) and milestone 12; done when the milestone items below are shipped or explicitly rejected and the packages are published.

## Decomposition

- [x] ESM migration (#515, merged 2026-08-24 — recorded as ADR-0006).
- [x] ~~Mouse→pointer listener switch~~ — moved to 3.0 (maintainer decision 2026-12-16). Groundwork `PointerTool` landed in #488 and the non-breaking `PointerCaptureListener` (dragging survives leaving the canvas, #485) landed in #584; the switch itself is a breaking interaction change.
- [x] Inversify major upgrade (commit `313ad56`) — landed on **8**, not the 7 named in #489, which was superseded before this window; recorded as ADR-0007.
- [ ] After 2.0: widen the inversify range from `~8.2` to `^8` once the 8.x line settles — the tighter pin is deliberate and temporary (ADR-0007).
- [ ] After 2.0: re-evaluate the snabbdom `~3.5.1` pin — its rationale (pure-ESM snabbdom vs. CommonJS sprotty, #418) lapsed with the ESM migration (ADR-0006).
- [x] Post-ESM dependency upgrades explicitly deferred in #515 ("Upgrading dependencies will come in a future PR"): autocompleter 10 (#572), yeoman-generator 10 (#598), elkjs 0.12 (#603). The inversify and snabbdom ranges have their own items above.
- [x] Remove the API deprecated since 1.0 in one sweep, per ADR-0003 (#566, merged 2026-09-04; the per-symbol replacement list is in the `sprotty` changelog).
- [x] At release: change the `sprotty` range in the generator template (`packages/generator-sprotty/sprotty-local-template/package.json`) from `^1.0.0` to `^2.0.0`. Missed in generator-sprotty 2.0.0, fixed in 2.0.1; `test/generator-template.spec.ts` now guards it.
- [ ] Release a matching `sprotty-server`: it still reads `needsClientLayout`/`needsServerLayout` and sends `RequestBoundsAction` without a `requestId`, which 2.0 clients reject (#593).
- [ ] Update sprotty.org to the 2.0 API.
- [x] After 2.0: publish 1.5.0, which announces the deprecation of `needsClientLayout` and `needsServerLayout` (on npm since 2026-12-23).

## Progress log

- 2026-08-25: Plan created by rescuing the decisions parked in discussion #489, milestone 12, and the #488/#515 threads (AX design-history work).
- 2026-08-27: Inversify item closed as done-on-8 and the range-widening follow-up split out, after the ADR-0007 record.
- 2026-09-09: Deprecated-API sweep closed against #566 while working off the changelog backlog; the generator template's `sprotty: ^1.0.0` range still needs to move to `^2.0.0` at release.
- 2026-12-03: `generator-sprotty` moved to `yeoman-generator` 10 and ESM to drop vulnerable `@octokit` packages (#594, #595), amending ADR-0006. Breaking for generator users: it now needs Node `^22.18.0 || >=24.11.0` and `yo` ≥ 5.0.0 — the generator's v2.0.0 changelog must call this out at release.
- 2026-12-16: Merged since the last entry: pointer capture (#584), the layout option changes (#593), the simplified diagram API (#585, ADR-0008), `Symbol.for` (#582), elkjs 0.12 (#603) and autocompleter 10 (#572). The v2.0.0 changelogs were checked against the merged PRs and completed.
- 2026-12-17: The 2.0.0 packages are on npm, but generator-sprotty 2.0.0 shipped its template with `sprotty: ^1.0.0`, so generated projects got Sprotty 1.x. The template now depends on `sprotty` and `sprotty-protocol` `^2.0.0` (it imports both), and the generator moves to 2.0.1 for a patch release.

## Decision log

- 2026-12-16 (maintainer): widening the inversify range and re-evaluating the snabbdom pin wait until after 2.0 — neither is breaking, so both can ship in a minor.
- 2026-12-16 (maintainer): the mouse→pointer listener switch moves from 2.0 to 3.0 — it is a breaking change, and since #584 drags survive leaving the canvas without it.
- 2026-08 (`313ad56`): inversify 8 (skipping the superseded 7), range `~8.2`, and downstream alignment no longer gates the range at a major — ADR-0007, superseding ADR-0004.
- 2026-08 (#515): ESM-only, no dual CJS/ESM build — ADR-0006.
- 2025-06 (#489): `SetModelCommand` stays in the base module; the extension mechanism is `rebind(SetModelCommand).to(...)` — a `features/set-model` module split was declined.
- 2025-05 (#488): the mouse→pointer listener switch is a breaking change and waits for 2.0.

## Open questions

- Which further milestone-12 items make the cut is maintainer-driven; this plan tracks only the decisions already recorded in threads.
