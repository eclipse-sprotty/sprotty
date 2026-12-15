/********************************************************************************
 * Copyright (c) 2017-2026 TypeFox and others.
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

import { ContainerModule, injectable, injectFromBase } from 'inversify';
import {
    SCompartmentView, SLabelView, TYPES, LogLevel, HtmlRootView, PreRenderedView, SvgExporter,
    PreRenderedElementImpl, HtmlRootImpl, createSprottyDiagram
} from 'sprotty';
import { ProcessorView, CoreView, CrossbarView, ChannelView, SimpleCoreView } from './views.js';
import { Channel, Core, Crossbar, Processor } from './chipmodel.js';

@injectFromBase()
@injectable()
class FilteringSvgExporter extends SvgExporter {
    isExported(styleSheet: CSSStyleSheet): boolean {
        return styleSheet.href !== null && (
            styleSheet.href.endsWith('diagram.css')
            || styleSheet.href.endsWith('sprotty.css')
            || styleSheet.href.endsWith('page.css')
        );
    }
}

export default () => {
    require('sprotty/css/sprotty.css');
    require('../css/diagram.css');

    const multicoreModule = new ContainerModule(({ rebind }) => {
        rebind(TYPES.SvgExporter).to(FilteringSvgExporter).inSingletonScope();
    });

    return createSprottyDiagram({
        viewerOptions: {
            baseDiv: 'sprotty-cores',
            hiddenDiv: 'sprotty-hidden-cores',
            popupDiv: 'sprotty-popup-cores'
        },
        logLevel: LogLevel.log,
        modules: [multicoreModule],
        elements: {
            'processor': { model: Processor, view: ProcessorView },
            'core': { model: Core, view: CoreView },
            'simplecore': { model: Core, view: SimpleCoreView },
            'crossbar': { model: Crossbar, view: CrossbarView },
            'channel': { model: Channel, view: ChannelView },
            'label:heading': { view: SLabelView },
            'label:info': { view: SLabelView },
            'comp': { view: SCompartmentView },
            'html': { model: HtmlRootImpl, view: HtmlRootView },
            'pre-rendered': { model: PreRenderedElementImpl, view: PreRenderedView }
        }
    });
};
