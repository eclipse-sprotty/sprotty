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

import { Container, injectable, injectFromBase } from 'inversify';
import {
    Action, ActionMessage, ComputedBoundsAction, Deferred, ElementAndBounds, isResponseAction, RejectAction, RequestAction,
    RequestBoundsAction, RequestModelAction, ResponseAction, SetModelAction, SModelRoot
} from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import { IActionDispatcher } from '../base/actions/action-dispatcher.js';
import defaultContainerModule from '../base/di.config.js';
import { TYPES } from '../base/types.js';
import { overrideViewerOptions, ViewerOptions } from '../base/views/viewer-options.js';
import { DiagramServerProxy } from './diagram-server.js';
import { ComputedBoundsApplicator } from './model-source.js';

describe('DiagramServerProxy', () => {

    @injectable()
    @injectFromBase()
    class TestDiagramServerProxy extends DiagramServerProxy {
        readonly sent: ActionMessage[] = [];

        protected sendMessage(message: ActionMessage): void {
            this.sent.push(message);
        }

        receive(action: Action): void {
            this.messageReceived({ clientId: '', action });
        }
    }

    @injectable()
    class RecordingActionDispatcher implements IActionDispatcher {
        readonly actions: Action[] = [];
        readonly requests = new Map<string, Deferred<ResponseAction>>();

        dispatch(action: Action): Promise<void> {
            const request = isResponseAction(action) ? this.requests.get(action.responseId) : undefined;
            if (request) {
                request.resolve(action as ResponseAction);
            } else {
                this.actions.push(action);
            }
            return Promise.resolve();
        }

        dispatchAll(actions: Action[]): Promise<void> {
            actions.forEach(action => this.dispatch(action));
            return Promise.resolve();
        }

        request<Res extends ResponseAction>(action: RequestAction<Res>): Promise<Res> {
            const deferred = new Deferred<Res>();
            this.requests.set(action.requestId, deferred as unknown as Deferred<ResponseAction>);
            this.dispatch(action);
            return deferred.promise;
        }
    }

    function setup(options: Partial<ViewerOptions> = {}) {
        const container = new Container();
        container.load(defaultContainerModule);
        container.bind(TYPES.ModelSource).to(TestDiagramServerProxy).inSingletonScope();
        container.bind(ComputedBoundsApplicator).toSelf().inSingletonScope();
        container.rebind(TYPES.IActionDispatcher).to(RecordingActionDispatcher).inSingletonScope();
        overrideViewerOptions(container, options);
        return {
            proxy: container.get<TestDiagramServerProxy>(TYPES.ModelSource),
            dispatcher: container.get<RecordingActionDispatcher>(TYPES.IActionDispatcher)
        };
    }

    const bounds: ElementAndBounds[] = [{ elementId: 'ROOT', newSize: { width: 100, height: 100 } }];

    function requestBounds(revision: number, requestId: string): RequestBoundsAction {
        return { kind: RequestBoundsAction.KIND, newRoot: newRoot(revision), requestId };
    }

    it('forwards computed bounds that answer a server request', async () => {
        const { proxy, dispatcher } = setup();
        const request = requestBounds(3, 'server_1');
        proxy.receive(request);
        await flush();
        expect(dispatcher.actions).to.deep.equal([request]);
        const response = ComputedBoundsAction.create(bounds, { requestId: 'server_1', revision: 3 });
        dispatcher.dispatch(response);
        await flush();
        expect(proxy.sent.map(m => m.action)).to.deep.equal([response]);
    });

    it('forwards the response to a server request regardless of its kind', async () => {
        const { proxy, dispatcher } = setup();
        proxy.receive(<RequestAction<ResponseAction>>{ kind: 'customRequest', requestId: 'server_1' });
        await flush();
        const response: ResponseAction = { kind: 'customResponse', responseId: 'server_1' };
        dispatcher.dispatch(response);
        await flush();
        expect(proxy.sent.map(m => m.action)).to.deep.equal([response]);
    });

    it('answers a failed server request with a reject action', async () => {
        const { proxy, dispatcher } = setup();
        proxy.receive(<RequestAction<ResponseAction>>{ kind: 'customRequest', requestId: 'server_1' });
        await flush();
        dispatcher.requests.get('server_1')?.reject(new Error('Missing handler'));
        await flush();
        expect(proxy.sent.map(m => m.action)).to.deep.equal([
            RejectAction.create({ message: 'Missing handler', requestId: 'server_1' })
        ]);
    });

    it('sends only microLayoutOnModelUpdate with the model request options', () => {
        const { proxy } = setup();
        proxy.handle(RequestModelAction.create());
        expect(proxy.sent).to.have.lengthOf(1);
        expect((proxy.sent[0].action as RequestModelAction).options).to.deep.equal({ microLayoutOnModelUpdate: true });
    });

    function flush(): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, 0));
    }

    function newRoot(revision: number): SModelRoot {
        return { type: 'root', id: 'ROOT', revision };
    }

    it('measures a model received from the server before dispatching it', async () => {
        const { proxy, dispatcher } = setup();
        proxy.receive(SetModelAction.create(newRoot(1), 'req1'));
        await flush();
        expect(dispatcher.actions.map(a => a.kind)).to.deep.equal([RequestBoundsAction.KIND]);
        const request = dispatcher.actions[0] as RequestBoundsAction;
        dispatcher.dispatch(ComputedBoundsAction.create(bounds, { requestId: request.requestId, revision: 1 }));
        await flush();
        expect(dispatcher.actions).to.have.lengthOf(2);
        const setModel = dispatcher.actions[1] as SetModelAction;
        expect(setModel.kind).to.equal(SetModelAction.KIND);
        // the response to the model request is kept, so the pending request is resolved
        expect(setModel.responseId).to.equal('req1');
        expect(setModel.newRoot).to.deep.include({ size: { width: 100, height: 100 } });
        // the server did not request the bounds, so it does not receive them
        expect(proxy.sent).to.have.lengthOf(0);
    });

    it('does not measure a model whose bounds were already forwarded to the server', async () => {
        const { proxy, dispatcher } = setup();
        proxy.receive(requestBounds(3, 'server_1'));
        await flush();
        dispatcher.dispatch(ComputedBoundsAction.create(bounds, { requestId: 'server_1', revision: 3 }));
        await flush();
        proxy.receive(SetModelAction.create(newRoot(3)));
        await flush();
        expect(dispatcher.actions.map(a => a.kind)).to.deep.equal([RequestBoundsAction.KIND, SetModelAction.KIND]);
    });

    it('does not measure a received model without microLayoutOnModelUpdate', async () => {
        const { proxy, dispatcher } = setup({ microLayoutOnModelUpdate: false });
        proxy.receive(SetModelAction.create(newRoot(1)));
        await flush();
        expect(dispatcher.actions.map(a => a.kind)).to.deep.equal([SetModelAction.KIND]);
    });

    it('keeps the order of received actions while a model is measured', async () => {
        const { proxy, dispatcher } = setup();
        proxy.receive(SetModelAction.create(newRoot(1)));
        proxy.receive({ kind: 'foo' });
        await flush();
        expect(dispatcher.actions.map(a => a.kind)).to.deep.equal([RequestBoundsAction.KIND]);
        const request = dispatcher.actions[0] as RequestBoundsAction;
        dispatcher.dispatch(ComputedBoundsAction.create(bounds, { requestId: request.requestId, revision: 1 }));
        await flush();
        expect(dispatcher.actions.map(a => a.kind)).to.deep.equal([RequestBoundsAction.KIND, SetModelAction.KIND, 'foo']);
    });
});
