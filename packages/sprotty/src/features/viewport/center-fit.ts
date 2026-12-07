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

import { inject, injectable, injectFromBase, unmanaged } from 'inversify';
import { Action, almostEquals, Bounds, CenterAction, Dimension, FitToScreenAction, Viewport } from 'sprotty-protocol';
import { Command, CommandExecutionContext, CommandReturn } from '../../base/commands/command.js';
import { SChildElementImpl, SModelElementImpl, SModelRootImpl } from '../../base/model/smodel.js';
import { TYPES } from '../../base/types.js';
import { KeyListener } from '../../base/views/key-tool.js';
import { ViewerOptions } from '../../base/views/viewer-options.js';
import { matchesKeystroke } from '../../utils/keyboard.js';
import { isBoundsAware } from '../bounds/model.js';
import { isSelectable } from '../select/model.js';
import { isValidViewport, isViewport, limitViewport } from './model.js';
import { ViewportAnimation } from './viewport.js';

@injectable()
export abstract class BoundsAwareViewportCommand extends Command {

    @inject(TYPES.ViewerOptions) protected viewerOptions: ViewerOptions;
    oldViewport: Viewport;
    newViewport?: Viewport;

    constructor(@unmanaged() protected readonly animate: boolean) {
        super();
    }

    protected initialize(model: SModelRootImpl): void {
        if (!isViewport(model)) {
            return;
        }
        this.oldViewport = {
            scroll: model.scroll,
            zoom: model.zoom
        };
        const allBounds: Bounds[] = [];
        this.getElementIds().forEach(id => {
            const element = model.index.getById(id);
            if (element && isBoundsAware(element)) {
                allBounds.push(this.boundsInViewport(element, element.bounds, model));
            }
        });
        if (allBounds.length === 0) {
            model.index.all().forEach(element => {
                if (isSelectable(element) && element.selected && isBoundsAware(element)) {
                    allBounds.push(this.boundsInViewport(element, element.bounds, model));
                }
            });
        }
        if (allBounds.length === 0) {
            model.index.all().forEach(element => {
                if (isBoundsAware(element)) {
                    allBounds.push(this.boundsInViewport(element, element.bounds, model));
                }
            });
        }
        if (allBounds.length !== 0) {
            const bounds = allBounds.reduce((b0, b1) => Bounds.combine(b0, b1));
            if (Dimension.isValid(bounds)) {
                const newViewport = this.getNewViewport(bounds, model);
                if (newViewport) {
                    const { zoomLimits, horizontalScrollLimits, verticalScrollLimits } = this.viewerOptions;
                    const limitedViewport = limitViewport(newViewport, model.canvasBounds, horizontalScrollLimits, verticalScrollLimits, zoomLimits);
                    if (isValidViewport(limitedViewport)) {
                        this.newViewport = limitedViewport;
                    }
                }
            }
        }
    }

    protected boundsInViewport(element: SModelElementImpl, bounds: Bounds, viewport: SModelRootImpl & Viewport): Bounds {
        if (element instanceof SChildElementImpl && element.parent !== viewport)
            return this.boundsInViewport(element.parent, element.parent.localToParent(bounds) as Bounds, viewport);
        else
            return bounds;
    }

    protected abstract getNewViewport(bounds: Bounds, model: SModelRootImpl): Viewport | undefined;

    protected abstract getElementIds(): string[];

    execute(context: CommandExecutionContext): CommandReturn {
        this.initialize(context.root);
        return this.redo(context);
    }

    undo(context: CommandExecutionContext): CommandReturn {
        const model = context.root;
        if (isViewport(model) && this.newViewport !== undefined && !this.equal(this.newViewport, this.oldViewport)) {
            if (this.animate)
                return new ViewportAnimation(model, this.newViewport, this.oldViewport, context).start();
            else {
                model.scroll = this.oldViewport.scroll;
                model.zoom = this.oldViewport.zoom;
            }
        }
        return model;
    }

    redo(context: CommandExecutionContext): CommandReturn {
        const model = context.root;
        if (isViewport(model) && this.newViewport !== undefined && !this.equal(this.newViewport, this.oldViewport)) {
            if (this.animate) {
               return new ViewportAnimation(model, this.oldViewport, this.newViewport, context).start();
            } else {
                model.scroll = this.newViewport.scroll;
                model.zoom = this.newViewport.zoom;
            }
        }
        return model;
    }

    protected equal(vp1: Viewport, vp2: Viewport): boolean {
        return almostEquals(vp1.zoom, vp2.zoom) && almostEquals(vp1.scroll.x, vp2.scroll.x) && almostEquals(vp1.scroll.y, vp2.scroll.y);
    }
}

@injectFromBase()
@injectable()
export class CenterCommand extends BoundsAwareViewportCommand {
    static readonly KIND = CenterAction.KIND;

    constructor(@inject(TYPES.Action) protected action: CenterAction) {
        super(action.animate);
    }

    getElementIds() {
        return this.action.elementIds;
    }

    getNewViewport(bounds: Bounds, model: SModelRootImpl): Viewport | undefined {
        if (!Dimension.isValid(model.canvasBounds)) {
            return undefined;
        }
        let zoom = 1;
        if (this.action.retainZoom && isViewport(model)) {
            zoom = model.zoom;
        } else if (this.action.zoomScale) {
            zoom = this.action.zoomScale;
        }
        const c = Bounds.center(bounds);
        return {
            scroll: {
                x: c.x - 0.5 * model.canvasBounds.width / zoom,
                y: c.y - 0.5 * model.canvasBounds.height / zoom
            },
            zoom: zoom
        };
    }
}

@injectFromBase()
@injectable()
export class FitToScreenCommand extends BoundsAwareViewportCommand {
    static readonly KIND = FitToScreenAction.KIND;

    constructor(@inject(TYPES.Action) protected readonly action: FitToScreenAction) {
        super(action.animate);
    }

    getElementIds() {
        return this.action.elementIds;
    }

    override execute(context: CommandExecutionContext): CommandReturn {
        if (this.hasZeroArea(context.root.canvasBounds)) {
            context.logger.warn(this, `Fit to screen skipped: the canvas '${this.viewerOptions.baseDiv}' has zero width or height`,
                context.root.canvasBounds);
        }
        return super.execute(context);
    }

    getNewViewport(bounds: Bounds, model: SModelRootImpl): Viewport | undefined {
        if (!Dimension.isValid(model.canvasBounds) || this.hasZeroArea(model.canvasBounds)) {
            return undefined;
        }
        const c = Bounds.center(bounds);
        const delta = this.action.padding === undefined
            ? 0
            : 2 *  this.action.padding;
        let zoom = Math.min(
            model.canvasBounds.width / (bounds.width + delta),
            model.canvasBounds.height / (bounds.height + delta));
        if (this.action.maxZoom !== undefined)
           zoom = Math.min(zoom, this.action.maxZoom);
        if (zoom === Infinity) {
            zoom = 1;
        }
        return {
            scroll: {
                x: c.x - 0.5 * model.canvasBounds.width / zoom,
                y: c.y - 0.5 * model.canvasBounds.height / zoom
            },
            zoom: zoom
        };
    }

    /**
     * A canvas with zero width or height has no area to fit into: the zoom would be 0
     * and the scroll NaN or infinite.
     */
    protected hasZeroArea(canvasBounds: Bounds): boolean {
        return canvasBounds.width === 0 || canvasBounds.height === 0;
    }
}

export class CenterKeyboardListener extends KeyListener {
    override keyDown(element: SModelElementImpl, event: KeyboardEvent): Action[] {
        if (matchesKeystroke(event, 'KeyC', 'ctrlCmd', 'shift'))
            return [CenterAction.create([])];
        if (matchesKeystroke(event, 'KeyF', 'ctrlCmd', 'shift'))
            return [FitToScreenAction.create([])];
        return [];
    }
}
