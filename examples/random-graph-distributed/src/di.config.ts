/********************************************************************************
 * Copyright (c) 2017-2023 TypeFox and others.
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

import { Container, ContainerModule } from 'inversify';
import {
    TYPES, configureViewerOptions, SGraphView, SLabelView, ConsoleLogger, LogLevel,
    loadDefaultModules, SNodeImpl, SEdgeImpl, SLabelImpl, configureModelElement,
    SGraphImpl, RectangularNodeView, PolylineEdgeView, WebSocketDiagramServerProxy
} from 'sprotty';

export default (containerId: string) => {
    require('sprotty/css/sprotty.css');
    require('../css/diagram.css');

    const randomGraphModule = new ContainerModule((bind, unbind, isBound, rebind) => {
        bind(TYPES.ModelSource).to(WebSocketDiagramServerProxy).inSingletonScope();
        rebind(TYPES.ILogger).to(ConsoleLogger).inSingletonScope();
        rebind(TYPES.LogLevel).toConstantValue(LogLevel.log);

        const context = { bind, unbind, isBound, rebind };
        configureModelElement(container, 'graph', SGraphImpl, SGraphView);
        configureModelElement(container, 'node', SNodeImpl, RectangularNodeView);
        configureModelElement(container, 'edge', SEdgeImpl, PolylineEdgeView);
        configureModelElement(container, 'label', SLabelImpl, SLabelView);

        configureViewerOptions(context, {
            microLayoutOnModelUpdate: false,
            // Deprecated, but required with 1.x servers: the layout engine runs on the server
            needsServerLayout: true,
            baseDiv: containerId
        });
    });

    const container = new Container();
    loadDefaultModules(container);
    container.load(randomGraphModule);
    return container;
};
