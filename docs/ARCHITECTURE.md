# Sprotty architecture

A map for working on the framework itself. The public documentation at https://sprotty.org/docs/ explains the concepts for *users* of Sprotty; this file records what you need to change the framework safely. Paths are repo-relative.

## Packages

```
sprotty-protocol   (leaf — zero runtime deps; browser + Node)
      ▲        ▲          ▲
      │        │          │
   sprotty  sprotty-elk   │
      ▲          │        │
      │          └────────┘
 sprotty-library (depends on sprotty + sprotty-protocol)

 generator-sprotty (isolated Yeoman generator, ESM, no sprotty deps)
 examples          (private workspace; depends on sprotty, sprotty-elk, sprotty-library)
```

Build order is fixed by TypeScript project references in `tsconfig.build.json`. The four library packages have `tsconfig.src.json` (emits to `lib/`, excludes specs) and `tsconfig.test.json` (`noEmit`, specs only); `generator-sprotty` has neither. Every package's plain `tsconfig.json` exists for editor support.

## The runtime cycle

Everything is driven by **actions** (plain serializable data). The cycle, all in `packages/sprotty/src/base/`:

1. An event (user input, model source message) produces an `Action`.
2. `ActionDispatcher` (`actions/action-dispatcher.ts`) looks up handlers in the `ActionHandlerRegistry`. Command-backed handlers create an `ICommand`.
3. `CommandStack` (`commands/command-stack.ts`) executes commands strictly sequentially (each chained on `currentPromise`), maintains `undoStack`/`redoStack`/`offStack`, and holds **three model slots**: main, hidden, popup.
4. Each slot is pushed to its viewer: `ModelViewer` (patches `#sprotty` via snabbdom), `HiddenModelViewer` (`#sprotty-hidden`, invisible, used for measuring), `PopupModelViewer` (`#sprotty-popup`). Viewers render by looking up each element's `IView` in the `ViewRegistry` by `element.type`, then run the `IVNodePostprocessor` chain.
5. Rendering and listeners produce new actions; the cycle repeats.

*Why a unidirectional cycle*: MVC was deliberately rejected — direct component wiring produces micro-events and feedback loops ("you zoom in and it zooms in to infinity"); the Flux/React-inspired circular flow keeps the components near-stateless and unit-testable without a browser (EclipseCon France 2018 talk). Command execution is asynchronous everywhere, and animations push a freshly interpolated model through the whole viewer cycle on every frame, so views and postprocessors run per frame and must stay cheap; why (flicker-free transitions as a founding promise, snabbdom over React) is in `docs/design-docs/rendering-and-performance.md`.

Command base classes in `commands/command.ts` encode the semantics: `Command` (undoable), `MergeableCommand` (consecutive commands collapse into one undo step), `HiddenCommand` (renders to the hidden viewer only), `PopupCommand`, `SystemCommand` (transparent to user undo/redo), `ResetCommand` (clears all stacks), `ModelRequestCommand` (in `commands/request-command.ts`; responds without changing the model).

**The bounds round-trip** is the most distinctive flow: `RequestBoundsAction` → `RequestBoundsCommand` (a `HiddenCommand` with `blockUntil: ComputedBoundsAction`) → hidden render → `HiddenBoundsUpdater` reads `getBBox()` from the live hidden SVG, runs micro-layout (`Layouter`), dispatches `ComputedBoundsAction`. Client/server layout negotiation: `microLayoutOnModelUpdate` is set in `ViewerOptions` but travels to the server inside `RequestModelAction.options`; whether the server lays out is decided by whether it has a `ModelLayoutEngine`. Only a server with a layout engine requests bounds. `DiagramServerProxy` runs every request it receives from the server (an action with a `requestId`) through `IActionDispatcher.request()` and sends the response back, so `ComputedBoundsAction` reaches the server only as the answer to its own request. Every other model the server sends is measured by `DiagramServerProxy` before it is shown, as `LocalModelSource` does, except a model whose revision is the one of the bounds last sent to the server.

*Why measure by rendering*: rendering to the DOM is the only way to get the real bounds of SVG content (text especially), and rendering visibly first causes flicker — hence the dedicated hidden viewer. The hidden div is hidden by zero size, deliberately *not* `display: none` (`.sprotty-hidden` in `css/sprotty.css`): the browser must actually render it or `getBBox()` has nothing to measure; a `revision` on `ComputedBoundsAction` guards against stale bounds from overlapping round-trips (design history: theia-ide/sprotty#48 and #171 — the pre-Eclipse tracker, rescued here because that repo is outside the org's control).

*Why layout is split micro/macro*: micro-layout (the `bounds` feature) arranges contents *within* nodes on the client, because SVG has no layout primitives (historically not even portable vertical text centering). Macro layout — placing nodes, routing edges — is delegated to graph layout engines (`sprotty-elk` → ELK): graph layout is an academic domain of mostly NP-hard optimization problems, which is why few libraries exist (elkjs is cross-compiled from the Java ELK project, rooted in academic work at Kiel University started around 2008). ELK specifically was picked for ports with position constraints, nested graphs, and hyperedges; for large graphs the engine can run out of process (`SocketElkServer`/`StdioElkServer` → [TypeFox/elk-server](https://github.com/TypeFox/elk-server)) — see `docs/design-docs/rendering-and-performance.md`. The engine/client boundary is configurable via layout options but gets complicated at node sizes, port positions, and label positions — label layout in particular is a per-application choice between the engine and client micro-layout (maintainer, 2026-08-25; "We stick with the ELK / client layout separation as is" — theia-ide/sprotty#180). Behaviour contract: `docs/product-specs/micro-layout.md`.

*Performance principle*: the bottleneck is DOM size and DOM patching, so default views return early for elements outside the viewport (`ShapeView`/`RoutableView.isVisible` — the origin of the convention in `AGENTS.md`; edge culling tests only the route's bounding box, by design), thunk views skip re-patching unchanged elements, and hidden rendering (SVG export, bounds measurement) must **not** skip invisible elements. Level-of-detail rendering is enabled by the framework but implemented by adopters. The reasons (SVG over canvas/WebGL, snabbdom, the rejected alternatives) and the large-model toolkit are in `docs/design-docs/rendering-and-performance.md`.

*Input tools* are deliberately parallel: `MouseTool`, `TouchTool` (PR #475), and `PointerTool` (PR #488), all in `base/views/`. Touch gets its own `ITouchListener` interface so one listener class can implement both `IMouseListener` and `ITouchListener` and register for both; `PointerTool` hosts the default `PointerCaptureListener`, which sets pointer capture on mouse/pen drags so they survive leaving the canvas (#485) while the mouse listeners keep driving the drag logic — the actual mouse→pointer listener switch is a breaking change deferred to v3.0 (`docs/exec-plans/active/v2-release.md`).

## External vs internal model

Two deliberate parallel hierarchies — the single biggest source of confusion:

| | External (schema) | Internal (runtime) |
|---|---|---|
| Where | `packages/sprotty-protocol/src/model.ts` | `packages/sprotty/src/base/model/smodel.ts`, `src/graph/sgraph.ts` |
| Shape | plain serializable interfaces: `SNode`, `SEdge`, `SGraph`, … | classes with behavior: `SNodeImpl`, `SEdgeImpl`, `SGraphImpl`, … |
| Used by | model sources, `DiagramServer`, anything crossing the wire | commands, views, everything inside the client |

Conversion is done by `SModelFactory` (`base/model/smodel-factory.ts`) via reflection: properties named `children`/`parent`/`index` and **any property with a getter** are silently skipped in both directions. Mixin interfaces whose internal meaning differs from the external one are prefixed `Internal` on the `sprotty` side (`InternalBoundsAware`, `InternalLayoutContainer`, `InternalLayoutableChild` in `features/bounds/model.ts`). Only `ElementMove`, `Match` and `ModelLayoutOptions` are exported by both packages under the same name.

**Features** are `symbol`s in a per-element `FeatureSet` (don't confuse with the framework features in `packages/sprotty/src/features/`). Element classes declare `static readonly DEFAULT_FEATURES`; `configureModelElement(context, type, Impl, View, { enable, disable })` customizes per registration.

## Dependency injection

- The scope of a container is **one diagram instance** — several diagrams on one page mean several containers, so "singleton" always means singleton-per-diagram, and state shared across diagrams must be passed in explicitly.
- All DI symbols live in the single `TYPES` object, `packages/sprotty/src/base/types.ts`.
- Every framework feature exports a `ContainerModule` from its `di.config.ts`. Since inversify 8 the callback takes **one options object**, not positional arguments: `new ContainerModule(({ bind, isBound, rebind }) => …)`. `loadDefaultModules(container)` (`src/lib/modules.ts`) loads the default set — **`edgeIntersectionModule` and `edgeJunctionModule` are deliberately not in it**, and `projection`/`nameable` have no DI module at all.
- Ordering matters: `loadDefaultModules` first, then extra sprotty modules, then the app module last — app modules use `rebind` and `overrideModelElement`, which throw if the default binding isn't there yet. Double registration throws `Key is already registered`. In the options object `rebind` is the **synchronous** one (type `RebindSync`); the promise-returning variant is `rebindAsync` — the bare `Rebind` type name is the async one.
- `createSprottyDiagram` (`src/lib/create-diagram.ts`, experimental) covers the common case in one call: it loads the default modules, registers default element types and returns a handle with the container, model source and dispatcher. Modules passed to it must register only their own subtypes, because registering a default type again throws at first render (ADR-0008).
- Composition idiom: `bind(X).toSelf().inSingletonScope()` + `bind(TYPES.SomeRole).toService(X)` so one singleton serves several multi-inject roles.
- There are **no child containers**: inversify 8 removed `Container.createChild()` and the `Container.parent` setter (a parent now goes to the constructor as `new Container({ parent })`), and the resolution context inside `toDynamicValue`/`toFactory` has no `.container`. Use `ctx.get(X)`, and `ctx.get(X, { optional: true })` where v6 code guarded with `ctx.container.isBound(X)`. Providers are `bind<TheProviderType>(TYPES.X).toFactory(…)` — `toProvider` is gone.
- The event cycle (dispatcher ↔ command stack ↔ viewer) is only breakable via providers: `TYPES.IActionDispatcherProvider`, `ICommandStackProvider`, `ActionHandlerRegistryProvider`, `ModelSourceProvider`, `IViewerProvider`. Injecting these directly instead of via provider recreates the cycle.
- Configuration helpers (all take a `context = { bind, unbind, isBound, rebind }`, destructured from the module options object): `configureModelElement`, `overrideModelElement`, `configureView`, `registerModelElement` (`base/views/view.tsx`, `base/model/smodel-utils.ts`), `configureCommand` (`base/commands/command-registration.ts`), `configureActionHandler` / `onAction` (`base/actions/action-handler.ts`), `configureLayout`, `configureButtonHandler`, `configureViewerOptions`.

## Feature module index

One line per module in `packages/sprotty/src/features/` — purpose and the symbols to search for. All are in `loadDefaultModules` unless marked otherwise.

| Module | What it does | Key symbols |
|---|---|---|
| `bounds` | micro-layout + bounds measurement | `SetBoundsCommand`, `RequestBoundsCommand`, `HiddenBoundsUpdater`, `Layouter`, `VBoxLayouter`/`HBoxLayouter`/`StackLayouter`, `SShapeElementImpl`, `ShapeView` |
| `button` | clickable buttons on elements | `SButtonImpl`, `ButtonHandlerRegistry`, `configureButtonHandler` |
| `command-palette` | searchable action UI overlay | `CommandPalette`, `ICommandPaletteActionProvider`, `RevealNamedElementActionProvider` |
| `context-menu` | context menus | `IContextMenuService`, `IContextMenuItemProvider`, `ContextMenuMouseListener` |
| `decoration` | issue markers on elements | `SIssueMarkerImpl`, `IssueMarkerView`, `DecorationPlacer` |
| `edge-intersection` | edge-crossing detection (sweepline) | `IntersectionFinder` — **not in defaults** |
| `edge-junction` | junction dots where edges share segments | `JunctionFinder`, `JunctionPostProcessor` — **not in defaults** |
| `edge-layout` | placing labels on/along edges | `EdgePlacement`, `EdgeLayoutPostprocessor` |
| `edit` | label editing, element create/delete, edge reconnect | three modules: `edgeEditModule`, `labelEditModule`, `labelEditUiModule`; `EditLabelUI`, `ApplyLabelEditCommand`, `DeleteElementCommand`, `ReconnectCommand`, `SwitchEditModeCommand` |
| `expand` | collapse/expand buttons | `ExpandButtonHandler`, `ExpandButtonView` |
| `export` | SVG export via hidden rendering | `SvgExporter`, `ExportSvgCommand`, `ISvgExportPostprocessor` |
| `fade` | fade animations on model updates | `FadeAnimation`, `ElementFader` |
| `hover` | hover feedback + popups | `HoverMouseListener`, `SetPopupModelCommand`, `PopupPositionUpdater` |
| `move` | dragging with snapping + move animations | `MoveCommand` (mergeable), `MoveMouseListener`, `ISnapper`/`CenterGridSnapper`, `MorphEdgesAnimation` |
| `nameable` | the `nameFeature` symbol only | model.ts only — **no DI module** |
| `open` | double-click → `OpenAction` | `OpenMouseListener` |
| `projection` | projection bars (scrollbar-style viewport overview) | `ProjectedViewportView` — **no DI module**, wire manually |
| `routing` | edge routers, anchors, routing handles | `PolylineEdgeRouter`/`ManhattanEdgeRouter`/`BezierEdgeRouter`, `EdgeRouterRegistry`, `AnchorComputerRegistry`, `SConnectableElementImpl`, `SRoutingHandleImpl` |
| `select` | selection state + interaction | `SelectCommand`, `SelectMouseListener`, `GetSelectionCommand` |
| `undo-redo` | keyboard bindings for undo/redo | `UndoRedoKeyListener` (the stacks live in `CommandStack`) |
| `update` | model diffing + animated transitions | `UpdateModelCommand`, `ModelMatcher` |
| `viewport` | scroll, zoom, center, fit-to-screen | `CenterCommand`, `FitToScreenCommand`, `SetViewportCommand`, `ViewportAnimation`, `ViewportRootElementImpl` |
| `zorder` | bring-to-front | `BringToFrontCommand` |

## Client–server

The split is consciously modeled on LSP's smart-server/dumb-client pattern: the client holds only the *view model* of the current diagram, all semantic knowledge (and the bulk of the data) stays behind the model source or server — the SModel is a computed projection, never the source of truth. The doctrine and its consequences (no bidirectional sync, no SModel persistence, manual reconciliation) are in `docs/design-docs/view-model-doctrine.md`.

Both halves are called "diagram server" — keep them apart:

- **Server side**: `DiagramServer` (`packages/sprotty-protocol/src/diagram-server.ts`), one instance per client, constructed with `(dispatch, services)` where `DiagramServices` supplies `DiagramGenerator`, optional `ModelLayoutEngine`, optional `ServerActionHandlerRegistry`.
- **Client side**: `ModelSource` implementations in `packages/sprotty/src/model-source/` — `LocalModelSource` (imperative facade, no server) and `DiagramServerProxy` / `WebSocketDiagramServerProxy` (forwards a fixed set of actions and the responses to the server's requests, marks inbound ones with `__receivedFromServer` to avoid echo).
- `modelSourceModule` deliberately does **not** bind `TYPES.ModelSource` — every app must choose one.

## Ecosystem and scope

Sprotty is deliberately *viewer-first*: read-only, generated diagrams are a first-class use case, and the layers around it set its scope boundaries — changes to the protocol or the DI wiring propagate into all of them:

- **Eclipse GLSP** — the graphics-first diagram *editing* framework, built on Sprotty's view model and rendering. Full editing tooling (palettes, edit-operation frameworks) is deliberately GLSP's ground; don't scope-creep it into sprotty core.
- **sprotty-vscode** — the maintained IDE integration: the diagram runs in a webview (an isolated iframe), the extension relays JSON messages between webview and (optional) language server. Over LSP the whole protocol travels through the single notification `diagram/accept` carrying an `ActionMessage` — extension means new action kinds, never new RPC methods. The direct Theia integration (sprotty-theia) died when Theia deprecated `@theia/languages` in v1.4.0 (2020); VS Code extensions run in Theia too, so this is also the Theia path.
- **langium-sprotty** — embeds `DiagramServer` *inside* the language-server process; one reason `sprotty-protocol` must stay dependency-free and Node-safe.
- **Java servers** — the original Sprotty server was Java/Xtend (pre-Eclipse era; Sprotty started at TypeFox in 2017 and moved to the Eclipse Foundation in 2018), and Java peers still speak the wire format — protocol changes must not assume a TypeScript-only counterpart.

For language-server scenarios the editing doctrine is text-first — the diagram is derived from the text, never the reverse: `docs/design-docs/view-model-doctrine.md`.

## How to add things

**A new action, end to end:**
1. `packages/sprotty-protocol/src/actions.ts` — `interface` + namespace with `KIND`/`create()` (only if it crosses the wire; purely client-side actions live next to their command in `sprotty`). Actions model coarse-grained semantic operations (set a model, apply a layout) — not per-property mutations.
2. The command or handler in `packages/sprotty/src/features/<feature>/` — commands need `static readonly KIND`, `@injectable()`, and `@inject(TYPES.Action)` in the constructor. A command that *subclasses* another command also needs `@injectFromBase()`, and any base-class constructor parameter that is not injected needs `@unmanaged()` (`features/viewport/center-fit.ts` shows both).
3. `configureCommand` / `configureActionHandler` in that feature's `di.config.ts`.
4. Re-export from `packages/sprotty/src/index.ts`; add the module to `loadDefaultModules` if it should be on by default.
5. If servers must see it: `ServerActionHandlerRegistry` or a branch in `DiagramServer.handleAction`, plus forwarding registration in `DiagramServerProxy.initialize` (not needed for the response to a request sent by the server — the proxy returns it by itself).
6. A co-located `*.spec.ts`.

**A new model element type:** class with `DEFAULT_FEATURES` in `<feature>/model.ts` or `graph/sgraph.ts`; view in `views.tsx`; one `configureModelElement` line; protocol-side interface in `sprotty-protocol/src/model.ts` if serializable.

## Gotchas

- `blockUntil` deadlocks silently: `SetModelCommand` waits for `InitializeCanvasBoundsCommand`, `RequestBoundsCommand` waits for `ComputedBoundsAction`. If the DOM div is missing or layout flags are misconfigured, actions queue in `postponedActions` forever and the diagram just freezes.
- `ViewerOptions.baseDiv` and `.hiddenDiv` must be unique per container. On its first render a viewer looks its div up by id and snabbdom replaces that element with the viewer's own, carrying the same id; later renders patch the replacement. A second container with the same id finds the first container's element and replaces it in turn, so the first container keeps rendering into — and measuring bounds on — a detached tree. `ModelViewer` warns only when the document (or shadow root) contains more than one element with the `baseDiv` id; containers sharing a single div, or sharing a `hiddenDiv`, get no warning.
- Canvas bounds measured on a div with zero width or height (hidden, collapsed, or detached) make `FitToScreenAction` a no-op that logs a warning; `CenterAction` still applies.
- A postprocessor bound only to `TYPES.IVNodePostprocessor` does not run during hidden or popup rendering — bounds computation needs `TYPES.HiddenVNodePostprocessor` too.
- DI and feature symbols use `Symbol.for` with a package prefix (`sprotty.`, `sprotty-elk.`), so duplicate module copies share them without colliding with other libraries (#559); the four context-menu symbols keep their older unprefixed registry keys. Some registry keys don't match their `TYPES` property (`HiddenVNodePostprocessor: Symbol.for('sprotty.HiddenVNodeDecorator')`, `IAnchorComputer: Symbol.for('sprotty.IAnchor')`). Match on the *property*, never the registry key.
- `CreateElementCommand` (`features/edit/create.ts`) is exported but not registered anywhere — apps must `configureCommand` it themselves or `CreateElementAction` hits "missing handler".
- Subclassing a class that has injected members requires **`@injectFromBase()` in addition to `@injectable()`** — inversify 8 does not pass injection metadata down. Omitting it is **silent** at runtime: the inherited dependencies resolve to `undefined` and nothing throws (ADR-0007); `test/inject-from-base.spec.ts` catches it statically. `bindInjectable` (`utils/inversify.ts`) reports only the *missing-`@injectable()`* case, and not even that when every dependency is property-injected — its spec documents the blind spot. Copy the pattern from `features/viewport/viewport.ts`.
- `TYPES.Action` is bound **once per container** to a mutable holder, not per action in a child container. It resolves to `undefined` outside the synchronous `get` that builds a command, so injecting it anywhere other than a command constructor is silently wrong. The holder saves and *restores* the previous action rather than clearing it, so a command constructor that dispatches does not blank the outer one (`base/commands/command-registration.ts`).
- `TYPES.IViewer` is bound in the main container behind `whenParentIs(TYPES.ModelViewer)` / `whenParentIs(TYPES.PopupModelViewer)` constraints, replacing the two child containers that used to supply it. `TYPES.IViewer` therefore only resolves *under* one of those two parents; rebinding a viewer means reproducing the constraint.
- `sprotty-elk`: `src/index.ts` exports the Inversify wrapper, but inversify is only an `optionalDependency` — plain-Node consumers import `sprotty-elk/lib/elk-layout.js`. Node backends (`SocketElkServer`, `StdioElkServer`) live under `sprotty-elk/lib/node/`. The wrapper decorates the plain classes with `decorate(injectable(), Plain)`; the v6 `injectable()(Plain)` call form no longer type-checks, because `injectable()` now returns a `ClassDecorator` whose `void` return makes the assignment fail (TS2322).
- ESLint bans importing `..`/`../index` (barrel back-imports) to prevent cycles; webpack's `CircularDependencyPlugin` (examples build, `failOnError: true`) is the only cycle detector, and it only sees code reachable from `examples/browser-app.ts`.
- CSS ships as source (`packages/sprotty/css/`, exposed via the `./css/*` export); consumers import it through their bundler. `getComputedStyle`-based inlining happens only in `SvgExporter`.
- Feature modules have implicit dependencies with no mechanical check (#50): e.g. excluding the edit modules breaks selection with `Missing handler for action 'switchEditMode'` (#127). When excluding default modules, check which of their handlers other features' listeners dispatch to.
- The JSX layer (`src/lib/jsx.ts`) is a thin in-house wrapper over snabbdom's own JSX that maps attribute prefixes to snabbdom data keys. snabbdom is pinned to `~3.5.1` because 3.6 went pure-ESM while sprotty was CommonJS (#418) — that reason lapsed with the ESM migration (ADR-0006); the pin awaits re-evaluation (v2.0 exec plan).
- ES2022 class-field emission: fields declared without initializer exist with value `undefined`, so `'prop' in element` feature checks are unreliable — check the value, not key presence (this bit `isLayoutContainer` during the ESM migration, PR #515).
- `ProjectedViewportView` wraps the `svg` in a `div`, which has repeatedly broken sibling features assuming the root DOM node is the `svg` (keyboard #299, SVG export #407, selection #302) — when touching root-level DOM behaviour, test both root shapes.

## Public documentation map (sprotty.org)

The concept docs live in the separate `sprotty-website` repo and are published at sprotty.org. Key targets:

| Topic | URL |
|---|---|
| Tutorial (setup → model → views → DI) | https://sprotty.org/docs/learn/getting-started/ |
| Architecture cycle | https://sprotty.org/docs/concepts/architecture-overview/ |
| Core components (model sources, command stack, viewer) | https://sprotty.org/docs/concepts/core-components/ |
| Extension points cookbook | https://sprotty.org/docs/concepts/extension-points/ |
| Custom views and the JSX pragma | https://sprotty.org/docs/recipes/custom-views/ |
| Layout: client vs server vs hybrid | https://sprotty.org/docs/recipes/layout-strategies/ |
| Micro-layout (hbox/vbox/stack) | https://sprotty.org/docs/recipes/micro-layout/ |
| Styling and CSS classes | https://sprotty.org/docs/recipes/styling/ |
| Action protocols (sequence diagrams) | https://sprotty.org/docs/recipes/actions-and-protocols/ |
| ELK integration | https://sprotty.org/docs/sprotty-elk/introduction/ |
| SModel class reference | https://sprotty.org/docs/ref/smodel/ |
| Feature flags reference | https://sprotty.org/docs/ref/features/ |
| Default key/mouse bindings | https://sprotty.org/docs/ref/user-interaction/ |
| API reference (`sprotty` / `sprotty-protocol`) | https://sprotty.org/docs/ref/sprotty-core/ · https://sprotty.org/docs/ref/sprotty-protocol/ |
