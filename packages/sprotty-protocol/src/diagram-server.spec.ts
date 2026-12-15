/********************************************************************************
 * Copyright (c) 2021 TypeFox and others.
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

import { expect, describe, it } from 'vitest';
import {
    Action, ComputedBoundsAction, RejectAction, RequestBoundsAction, RequestModelAction, SetModelAction, UpdateModelAction
} from './actions.js';
import { DiagramServer } from './diagram-server.js';
import { BoundsAware, SModelRoot } from './model.js';
import { ServerActionHandler, ServerActionHandlerRegistry } from './action-handler.js';

declare function setImmediate(callback: () => void): void;

async function condition(cb: () => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
        let attempts = 0;
        const next = () => {
            if (cb()) {
                resolve();
            } else if (attempts++ > 10) {
                reject();
            } else {
                setImmediate(next);
            }
        };
        next();
    });
}

describe('DiagramServer', () => {
    function createServer(withLayoutEngine = true): {
        server: DiagramServer,
        actionHandlerRegistry: ServerActionHandlerRegistry,
        dispatched: Action[]
    } {
        const dispatched: Action[] = [];
        const actionHandlerRegistry = new ServerActionHandlerRegistry();
        const server = new DiagramServer(
            async a => {
                dispatched.push(a);
            }, {
            DiagramGenerator: {
                generate: () => {
                    return {
                        type: 'root',
                        id: 'root',
                    };
                }
            },
            ModelLayoutEngine: withLayoutEngine ? {
                layout: model => {
                    (model as SModelRoot & BoundsAware).position = { x: 10, y: 10 };
                    return model;
                }
            } : undefined,
            ServerActionHandlerRegistry: actionHandlerRegistry
        });
        return { server, actionHandlerRegistry, dispatched };
    }

    it('sets the model without client layout or layout engine', async () => {
        const { server, dispatched } = createServer(false);
        await server.accept(<RequestModelAction>{
            kind: RequestModelAction.KIND,
            options: {
                microLayoutOnModelUpdate: false
            },
            requestId: 'req1'
        });
        expect(dispatched).to.have.lengthOf(1);
        expect(dispatched[0]).to.deep.equal({
            kind: SetModelAction.KIND,
            newRoot: {
                type: 'root',
                id: 'root',
                revision: 1
            },
            responseId: 'req1'
        });
    });

    it('sets the model with layout engine, but without client layout', async () => {
        const { server, dispatched } = createServer(true);
        await server.accept(<RequestModelAction>{
            kind: RequestModelAction.KIND,
            options: {
                microLayoutOnModelUpdate: false
            },
            requestId: 'req1'
        });
        expect(dispatched).to.have.lengthOf(1);
        expect(dispatched[0]).to.deep.equal({
            kind: SetModelAction.KIND,
            newRoot: {
                type: 'root',
                id: 'root',
                revision: 1,
                position: { x: 10, y: 10 }
            },
            responseId: 'req1'
        });
    });

    it('sets the model with client layout, but without layout engine', async () => {
        const { server, dispatched } = createServer(false);
        await server.accept(<RequestModelAction>{
            kind: RequestModelAction.KIND,
            options: {
                microLayoutOnModelUpdate: true
            },
            requestId: 'req1'
        });
        expect(dispatched).to.have.lengthOf(1);
        expect(dispatched[0]).to.deep.equal({
            kind: SetModelAction.KIND,
            newRoot: {
                type: 'root',
                id: 'root',
                revision: 1
            },
            responseId: 'req1'
        });
    });

    it('requests bounds with client layout and layout engine, then processes the bounds', async () => {
        const { server, dispatched } = createServer(true);
        server.accept(<RequestModelAction>{
            kind: RequestModelAction.KIND,
            options: {
                microLayoutOnModelUpdate: true
            },
            requestId: 'req1'
        });
        await condition(() => dispatched.length > 0);
        expect(dispatched).to.have.lengthOf(1);
        expect(dispatched[0].kind).to.equal(RequestBoundsAction.KIND);
        await server.accept(<ComputedBoundsAction>{
            kind: ComputedBoundsAction.KIND,
            bounds: [
                {
                    elementId: 'root',
                    newSize: { width: 100, height: 100 }
                }
            ],
            revision: (dispatched[0] as RequestBoundsAction).newRoot.revision,
            responseId: (dispatched[0] as RequestBoundsAction).requestId
        });
        await condition(() => dispatched.length > 1);
        expect(dispatched).to.have.lengthOf(2);
        expect(dispatched[1]).to.deep.equal({
            kind: SetModelAction.KIND,
            newRoot: {
                type: 'root',
                id: 'root',
                revision: 1,
                position: { x: 10, y: 10 },
                size: { width: 100, height: 100 }
            },
            responseId: 'req1'
        });
    });

    /**
     * Creates a server whose layout engine finishes a layout only when the corresponding entry of
     * `finishLayout` is called. The engine returns a copy of the model without a revision.
     */
    function createServerWithPendingLayouts(): {
        server: DiagramServer,
        dispatched: Action[],
        finishLayout: Array<() => void>
    } {
        const dispatched: Action[] = [];
        const finishLayout: Array<() => void> = [];
        const server = new DiagramServer(
            async a => {
                dispatched.push(a);
            }, {
            DiagramGenerator: {
                generate: () => ({ type: 'root', id: 'root' })
            },
            ModelLayoutEngine: {
                layout: model => new Promise<SModelRoot>(resolve => {
                    finishLayout.push(() => resolve({ ...model, revision: undefined }));
                })
            }
        });
        return { server, dispatched, finishLayout };
    }

    function requestModel(requestId: string): RequestModelAction {
        return { kind: RequestModelAction.KIND, options: { microLayoutOnModelUpdate: false }, requestId };
    }

    it('does not send a model that was replaced while the layout engine was running', async () => {
        const { server, dispatched, finishLayout } = createServerWithPendingLayouts();
        server.accept(requestModel(''));
        await condition(() => finishLayout.length === 1);
        const replaced = server.updateModel({ type: 'root', id: 'root' });
        const current = server.updateModel({ type: 'root', id: 'root' });
        finishLayout.forEach(finish => finish());
        await Promise.all([replaced, current]);
        expect(dispatched.map(a => [a.kind, (a as SetModelAction).newRoot.revision])).to.deep.equal([
            [SetModelAction.KIND, 3]
        ]);
    });

    it('answers a model request even if its model was replaced while the layout engine was running', async () => {
        const { server, dispatched, finishLayout } = createServerWithPendingLayouts();
        server.accept(requestModel('req1'));
        await condition(() => finishLayout.length === 1);
        const current = server.updateModel({ type: 'root', id: 'root' });
        finishLayout[0]();
        await condition(() => dispatched.length === 1);
        finishLayout[1]();
        await current;
        expect(dispatched.map(a => [a.kind, (a as SetModelAction).newRoot.revision])).to.deep.equal([
            [SetModelAction.KIND, 1],
            [UpdateModelAction.KIND, 2]
        ]);
        expect((dispatched[0] as SetModelAction).responseId).to.equal('req1');
    });

    it('rejects a model request instead of sending its model after a newer one', async () => {
        const { server, dispatched, finishLayout } = createServerWithPendingLayouts();
        server.accept(requestModel('req1'));
        await condition(() => finishLayout.length === 1);
        const current = server.updateModel({ type: 'root', id: 'root' });
        // the layout of the newer model finishes first
        finishLayout[1]();
        await current;
        finishLayout[0]();
        await condition(() => dispatched.length === 2);
        expect(dispatched.map(a => a.kind)).to.deep.equal([SetModelAction.KIND, RejectAction.KIND]);
        expect((dispatched[0] as SetModelAction).newRoot.revision).to.equal(2);
        expect((dispatched[1] as RejectAction).responseId).to.equal('req1');
    });

    it('keeps the revision of a model that the layout engine returns as a new object', async () => {
        const { server, dispatched, finishLayout } = createServerWithPendingLayouts();
        server.accept(requestModel(''));
        await condition(() => finishLayout.length === 1);
        finishLayout[0]();
        await condition(() => dispatched.length === 1);
        expect((dispatched[0] as SetModelAction).newRoot.revision).to.equal(1);
    });

    it('calls a registered action handler', async () => {
        const { server, actionHandlerRegistry, dispatched } = createServer();
        actionHandlerRegistry.onAction('foo', (_, state, serverHandler) => {
            state.revision = -7;
            serverHandler.dispatch({ kind: 'bar' });
            return Promise.resolve();
        });
        await server.accept({ kind: 'foo' });
        expect((server as any).state.revision).to.equal(-7);
        expect(dispatched).to.have.lengthOf(1);
        expect(dispatched[0]).to.deep.equal({ kind: 'bar' });
    });

    it('does not call an unregistered action handler', async () => {
        const { server, actionHandlerRegistry, dispatched } = createServer();
        const handler: ServerActionHandler = (_, state, serverHandler) => {
            state.revision = -7;
            serverHandler.dispatch({ kind: 'bar' });
            return Promise.resolve();
        };
        actionHandlerRegistry.onAction('foo', handler);
        actionHandlerRegistry.removeActionHandler('foo', handler);
        await server.accept({ kind: 'foo' });
        expect((server as any).state.revision).to.equal(0);
        expect(dispatched).to.have.lengthOf(0);
    });
});
