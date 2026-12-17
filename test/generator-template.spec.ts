/********************************************************************************
 * Copyright (c) 2026 TypeFox and others.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License v. 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0.
 *
 * This Source Code may also be made available under the following Secondary
 * Licenses when the conditions for such availability set forth in the Eclipse
 * Public License v. 2.0 are satisfied: GNU General Public License, version 2
 * with the GNU Classpath Exception which is available at
 * https://www.gnu.org/software/classpath/license.html.
 *
 * SPDX-License-Identifier: EPL-2.0 OR GPL-2.0 WITH Classpath-exception-2.0
 ********************************************************************************/

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Structural sensor for the project template of `generator-sprotty`: a generated project must install
 * the Sprotty release it is written for. generator-sprotty 2.0.0 shipped a template on `sprotty: ^1.0.0`,
 * so new projects got Sprotty 1.x next to code written for InversifyJS 8.
 */

const repoRoot = join(import.meta.dirname, '..');
const templateDir = join(repoRoot, 'packages/generator-sprotty/sprotty-local-template');

function readJson(file: string) {
    return JSON.parse(readFileSync(file, 'utf8'));
}

describe('generator-sprotty template', () => {
    it('declares every imported Sprotty package with the current major version', () => {
        const dependencies: Record<string, string> = readJson(join(templateDir, 'package.json')).dependencies;
        const imported = new Set<string>();
        for (const file of readdirSync(join(templateDir, 'src'))) {
            for (const match of readFileSync(join(templateDir, 'src', file), 'utf8').matchAll(/from '(sprotty(?:-[a-z]+)*)(?:\/[^']*)?'/g)) {
                imported.add(match[1]);
            }
        }
        const offenders = [...imported].sort().flatMap(name => {
            const version: string = readJson(join(repoRoot, 'packages', name, 'package.json')).version;
            const range = dependencies[name];
            return range?.startsWith(`^${version.split('.')[0]}.`) ? [] : [`  - ${name}: ${range ?? 'not declared'}, expected ^${version}`];
        });
        const guidance = [
            `${offenders.length} Sprotty package(s) imported by the generator template are missing or on another major version:`,
            ...offenders,
            'Fix the "dependencies" of packages/generator-sprotty/sprotty-local-template/package.json; generated projects',
            'install exactly these ranges, so a stale or missing entry pulls in an older Sprotty than the template code is written for.'
        ].join('\n');
        expect(offenders, guidance).toEqual([]);
    });
});
