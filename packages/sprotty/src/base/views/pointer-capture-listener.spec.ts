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

/** @vitest-environment happy-dom */

import { Container } from 'inversify';
import { attributesModule, eventListenersModule, h, init } from 'snabbdom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IActionDispatcher } from '../actions/action-dispatcher.js';
import defaultModule from '../di.config.js';
import { SChildElementImpl, SModelRootImpl } from '../model/smodel.js';
import { TYPES } from '../types.js';
import { IPointerListener, PointerCaptureListener, PointerTool } from './pointer-tool.js';

/**
 * These tests render the diagram with snabbdom, so the handlers are attached to the root SVG
 * exactly as in production, and dispatch events where the browser would fire them.
 * happy-dom tracks `setPointerCapture` per element but does not route events or fire
 * `lostpointercapture` itself, so the tests fire it the way the Pointer Events spec says browsers do.
 */
describe('PointerCaptureListener', () => {
    const container = new Container();
    container.load(defaultModule);
    container.rebind(TYPES.IActionDispatcher).toConstantValue({ dispatch: () => Promise.resolve() } as unknown as IActionDispatcher);
    const tool = container.get(PointerTool);
    const listener = container.get(PointerCaptureListener);
    const patch = init([attributesModule, eventListenersModule]);

    const root = new SModelRootImpl();
    root.id = 'root';
    root.index.add(root);
    const node = new SChildElementImpl();
    node.id = 'node';
    root.add(node);

    let svg: Element;
    let nodeGroup: Element;
    let inner: Element;

    beforeEach(() => {
        document.body.innerHTML = '<div id="sprotty"></div>';
        const vnode = h('svg', { attrs: { id: 'sprotty_root' } }, [
            h('g', { attrs: { id: 'sprotty_node' } }, [h('rect', { attrs: { id: 'inner' } })])
        ]);
        patch(document.getElementById('sprotty')!, tool.decorate(vnode, root));
        svg = document.getElementById('sprotty_root')!;
        nodeGroup = document.getElementById('sprotty_node')!;
        inner = document.getElementById('inner')!;
    });

    afterEach(() => {
        // End any drag a test left open, so the listener's state does not leak into the next test.
        svg.dispatchEvent(pointerEvent('pointercancel', { buttons: 0 }));
    });

    function pointerEvent(type: string, props: PointerEventInit = {}): PointerEvent {
        return new PointerEvent(type, {
            pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 1,
            bubbles: true, cancelable: true, ...props
        });
    }

    /** What the browser does when a captured element is removed: it fires `lostpointercapture` at the document. */
    function cullCapturedNode(buttons = 1): void {
        nodeGroup.remove();
        document.dispatchEvent(pointerEvent('lostpointercapture', { buttons }));
    }

    it('captures the hit element on a primary mouse pointerdown', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        expect(inner.hasPointerCapture(1)).toBe(true);
        expect(svg.hasPointerCapture(1)).toBe(false);
    });

    it('captures on a primary pen pointerdown', () => {
        inner.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'pen' }));
        expect(inner.hasPointerCapture(1)).toBe(true);
    });

    it.each([
        ['touch pointers', { pointerType: 'touch' }],
        ['the secondary button', { button: 2, buttons: 2 }],
        ['non-primary pointers', { isPrimary: false }]
    ])('does not capture %s', (_, props: PointerEventInit) => {
        inner.dispatchEvent(pointerEvent('pointerdown', props));
        expect(inner.hasPointerCapture(1)).toBe(false);
    });

    it('re-captures on the root when the captured element is removed mid-drag', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        cullCapturedNode();
        expect(svg.hasPointerCapture(1)).toBe(true);
    });

    it('does not re-capture when another element takes the capture', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        // An adopter's listener or an HTML control in a foreignObject captured the pointer:
        // the browser fires lostpointercapture at our element, which is still in the DOM.
        inner.dispatchEvent(pointerEvent('lostpointercapture'));
        expect(svg.hasPointerCapture(1)).toBe(false);
    });

    it('does not re-capture once the button is released', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        cullCapturedNode(0);
        expect(svg.hasPointerCapture(1)).toBe(false);
    });

    it('does not re-capture a pointer it never captured', () => {
        inner.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'touch' }));
        cullCapturedNode();
        expect(svg.hasPointerCapture(1)).toBe(false);
    });

    it('releases the capture on pointerup and stops watching the pointer', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        inner.dispatchEvent(pointerEvent('pointerup', { buttons: 0 }));
        expect(inner.hasPointerCapture(1)).toBe(false);
        cullCapturedNode();
        expect(svg.hasPointerCapture(1)).toBe(false);
    });

    it('releases the capture on pointercancel', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        inner.dispatchEvent(pointerEvent('pointercancel', { buttons: 0 }));
        expect(inner.hasPointerCapture(1)).toBe(false);
    });

    it('releases the root capture on pointerup after a re-capture', () => {
        inner.dispatchEvent(pointerEvent('pointerdown'));
        cullCapturedNode();
        svg.dispatchEvent(pointerEvent('pointerup', { buttons: 0 }));
        expect(svg.hasPointerCapture(1)).toBe(false);
    });

    it('does not throw when the pointer id is already invalid', () => {
        inner.setPointerCapture = () => { throw new DOMException('Invalid pointer id', 'NotFoundError'); };
        const event = pointerEvent('pointerdown');
        Object.defineProperties(event, { target: { value: inner }, currentTarget: { value: svg } });
        expect(() => listener.pointerDown(node, event)).not.toThrow();
    });
});

describe('PointerCaptureListener bindings', () => {
    it('is bound as a default pointer listener', () => {
        const container = new Container();
        container.load(defaultModule);
        const listeners = container.getAll<IPointerListener>(TYPES.IPointerListener);
        expect(listeners.some(l => l instanceof PointerCaptureListener)).toBe(true);
    });
});
