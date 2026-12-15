# Client–server protocol & layout negotiation

**Intent** — Sprotty diagrams can be driven by a remote server (Java or Node.js) that generates the model and optionally computes macro layout, with the browser client rendering and interacting. `sprotty-protocol` defines the wire contract both halves share so that servers never depend on browser code; one `DiagramServer` instance serves one client connection. Downstream projects (sprotty-vscode, sprotty-theia, GLSP, the Java server) build on this contract, so its behaviour is semver-relevant.

## Behaviour contract

Layout responsibility is decided by two things: the client flag `microLayoutOnModelUpdate` (default `true`), set in the client's `ViewerOptions` and transmitted to the server inside `RequestModelAction.options`, and whether the server has a `ModelLayoutEngine`. A server with a layout engine runs it on every model it submits; the client cannot turn that off. Client and server must both follow this contract (see "Deliberately not promised" for mixed versions):

- No client layout, no layout engine: the server answers `RequestModelAction` with `SetModelAction` carrying final coordinates — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("sets the model without client layout or layout engine").
- Layout engine only: the server runs its `ModelLayoutEngine` before sending `SetModelAction`/`UpdateModelAction` — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("sets the model with layout engine, but without client layout").
- Client layout only: the server answers with `SetModelAction`/`UpdateModelAction` as without client layout, and the client measures the model in a hidden rendering before showing it; the bounds are **not** sent to the server (round-trip avoidance), and a `SetModelAction` answering a `RequestModelAction` keeps its `responseId` — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("sets the model with client layout, but without layout engine") and `packages/sprotty/src/model-source/diagram-server.spec.ts` ("measures a model received from the server before dispatching it").
- Client layout and layout engine: the server requests the bounds with a `RequestBoundsAction`; the client measures the model and answers with a `ComputedBoundsAction`; the server applies the bounds, runs macro layout, and submits the laid-out model, which the client shows without measuring it again because its `revision` is the one of the bounds it sent — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("requests bounds with client layout and layout engine, then processes the bounds") and `packages/sprotty/src/model-source/diagram-server.spec.ts` ("forwards computed bounds that answer a server request", "does not measure a model whose bounds were already forwarded to the server").

The `revision` of a model is what tells the client that it has measured this model already. A server that requests bounds must therefore set `revision` on the model in the `RequestBoundsAction` and submit the laid-out model with the same `revision`. The client compares with the bounds it sent last: a model without `revision`, or with another one, is measured again when it arrives. `DiagramServer` does this, also when its layout engine returns a new object — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("keeps the revision of a model that the layout engine returns as a new object").

Further promises:

- On the client, bounds requests are answered by measuring a hidden rendering — enforced by `packages/sprotty/src/features/bounds/hidden-bounds-updater.spec.ts`.
- Actions received from the server are dispatched in the order they were received, also while a received model is being measured — enforced by `packages/sprotty/src/model-source/diagram-server.spec.ts` ("keeps the order of received actions while a model is measured").
- `LocalModelSource` honours `microLayoutOnModelUpdate` without a server (fixed vs. dynamic bounds mode) — enforced by `packages/sprotty/src/model-source/local-model-source.spec.ts`.
- `LocalModelSource`, like `DiagramServer`, runs its layout engine whenever one is bound — (unverified)
- Custom server behaviour registers through `ServerActionHandlerRegistry`; action kinds without a registered handler fall back to the built-in handling — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("calls a registered action handler" / "does not call an unregistered action handler").
- Actions crossing the wire are plain JSON objects discriminated by `kind`; consumers never need `instanceof` (see ADR-0002) — (unverified)
- Request/response actions correlate via `requestId`, namespaced per context (`setRequestContext`) so client- and server-generated ids cannot collide (see ADR-0001) — (unverified)
- `DiagramServer` discards outdated results by comparing the model `revision`. Computed bounds for a model that was replaced in the meantime are not applied, and a `RequestModelAction` waiting for that model is rejected — (unverified). A model that was replaced while the layout engine was running is sent only to answer a `RequestModelAction` with a `requestId`, and only as long as the newer model has not been sent; after that the request is rejected. So a pending request does not stay unanswered, and an outdated model never follows a newer one — enforced by `packages/sprotty-protocol/src/diagram-server.spec.ts` ("does not send a model that was replaced while the layout engine was running", "answers a model request even if its model was replaced while the layout engine was running", "rejects a model request instead of sending its model after a newer one").
- Only action kinds registered for forwarding are sent to the server; applications with custom server-bound actions must register them (adjudicated in [#289](https://github.com/eclipse-sprotty/sprotty/issues/289); the how-to is in `docs/ARCHITECTURE.md`) — (unverified). Responses to requests of the server need no registration (see the item on server requests below).
- `CommitModelAction` (fired e.g. when a move ends) replaces the external model held by the model source with a reduced copy of the internal model — the external model is not preserved by identity (adjudicated intended in [#177](https://github.com/eclipse-sprotty/sprotty/issues/177), which also lists the sanctioned workarounds) — (unverified)
- When the server regenerates the model (e.g. after a text edit), client-side manual changes such as user-moved positions are erased; persisting them is the application's responsibility (adjudicated intended in [#306](https://github.com/eclipse-sprotty/sprotty/issues/306)) — (unverified)
- A request sent by the server (a received action with a `requestId`) gets its answer from the client ([#445](https://github.com/eclipse-sprotty/sprotty/issues/445)): `DiagramServerProxy` sends the response to the server, whatever its kind, instead of passing it to the action handlers, and answers a request that fails on the client (e.g. no handler is registered for it) with a `RejectAction`. A `RequestExportSvgAction` sent by the server is such a request: the SVG goes to the server, and the client does not save it as a file. The response to a request that was issued on the client is never sent to the server this way — enforced by `packages/sprotty/src/model-source/diagram-server.spec.ts` ("forwards the response to a server request regardless of its kind", "answers a failed server request with a reject action", "measures a model received from the server before dispatching it").

## Deliberately not promised

- Internals of the exchange: the `__receivedFromServer` marker, the request-id string format, and `DiagramServer`'s internal dispatch order may change in any release.
- Mixing a client and a server of different major versions: 2.0 changed the layout negotiation (1.x used the options `needsClientLayout` and `needsServerLayout`, and a 1.x server sent `RequestBoundsAction` without a `requestId` when only the client did layout), so both sides must be updated together (maintainer decision, 2026-12-15).
- Computed bounds that nobody requested: a `RequestBoundsAction` without a `requestId` is still measured, but `DiagramServerProxy` neither applies the resulting `ComputedBoundsAction` to its model nor sends it to the server, so that model is not shown. The proxy logs an error when it receives such an action.
- Delivery of oversized messages: WebSocket transports may silently drop large messages (e.g. bounds payloads of big diagrams); chunking is the application's concern — tolerated limitation, [#102](https://github.com/eclipse-sprotty/sprotty/issues/102) (open since 2019).
- Behaviour not described in the sprotty.org documentation (actions-and-protocols recipe, API reference) or in this spec is not part of the compatibility contract and may change in minor releases (maintainer decision, 2026-08-25).

## Surface

- Server side: `DiagramServer`, `DiagramServices`, `IDiagramGenerator`, `IModelLayoutEngine`, `ServerActionHandlerRegistry`
- Wire: `ActionMessage`, `RequestModelAction`, `SetModelAction`, `UpdateModelAction`, `RequestBoundsAction`, `ComputedBoundsAction`
- Client side: `DiagramServerProxy`, `WebSocketDiagramServerProxy`, `LocalModelSource`
- Config: `microLayoutOnModelUpdate` (in `ViewerOptions` / `DiagramOptions`); a bound `ModelLayoutEngine` (in `DiagramServices`)

## Pointers

- https://sprotty.org/docs/recipes/actions-and-protocols/ — the user-facing narrative with sequence diagrams
- https://sprotty.org/docs/ref/sprotty-protocol/ — generated API reference
- `docs/adr/0002-sprotty-protocol-package-split.md` — why the contract lives in its own package
- `docs/design-docs/view-model-doctrine.md` — the semantic-model/view-model doctrine behind the #177/#306 adjudications
- Over LSP (sprotty-vscode), the whole protocol is tunneled through the single notification `diagram/accept` carrying an `ActionMessage` — a deliberate choice so applications extend by adding action kinds, never new RPC methods (defined in [eclipse-sprotty/sprotty-vscode, lsp/protocol.ts](https://github.com/eclipse-sprotty/sprotty-vscode/blob/master/packages/sprotty-vscode/src/lsp/protocol.ts))
- Working reference: `examples/random-graph-distributed/` + `examples/server/`
