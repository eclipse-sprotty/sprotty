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

/**
 * @vitest-environment happy-dom
 */

import 'reflect-metadata';
import { Container } from 'inversify';
import { afterEach, describe, expect, it } from 'vitest';
import { SGraphImpl } from '../../graph/sgraph';
import { ILogger, LogLevel } from '../../utils/logging';
import defaultModule from '../di.config';
import { IModelFactory } from '../model/smodel-factory';
import { registerModelElement } from '../model/smodel-utils';
import { TYPES } from '../types';
import { ModelViewer } from './viewer';

class RecordingLogger implements ILogger {
    logLevel = LogLevel.log;
    readonly warnings: string[] = [];
    error(): void {}
    warn(thisArg: any, message: string): void {
        this.warnings.push(message);
    }
    info(): void {}
    log(): void {}
}

describe('ModelViewer', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    function renderInto(html: string): RecordingLogger {
        document.body.innerHTML = html;
        const container = new Container();
        container.load(defaultModule);
        registerModelElement(container, 'graph', SGraphImpl);
        const logger = new RecordingLogger();
        container.rebind(TYPES.ILogger).toConstantValue(logger);
        const root = container.get<IModelFactory>(TYPES.IModelFactory).createRoot({ id: 'graph', type: 'graph', children: [] });
        container.get(ModelViewer).update(root);
        return logger;
    }

    it('warns when more than one element has the baseDiv id', () => {
        const logger = renderInto('<div id="sprotty"></div><div id="sprotty"></div>');
        expect(logger.warnings.filter(w => w.includes("'sprotty'"))).toHaveLength(1);
    });

    it('does not warn when the baseDiv id is unique', () => {
        const logger = renderInto('<div id="sprotty"></div><div id="other"></div>');
        expect(logger.warnings.filter(w => w.includes("'sprotty'"))).toHaveLength(0);
    });
});
