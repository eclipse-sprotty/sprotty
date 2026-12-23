## Eclipse Sprotty Change Log (elkjs Layout)

This change log covers only the `elkjs` layout of Sprotty. See [here](https://github.com/eclipse-sprotty/sprotty/blob/main/CHANGELOG.md) for other packages.

### v2.0.0

 * The package is now published as ES modules only ([#515](https://github.com/eclipse-sprotty/sprotty/pull/515)), in line with the other Sprotty packages. The Inversify-free variant and the Node.js clients for an external ELK server remain available as deep imports through the `sprotty-elk/lib/*` export pattern, but now need the file extension: `sprotty-elk/lib/elk-layout.js` and `sprotty-elk/lib/node/index.js`.
 * Updated dependency to `inversify` ([#561](https://github.com/eclipse-sprotty/sprotty/pull/561)): version constraint is now `~8.2` in all sprotty packages. It remains an optional dependency of this package, needed only for the default (Inversify-ready) entry point.
 * Updated `elkjs` from 0.8 to 0.12 ([#603](https://github.com/eclipse-sprotty/sprotty/pull/603)). `ElkFactory` now returns the new type `ElkLayoutBackend`, which covers the methods shared by elkjs and the external ELK servers. Existing factories that return an `ELK` instance still work.
 * `elkLayoutModule` resolves the optional `ILayoutPreprocessor` and `ILayoutPostprocessor` with `{ optional: true }`, because the resolution context of InversifyJS 8 no longer exposes the container to check whether a service is bound.

-----

### v1.5.0 (Dec. 2026)

 * The service identifiers `ElkFactory`, `IElementFilter`, `ILayoutConfigurator`, `ILayoutPreprocessor` and `ILayoutPostprocessor` are created with `Symbol.for`, so they stay identical when an application loads more than one copy of this package ([#582](https://github.com/eclipse-sprotty/sprotty/pull/582)).

Fixed issues and closed PRs: https://github.com/eclipse-sprotty/sprotty/milestone/16?closed=1

-----

### v1.0.0 (Oct. 2023)

This version marks the transition of Sprotty's incubation phase into maturity. As part of this, all deprecated API have been removed.

 * Removed all API that was marked as deprecated in any previous release ([#374](https://github.com/eclipse-sprotty/sprotty/pull/374))

Fixed issues and closed PRs: https://github.com/eclipse-sprotty/sprotty/milestone/6?closed=1

-----

## v.0.14.0 (Aug. 2023)

 * Updated dependency to `inversify` to ensure compatibility with `Typescript 5` ([#357](https://github.com/eclipse-sprotty/sprotty/pull/357)):  version constraint is now `~6.0.1` in all sprotty packages.
 * Added support for compartments to the `ElkLayoutEngine` and introduced optional pre/post processors ([#362](https://github.com/eclipse-sprotty/sprotty/pull/362))


Fixed issues: https://github.com/eclipse-sprotty/sprotty/milestone/10?closed=1

-----

### v0.13.1 (Jan. 2023)

 * Fixed edge layout with elk-server ([#334](https://github.com/eclipse-sprotty/sprotty/pull/334)).

### v0.13.0 (Dec. 2022)

 * Updated to elkjs 0.8.2 ([#329](https://github.com/eclipse-sprotty/sprotty/pull/329)). This update has breaking API changes.

Fixed issues: https://github.com/eclipse-sprotty/sprotty/milestone/9?closed=1

-----

### v0.12.0 (Jun. 2022)

 * Implemented client for running ELK layout in a separate process ([#282](https://github.com/eclipse-sprotty/sprotty/pull/282)).
Adds `SocketElkServer` and `StdioElkServer` that enable to run the ELK layout engine in a separate Java process.
 * Aligned dependency to `inversify`: version constraint is now `^5.1.1` in all sprotty packages.

Fixed issues: https://github.com/eclipse-sprotty/sprotty/milestone/8?closed=1

-----

### v0.11.0 (Nov. 2021)

The `sprotty-elk` package was moved to the main repository of Sprotty, which is now a monorepo. Furthermore, the dependency to the `sprotty` package was removed in favor of the new `sprotty-protocol` package.

This package can now be used on the backend side with Node.js as well as on the frontend side:
 * In the backend, import from `'sprotty-elk/lib/elk-layout'`. These are the plain definitions without a dependency to InversifyJS.
 * In the frontend, import from `'sprotty-elk'` (the default export) or `'sprotty-elk/lib/inversify'`. These definitions are adapted to be used with InversifyJS.

Of course you can use the InversifyJS-specific definitions in the backend as well if you plan to use that DI framework there.

Breaking API changes:
 * The module `di.config` was removed in favor of `inversify`, which contains all InversifyJS-specific definitions.
 * The plain definitions in the module `elk-layout` no longer include InversifyJS annotations.
 * The `elkLayoutModule` no longer includes a binding for `TYPES.IModelLayoutEngine`. Add it like this:
```typescript
bind(TYPES.IModelLayoutEngine).toService(ElkLayoutEngine);
```
 * `ElkLayoutEngine` takes the new `SModelIndex` from `sprotty-protocol` as optional second parameter.

-----

### v0.10.0 (Nov. 2021)

No changes since v0.9.0; this release is to keep the versions of the Sprotty components synchronized.

### v0.9.0 (Aug. 2020)

Fixed issues: https://github.com/eclipse-sprotty/sprotty-layout/milestone/4?closed=1

Breaking API changes:
 * Removed SModelIndexWithParent in favor of new functionality from Sprotty main package ([eclipse/sprotty#187](https://github.com/eclipse-sprotty/sprotty/pull/187))

-----

### v0.8.0 (Apr. 2020)

New features:
 * Port labels ([#9](https://github.com/eclipse-sprotty/sprotty-layout/pull/9))
 * Edge source and target for ports ([#10](https://github.com/eclipse-sprotty/sprotty-layout/pull/10))

Fixed issues: https://github.com/eclipse-sprotty/sprotty-layout/milestone/3?closed=1

-----

### v0.7.0 (Oct. 2019)

No changes since v0.6.0; this release is to keep the versions of the Sprotty components synchronized.

-----

### v0.6.0 (Mar. 2019)

First release of Sprotty with the Eclipse Foundation.
