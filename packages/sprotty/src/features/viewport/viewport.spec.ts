/********************************************************************************
 * Copyright (c) 2017-2018 TypeFox and others.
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

import { Container } from 'inversify';
import { SetViewportAction, Viewport, almostEquals } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import { AnimationFrameSyncer } from '../../base/animations/animation-frame-syncer.js';
import { CommandExecutionContext } from '../../base/commands/command.js';
import defaultModule from '../../base/di.config.js';
import { IModelFactory } from '../../base/model/smodel-factory.js';
import { registerModelElement } from '../../base/model/smodel-utils.js';
import { TYPES } from '../../base/types.js';
import { SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import { ConsoleLogger, ILogger, LogLevel } from '../../utils/logging.js';
import { ViewportRootElementImpl } from './viewport-root.js';
import { SetViewportCommand, ViewportAnimation } from './viewport.js';

describe('BoundsAwareViewportCommand', () => {
    const container = new Container();
    container.load(defaultModule);

    registerModelElement(container, 'graph', SGraphImpl);
    registerModelElement(container, 'node', SNodeImpl);

    const graphFactory = container.get<IModelFactory>(TYPES.IModelFactory);

    const viewportData: Viewport = { scroll: { x: 0, y: 0 }, zoom: 1 };
    const viewport: ViewportRootElementImpl = graphFactory.createRoot({ id: 'viewport1', type: 'graph', children: [] }) as ViewportRootElementImpl;
    viewport.zoom = viewportData.zoom;
    viewport.scroll = viewportData.scroll;

    const newViewportData: Viewport = { scroll: { x: 100, y: 100 }, zoom: 10 };

    const viewportAction = SetViewportAction.create(viewport.id, newViewportData, { animate: false });
    const cmd = new SetViewportCommand(viewportAction);
    (cmd as any).viewerOptions = container.get(TYPES.ViewerOptions);

    const context: CommandExecutionContext = {
        root: viewport,
        modelFactory: graphFactory,
        duration: 0,
        modelChanged: undefined!,
        logger: new ConsoleLogger(),
        syncer: new AnimationFrameSyncer()
    };

    it('execute() works as expected', () => {
        cmd.execute(context);
        expect(almostEquals(viewport.zoom, newViewportData.zoom)).to.be.true;
        expect(viewport.scroll).deep.equals(newViewportData.scroll);
    });

    it('undo() works as expected', () => {
        cmd.undo(context);
        expect(almostEquals(viewport.zoom, viewportData.zoom)).to.be.true;
        expect(viewport.scroll).deep.equals(viewportData.scroll);
    });

    it('redo() works as expected', () => {
        cmd.redo(context);
        expect(almostEquals(viewport.zoom, newViewportData.zoom)).to.be.true;
        expect(viewport.scroll).deep.equals(newViewportData.scroll);
    });

});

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

describe('Viewport changes with non-finite values', () => {
    const container = new Container();
    container.load(defaultModule);
    registerModelElement(container, 'graph', SGraphImpl);
    const modelFactory = container.get<IModelFactory>(TYPES.IModelFactory);

    function createContext(viewport: Viewport): CommandExecutionContext & { logger: RecordingLogger } {
        const root = modelFactory.createRoot({ id: 'graph', type: 'graph', children: [] }) as ViewportRootElementImpl;
        root.scroll = viewport.scroll;
        root.zoom = viewport.zoom;
        return {
            root,
            modelFactory,
            duration: 0,
            modelChanged: undefined!,
            logger: new RecordingLogger(),
            syncer: new AnimationFrameSyncer()
        };
    }

    const validViewport: Viewport = { scroll: { x: 10, y: 20 }, zoom: 2 };
    const invalidViewports: Viewport[] = [
        { scroll: { x: NaN, y: 0 }, zoom: 1 },
        { scroll: { x: 0, y: 0 }, zoom: NaN }
    ];

    for (const invalid of invalidViewports) {
        it(`SetViewportCommand ignores ${JSON.stringify(invalid, (k, v) => Number.isNaN(v) ? 'NaN' : v)} and warns`, () => {
            const context = createContext(validViewport);
            const cmd = new SetViewportCommand(SetViewportAction.create('graph', invalid, { animate: false }));
            (cmd as any).viewerOptions = container.get(TYPES.ViewerOptions);
            const root = context.root as ViewportRootElementImpl;

            cmd.execute(context);
            expect(root.scroll).toEqual(validViewport.scroll);
            expect(root.zoom).toBe(validViewport.zoom);
            expect(context.logger.warnings).toHaveLength(1);

            cmd.undo(context);
            cmd.redo(context);
            expect(root.scroll).toEqual(validViewport.scroll);
            expect(root.zoom).toBe(validViewport.zoom);
        });
    }

    // Like CommandStack: execute the new command, then merge it into the previous one
    function executeAndMerge(context: CommandExecutionContext, first: Viewport, second: Viewport): SetViewportCommand {
        const [cmd1, cmd2] = [first, second].map(viewport => {
            const cmd = new SetViewportCommand(SetViewportAction.create('graph', viewport, { animate: false }));
            (cmd as any).viewerOptions = container.get(TYPES.ViewerOptions);
            return cmd;
        });
        cmd1.execute(context);
        cmd2.execute(context);
        expect(cmd1.merge(cmd2, context)).toBe(true);
        return cmd1;
    }

    const initialViewport: Viewport = { scroll: { x: 0, y: 0 }, zoom: 1 };

    for (const [label, first, second] of [
        ['an ignored change into a valid one', validViewport, invalidViewports[0]],
        ['a valid change into an ignored one', invalidViewports[0], validViewport]
    ] as const) {
        it(`SetViewportCommand merging ${label} keeps the valid change, and undo restores the initial viewport`, () => {
            const context = createContext(initialViewport);
            const root = context.root as ViewportRootElementImpl;
            const merged = executeAndMerge(context, first, second);
            expect({ scroll: root.scroll, zoom: root.zoom }).toEqual(validViewport);

            merged.undo(context);
            expect({ scroll: root.scroll, zoom: root.zoom }).toEqual(initialViewport);
            merged.redo(context);
            expect({ scroll: root.scroll, zoom: root.zoom }).toEqual(validViewport);
        });
    }

    it('ViewportAnimation from a non-finite viewport applies the new viewport right away', () => {
        const brokenViewport: Viewport = { scroll: { x: NaN, y: -100_000 }, zoom: 0.01 };
        const context = createContext(brokenViewport);
        const root = context.root as ViewportRootElementImpl;
        const animation = new ViewportAnimation(root, brokenViewport, validViewport, context);

        for (const t of [0, 0.5, 1]) {
            animation.tween(t, context);
            expect(root.scroll).toEqual(validViewport.scroll);
            expect(root.zoom).toBe(validViewport.zoom);
        }
    });
});
