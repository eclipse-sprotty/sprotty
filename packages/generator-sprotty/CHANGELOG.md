## Eclipse Sprotty Change Log (generator-sprotty)

This change log covers only the Yeoman `generator-sprotty` package of Sprotty. See [here](https://github.com/eclipse-sprotty/sprotty/blob/main/CHANGELOG.md) for other packages.

### v2.0.0

 * The generator now requires Node.js `^22.18.0 || >=24.11.0` and `yo` 5.0.0 or later. It was updated to `yeoman-generator` 10 and is an ES module itself ([#598](https://github.com/eclipse-sprotty/sprotty/pull/598)).
 * Updated the generated project to `inversify` version 8 ([#561](https://github.com/eclipse-sprotty/sprotty/pull/561)): the `reflect-metadata` dependency and its import were removed, and the `ContainerModule` callback now takes a single options object.
 * The generated project uses TypeScript 5.9 ([#515](https://github.com/eclipse-sprotty/sprotty/pull/515)). It bundles with esbuild, which handles the ESM-only Sprotty packages without further configuration, and its `tsconfig.json` uses the matching `bundler` module resolution.

-----

### v1.0.0 (Oct. 2023)

Several improvements of the generator template were made in ([#388](https://github.com/eclipse-sprotty/sprotty/pull/388)):

 * Configured routing points to avoid errors on edge selection
 * Added mouseover and selection styles
 * Fill viewport height with the diagram
 * Removed package-lock.json (it will be generated after creating the package)
 * Added inversify dependency

-----

### v0.14.0 (Aug. 2023)

First release of the `generator-sprotty` package  which provides a `yeoman` generator used to create new sprotty projects ([#343](https://github.com/eclipse-sprotty/sprotty/pull/342))
