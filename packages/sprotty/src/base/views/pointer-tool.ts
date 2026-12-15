/********************************************************************************
 * Copyright (c) 2025-2026 TypeFox and others.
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

import { inject, injectable, multiInject, optional } from "inversify";
import { VNode } from "snabbdom";
import { Action, isAction } from "sprotty-protocol";
import { IActionDispatcher } from "../actions/action-dispatcher.js";
import { SModelElementImpl, SModelRootImpl } from "../model/smodel.js";
import { TYPES } from "../types.js";
import { DOMHelper } from "./dom-helper.js";
import { IVNodePostprocessor } from "./vnode-postprocessor.js";
import { on } from "./vnode-utils.js";

@injectable()
export class PointerTool implements IVNodePostprocessor {
    @inject(TYPES.IActionDispatcher) protected actionDispatcher!: IActionDispatcher;
    @inject(TYPES.DOMHelper) protected domHelper!: DOMHelper;

    constructor(@multiInject(TYPES.IPointerListener) @optional() protected pointerListeners: IPointerListener[] = []) {}

    register(pointerListener: IPointerListener) {
        this.pointerListeners.push(pointerListener);
    }

    deregister(pointerListener: IPointerListener) {
        const index = this.pointerListeners.indexOf(pointerListener);
        if (index >= 0) this.pointerListeners.splice(index, 1);
    }

    protected getTargetElement(model: SModelRootImpl, event: PointerEvent): SModelElementImpl | undefined {
        let target = event.target as Element;
        const index = model.index;
        while (target) {
            if (target.id) {
                const element = index.getById(this.domHelper.findSModelIdByDOMElement(target));
                if (element !== undefined) return element;
            }
            target = target.parentNode as Element;
        }
        return undefined;
    }

    protected handleEvent(methodName: PointerEventKind, model: SModelRootImpl, event: PointerEvent) {
        const element = this.getTargetElement(model, event);
        if (!element) return;
        const actions = this.pointerListeners
            .map((listener) => listener[methodName](element, event))
            .reduce((a, b) => a.concat(b), []);
        if (actions.length > 0) {
            event.preventDefault();
            for (const actionOrPromise of actions) {
                if (isAction(actionOrPromise)) {
                    this.actionDispatcher.dispatch(actionOrPromise);
                } else {
                    actionOrPromise.then((action: Action) => {
                        this.actionDispatcher.dispatch(action);
                    });
                }
            }
        }
    }

    decorate(vnode: VNode, element: SModelElementImpl): VNode {
        if (element instanceof SModelRootImpl) {
            on(vnode, "pointerover", this.handleEvent.bind(this, "pointerOver", element) as (e: Event) => void);
            on(vnode, "pointerenter", this.handleEvent.bind(this, "pointerEnter", element) as (e: Event) => void);
            on(vnode, "pointerdown", this.handleEvent.bind(this, "pointerDown", element) as (e: Event) => void);
            on(vnode, "pointermove", this.handleEvent.bind(this, "pointerMove", element) as (e: Event) => void);
            on(vnode, "pointerup", this.handleEvent.bind(this, "pointerUp", element) as (e: Event) => void);
            on(vnode, "pointercancel", this.handleEvent.bind(this, "pointerCancel", element) as (e: Event) => void);
            on(vnode, "pointerout", this.handleEvent.bind(this, "pointerOut", element) as (e: Event) => void);
            on(vnode, "pointerleave", this.handleEvent.bind(this, "pointerLeave", element) as (e: Event) => void);
            on(
                vnode,
                "gotpointercapture",
                this.handleEvent.bind(this, "gotPointerCapture", element) as (e: Event) => void
            );
            on(
                vnode,
                "lostpointercapture",
                this.handleEvent.bind(this, "lostPointerCapture", element) as (e: Event) => void
            );
        }
          return vnode;
    }

    postUpdate() {
    }
}

export type PointerEventKind =
    | "pointerOver"
    | "pointerEnter"
    | "pointerDown"
    | "pointerMove"
    | "pointerUp"
    | "pointerCancel"
    | "pointerOut"
    | "pointerLeave"
    | "gotPointerCapture"
    | "lostPointerCapture";

export interface IPointerListener {

    pointerOver(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerEnter(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerDown(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerMove(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerUp(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerCancel(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerOut(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    pointerLeave(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    gotPointerCapture(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];

    lostPointerCapture(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[];
}

@injectable()
export class PointerListener implements IPointerListener {

    pointerOver(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerEnter(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerDown(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerMove(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerUp(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerCancel(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerOut(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    pointerLeave(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    gotPointerCapture(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

    lostPointerCapture(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        return [];
    }

}

/**
 * Captures the pointer on mouse/pen presses so drags continue outside the canvas (#485).
 * Produces no actions; the mouse listeners keep handling the drag. Touch is never captured,
 * as `TouchTool` relies on the browser's implicit touch capture.
 */
@injectable()
export class PointerCaptureListener extends PointerListener {

    protected captures = new Map<number, { element: Element, root: Element }>();
    protected readonly onLostCapture = (event: Event) => this.recaptureIfDetached(event as PointerEvent);

    override pointerDown(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        if (this.shouldCapture(event)) {
            // Capture the hit element, not the root, so the compatibility mouse events keep their target.
            const element = this.getCaptureElement(event.target);
            const root = this.getCaptureElement(event.currentTarget);
            if (element && root && this.setCapture(element, event.pointerId)) {
                this.captures.set(event.pointerId, { element, root });
                element.ownerDocument.addEventListener('lostpointercapture', this.onLostCapture);
            }
        }
        return [];
    }

    override pointerUp(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        this.releaseCapture(event.pointerId);
        return [];
    }

    override pointerCancel(target: SModelElementImpl, event: PointerEvent): (Action | Promise<Action>)[] {
        this.releaseCapture(event.pointerId);
        return [];
    }

    protected shouldCapture(event: PointerEvent): boolean {
        return event.isPrimary && event.button === 0 && event.pointerType !== 'touch';
    }

    /**
     * A captured element that leaves the DOM mid-drag, even briefly (moved by `BringToFront`, culled by
     * `ShapeView.isVisible`), loses the capture, and the browser fires `lostpointercapture` at the document.
     * Only then re-capture: on the element if it is back, else on the root. A capture taken by another
     * element is fired at our element and left alone.
     */
    protected recaptureIfDetached(event: PointerEvent): void {
        const capture = this.captures.get(event.pointerId);
        if (!capture || event.target === capture.element) {
            return;
        }
        const element = capture.element.isConnected ? capture.element : capture.root;
        if (event.buttons !== 0 && this.setCapture(element, event.pointerId)) {
            capture.element = element;
        } else {
            this.releaseCapture(event.pointerId);
        }
    }

    protected getCaptureElement(target: EventTarget | null): Element | undefined {
        if (target instanceof Element) {
            return target;
        }
        if (target instanceof Node && target.parentElement) {
            return target.parentElement;
        }
        return undefined;
    }

    protected setCapture(element: Element, pointerId: number): boolean {
        try {
            element.setPointerCapture(pointerId);
            return true;
        } catch {
            return false; // The pointer is no longer active.
        }
    }

    protected releaseCapture(pointerId: number): void {
        const capture = this.captures.get(pointerId);
        if (!capture) {
            return;
        }
        this.captures.delete(pointerId);
        if (this.captures.size === 0) {
            capture.root.ownerDocument.removeEventListener('lostpointercapture', this.onLostCapture);
        }
        try {
            capture.element.releasePointerCapture(pointerId);
        } catch {
            // Ignore: the pointer is no longer active.
        }
    }
}
