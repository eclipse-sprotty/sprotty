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

import 'reflect-metadata';
import { Container, injectable } from 'inversify';
import { ActionMessage, RequestModelAction } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import defaultContainerModule from '../base/di.config';
import { TYPES } from '../base/types';
import { overrideViewerOptions, ViewerOptions } from '../base/views/viewer-options';
import { DiagramServerProxy } from './diagram-server';
import { ComputedBoundsApplicator } from './model-source';

describe('DiagramServerProxy', () => {

    @injectable()
    class TestDiagramServerProxy extends DiagramServerProxy {
        readonly sent: ActionMessage[] = [];

        protected sendMessage(message: ActionMessage): void {
            this.sent.push(message);
        }
    }

    function requestModel(viewerOptions: Partial<ViewerOptions>, actionOptions?: RequestModelAction['options']) {
        const container = new Container();
        container.load(defaultContainerModule);
        container.bind(TYPES.ModelSource).to(TestDiagramServerProxy).inSingletonScope();
        container.bind(ComputedBoundsApplicator).toSelf().inSingletonScope();
        overrideViewerOptions(container, viewerOptions);
        const proxy = container.get<TestDiagramServerProxy>(TYPES.ModelSource);
        proxy.handle(RequestModelAction.create(actionOptions));
        expect(proxy.sent).to.have.lengthOf(1);
        return (proxy.sent[0].action as RequestModelAction).options;
    }

    it('sends the micro-layout option with the new and the deprecated key', () => {
        expect(requestModel({})).to.deep.equal(
            { microLayoutOnModelUpdate: true, needsClientLayout: true, needsServerLayout: false });
        expect(requestModel({ needsClientLayout: false, needsServerLayout: true })).to.deep.equal(
            { microLayoutOnModelUpdate: false, needsClientLayout: false, needsServerLayout: true });
        expect(requestModel({ microLayoutOnModelUpdate: false })).to.deep.equal(
            { microLayoutOnModelUpdate: false, needsClientLayout: false, needsServerLayout: false });
    });

    it('prefers options of the action over the viewer options, whichever key is used', () => {
        for (const key of ['microLayoutOnModelUpdate', 'needsClientLayout']) {
            expect(requestModel({ microLayoutOnModelUpdate: true }, { [key]: false, sourceUri: 'foo' })).to.deep.equal(
                { microLayoutOnModelUpdate: false, needsClientLayout: false, needsServerLayout: false, sourceUri: 'foo' });
        }
        expect(requestModel({}, { needsServerLayout: true })).to.deep.equal(
            { microLayoutOnModelUpdate: true, needsClientLayout: true, needsServerLayout: true });
    });
});
