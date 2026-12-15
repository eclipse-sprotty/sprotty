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

import { SModelElementImpl } from '../../base/model/smodel';

export const fadeFeature = Symbol.for('sprotty.fadeFeature');

/**
 * Feature extension interface for {@link fadeFeature}.
 * @deprecated Use the definition from `sprotty-protocol` instead.
 */
export interface Fadeable {
    opacity: number
}

export function isFadeable(element: SModelElementImpl): element is SModelElementImpl & Fadeable {
    return element.hasFeature(fadeFeature) && (element as any)['opacity'] !== undefined;
}
