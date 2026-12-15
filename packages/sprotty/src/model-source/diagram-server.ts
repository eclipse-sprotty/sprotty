/********************************************************************************
 * Copyright (c) 2017-2021 TypeFox and others.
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

import fileSaver from 'file-saver';
import { inject, injectable, injectFromBase } from 'inversify';
import {
    Action,
    ActionMessage,
    CollapseExpandAction, CollapseExpandAllAction,
    ComputedBoundsAction,
    ExportSvgAction,
    isActionMessage,
    isRequestAction,
    OpenAction,
    RejectAction,
    RequestAction,
    RequestBoundsAction,
    RequestModelAction, RequestPopupModelAction,
    ResponseAction,
    SetModelAction,
    SModelRoot,
    UpdateModelAction
} from 'sprotty-protocol';
import { ActionHandlerRegistry } from '../base/actions/action-handler.js';
import { ICommand } from '../base/commands/command.js';
import { SetModelCommand } from '../base/features/set-model.js';
import { TYPES } from '../base/types.js';
import { UpdateModelCommand } from '../features/update/update-model.js';
import { ILogger } from '../utils/logging.js';
import { ModelSource } from './model-source.js';

/**
 * Sent by the external server when to signal a state change.
 */
export class ServerStatusAction {
    static KIND = 'serverStatus';
    kind = ServerStatusAction.KIND;
    severity: string;
    message: string;
}

const receivedFromServerProperty = '__receivedFromServer';

/**
 * A ModelSource that communicates with an external model provider, e.g.
 * a model editor.
 *
 * This class defines which actions are sent to and received from the
 * external model source.
 */
@injectable()
@injectFromBase()
export abstract class DiagramServerProxy extends ModelSource {

    @inject(TYPES.ILogger) protected logger: ILogger;

    clientId: string;

    protected currentRoot: SModelRoot = {
        type: 'NONE',
        id: 'ROOT'
    };

    /**
     * Revision of the last model whose computed bounds were sent to the server in response to its
     * request. A model received with this revision has already been measured, so it is shown without
     * measuring it again.
     */
    protected lastForwardedBoundsRevision?: number;

    /**
     * Bounds computations of received models, chained so that actions received from the server are
     * dispatched in the order they were received.
     */
    protected boundsComputations: Promise<unknown> = Promise.resolve();

    override get model(): SModelRoot {
        return this.currentRoot;
    }

    override initialize(registry: ActionHandlerRegistry): void {
        super.initialize(registry);

        // Register actions to be sent to the remote server
        registry.register(RequestPopupModelAction.KIND, this);
        registry.register(CollapseExpandAction.KIND, this);
        registry.register(CollapseExpandAllAction.KIND, this);
        registry.register(OpenAction.KIND, this);
        registry.register(ServerStatusAction.KIND, this);

        if (!this.clientId) {
            this.clientId = this.viewerOptions.baseDiv;
        }
    }

    handle(action: Action): void | ICommand | Action {
        const forwardToServer = this.handleLocally(action);
        if (forwardToServer) {
            this.forwardToServer(action);
        }
    }

    protected forwardToServer(action: Action): void {
        const message: ActionMessage = {
            clientId: this.clientId,
            action: action
        };
        this.logger.log(this, 'sending', message);
        this.sendMessage(message);
    }

    /**
     * Send a message to the remote diagram server.
     */
    protected abstract sendMessage(message: ActionMessage): void;

    /**
     * Called when a message is received from the remote diagram server.
     */
    protected messageReceived(data: any): void {
        const object = typeof (data) === 'string' ? JSON.parse(data) : data;
        if (isActionMessage(object) && object.action) {
            if (!object.clientId || object.clientId === this.clientId) {
                (object.action as any)[receivedFromServerProperty] = true;
                this.logger.log(this, 'receiving', object);
                this.dispatchReceivedAction(object.action).then(() => {
                    this.storeNewModel(object.action);
                });
            }
        } else {
            this.logger.error(this, 'received data is not an action message', object);
        }
    }

    /**
     * Dispatch an action received from the server. If it carries a model that needs to be measured
     * (see `getModelToMeasure`), the bounds are computed in a hidden rendering first. If it is a request,
     * the response is sent to the server (see `answerServerRequest`). Actions are dispatched in the
     * order they were received, even when an earlier one is still being measured.
     */
    protected dispatchReceivedAction(action: Action): Promise<void> {
        const newRoot = this.getModelToMeasure(action);
        if (newRoot) {
            this.boundsComputations = this.boundsComputations
                .then(() => this.computeBounds(newRoot))
                .catch(error => this.logger.error(this, 'Failed to compute bounds', error));
        }
        return this.boundsComputations.then(() => {
            if (isRequestAction(action) && action.requestId) {
                this.answerServerRequest(action);
                return undefined;
            }
            if (action.kind === RequestBoundsAction.KIND) {
                // Without a `requestId` nobody waits for the computed bounds, so the model is never shown.
                this.logger.error(this, 'Received a RequestBoundsAction without requestId, so the computed bounds'
                    + ' are discarded. A server must send it as a request to get the bounds as the response.', action);
            }
            return this.actionDispatcher.dispatch(action);
        });
    }

    /**
     * Answer a request received from the server. The request is dispatched like a request of the client,
     * so its response is not passed to the registered action handlers, but sent to the server. This
     * does not depend on the kind of the response. A request that fails, e.g. because no handler is
     * registered for it, is answered with a `RejectAction`.
     */
    protected answerServerRequest(request: RequestAction<ResponseAction>): void {
        this.actionDispatcher.request(request).then(
            response => {
                if (response.kind === ComputedBoundsAction.KIND) {
                    this.lastForwardedBoundsRevision = (response as ComputedBoundsAction).revision;
                }
                this.forwardToServer(response);
            },
            error => this.forwardToServer(RejectAction.create({
                message: error instanceof Error ? error.message : String(error),
                requestId: request.requestId
            }))
        ).catch(error => this.logger.error(this, 'Failed to answer a request of the server', error));
    }

    /**
     * Return the model carried by the given action if it needs to be measured: `microLayoutOnModelUpdate`
     * is set and the server has not requested the bounds of this model before (in which case its revision
     * is the one of the last computed bounds sent to the server).
     */
    protected getModelToMeasure(action: Action): SModelRoot | undefined {
        if (!this.viewerOptions.microLayoutOnModelUpdate
            || (action.kind !== SetModelAction.KIND && action.kind !== UpdateModelAction.KIND)) {
            return undefined;
        }
        const newRoot = (action as SetModelAction | UpdateModelAction).newRoot;
        if (newRoot && (newRoot.revision === undefined || newRoot.revision !== this.lastForwardedBoundsRevision)) {
            return newRoot;
        }
        return undefined;
    }

    /**
     * Check whether the given action should be handled locally. Returns true if the action should
     * still be sent to the server, and false if it's only handled locally.
     */
    protected handleLocally(action: Action): boolean {
        switch (action.kind) {
            case RequestModelAction.KIND:
                return this.handleRequestModel(action as RequestModelAction);
            case ExportSvgAction.KIND:
                return this.handleExportSvgAction(action as ExportSvgAction);
            case ServerStatusAction.KIND:
                return this.handleServerStateAction(action as ServerStatusAction);
        }
        return !(action as any)[receivedFromServerProperty];
    }

    /**
     * Put the new model contained in the given action into the model storage, if there is any.
     */
    protected storeNewModel(action: Action): void {
        if (action.kind === SetModelCommand.KIND || action.kind === UpdateModelCommand.KIND) {
            const newRoot = (action as any).newRoot;
            if (newRoot) {
                this.currentRoot = newRoot as SModelRoot;
            }
        }
    }

    protected handleRequestModel(action: RequestModelAction): boolean {
        const newOptions = {
            microLayoutOnModelUpdate: this.viewerOptions.microLayoutOnModelUpdate,
            ...action.options
        };
        const newAction = {
            ...action,
            options: newOptions
        };
        this.forwardToServer(newAction);
        return false;
    }

    protected handleExportSvgAction(action: ExportSvgAction): boolean {
        const blob = new Blob([action.svg], { type: 'text/plain;charset=utf-8' });
        fileSaver.saveAs(blob, 'diagram.svg');
        return false;
    }

    protected handleServerStateAction(action: ServerStatusAction): boolean {
        return false;
    }

    commitModel(newRoot: SModelRoot): Promise<SModelRoot> | SModelRoot {
        const previousRoot = this.currentRoot;
        this.currentRoot = newRoot;
        return previousRoot;
    }
}
