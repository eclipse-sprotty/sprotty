## Eclipse Sprotty Change Log (generator-sprotty)

This change log covers only the Yeoman `generator-sprotty` package of Sprotty. See [here](https://github.com/eclipse-sprotty/sprotty/blob/master/CHANGELOG.md) for other packages.

### v1.5.0 (Dec. 2026)

 * The generated project depends on `sprotty` 1.5 and uses the new viewer option `microLayoutOnModelUpdate` instead of the deprecated `needsClientLayout` ([#593](https://github.com/eclipse-sprotty/sprotty/pull/593)).
 * Updated the `reflect-metadata` dependency of the generated project to version 0.2.

Fixed issues and closed PRs: https://github.com/eclipse-sprotty/sprotty/milestone/16?closed=1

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
