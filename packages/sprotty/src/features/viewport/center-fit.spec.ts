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

import { Container } from 'inversify';
import { Bounds, CenterAction, FitToScreenAction, Viewport } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import { AnimationFrameSyncer } from '../../base/animations/animation-frame-syncer.js';
import { CommandExecutionContext } from '../../base/commands/command.js';
import defaultModule from '../../base/di.config.js';
import { IModelFactory } from '../../base/model/smodel-factory.js';
import { registerModelElement } from '../../base/model/smodel-utils.js';
import { TYPES } from '../../base/types.js';
import { SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import { ILogger, LogLevel } from '../../utils/logging.js';
import { CenterCommand, FitToScreenCommand } from './center-fit.js';
import { ViewportRootElementImpl } from './viewport-root.js';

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

describe('FitToScreenCommand and CenterCommand', () => {
    const container = new Container();
    container.load(defaultModule);
    registerModelElement(container, 'graph', SGraphImpl);
    registerModelElement(container, 'node', SNodeImpl);
    const modelFactory = container.get<IModelFactory>(TYPES.IModelFactory);

    function createContext(canvasBounds: Bounds): CommandExecutionContext & { logger: RecordingLogger } {
        const root = modelFactory.createRoot({
            id: 'graph',
            type: 'graph',
            children: [
                { id: 'node', type: 'node', position: { x: 0, y: 0 }, size: { width: 400, height: 300 } } as any
            ]
        }) as ViewportRootElementImpl;
        root.canvasBounds = canvasBounds;
        return {
            root,
            modelFactory,
            duration: 0,
            modelChanged: undefined!,
            logger: new RecordingLogger(),
            syncer: new AnimationFrameSyncer()
        };
    }

    function fit(context: CommandExecutionContext): void {
        const command = new FitToScreenCommand(FitToScreenAction.create([], { animate: false }));
        (command as any).viewerOptions = container.get(TYPES.ViewerOptions);
        command.execute(context);
    }

    function center(context: CommandExecutionContext): void {
        const command = new CenterCommand(CenterAction.create([], { animate: false }));
        (command as any).viewerOptions = container.get(TYPES.ViewerOptions);
        command.execute(context);
    }

    it('fits the diagram into a canvas with a non-zero size', () => {
        const context = createContext({ x: 0, y: 0, width: 800, height: 600 });
        fit(context);
        const root = context.root as ViewportRootElementImpl;
        expect(root.zoom).toBe(2);
        expect(root.scroll).toEqual({ x: 0, y: 0 });
        expect(context.logger.warnings).toEqual([]);
    });

    for (const [width, height] of [[0, 600], [800, 0], [0, 0]]) {
        it(`leaves the viewport unchanged and warns on a ${width}x${height} canvas`, () => {
            const context = createContext({ x: 0, y: 0, width, height });
            fit(context);
            const root = context.root as ViewportRootElementImpl;
            expect(root.zoom).toBe(1);
            expect(root.scroll).toEqual({ x: 0, y: 0 });
            expect(context.logger.warnings).toHaveLength(1);
        });
    }

    it('skips an animated fit on a zero-size canvas without starting an animation', () => {
        const context = createContext({ x: 0, y: 0, width: 0, height: 600 });
        const command = new FitToScreenCommand(FitToScreenAction.create([], { animate: true }));
        (command as any).viewerOptions = container.get(TYPES.ViewerOptions);
        expect(command.execute(context)).toBe(context.root);
        const root = context.root as ViewportRootElementImpl;
        expect(root.zoom).toBe(1);
        expect(root.scroll).toEqual({ x: 0, y: 0 });
        expect(context.logger.warnings).toHaveLength(1);
    });

    it('ignores a non-finite viewport computed by a subclass', () => {
        // inject-from-base: exempt — constructed with `new` in this test, never resolved by a container
        class NaNFitCommand extends FitToScreenCommand {
            override getNewViewport(): Viewport {
                return { scroll: { x: NaN, y: 0 }, zoom: 1 };
            }
        }
        const context = createContext({ x: 0, y: 0, width: 800, height: 600 });
        const command = new NaNFitCommand(FitToScreenAction.create([], { animate: false }));
        (command as any).viewerOptions = container.get(TYPES.ViewerOptions);
        command.execute(context);
        const root = context.root as ViewportRootElementImpl;
        expect(root.zoom).toBe(1);
        expect(root.scroll).toEqual({ x: 0, y: 0 });
    });

    it('still centers on a canvas with zero width', () => {
        const context = createContext({ x: 0, y: 0, width: 0, height: 600 });
        center(context);
        const root = context.root as ViewportRootElementImpl;
        expect(root.zoom).toBe(1);
        expect(root.scroll).toEqual({ x: 200, y: -150 });
    });
});
