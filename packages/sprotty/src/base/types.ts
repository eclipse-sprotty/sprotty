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

 /* eslint-disable @typescript-eslint/naming-convention */
export const TYPES = {
    Action: Symbol.for('sprotty.Action'),
    IActionDispatcher: Symbol.for('sprotty.IActionDispatcher'),
    IActionDispatcherProvider: Symbol.for('sprotty.IActionDispatcherProvider'),
    IActionHandlerInitializer: Symbol.for('sprotty.IActionHandlerInitializer'),
    ActionHandlerRegistration: Symbol.for('sprotty.ActionHandlerRegistration'),
    ActionHandlerRegistryProvider: Symbol.for('sprotty.ActionHandlerRegistryProvider'),
    IAnchorComputer: Symbol.for('sprotty.IAnchor'),
    AnimationFrameSyncer: Symbol.for('sprotty.AnimationFrameSyncer'),
    IButtonHandlerRegistration: Symbol.for('sprotty.IButtonHandlerRegistration'),
    ICommandPaletteActionProvider: Symbol.for('sprotty.ICommandPaletteActionProvider'),
    ICommandPaletteActionProviderRegistry: Symbol.for('sprotty.ICommandPaletteActionProviderRegistry'),
    CommandRegistration: Symbol.for('sprotty.CommandRegistration'),
    ICommandStack: Symbol.for('sprotty.ICommandStack'),
    CommandStackOptions: Symbol.for('sprotty.CommandStackOptions'),
    ICommandStackProvider: Symbol.for('sprotty.ICommandStackProvider'),
    IContextMenuItemProvider: Symbol.for("IContextMenuProvider"),
    IContextMenuProviderRegistry: Symbol.for("IContextMenuProviderRegistry"),
    IContextMenuService: Symbol.for("IContextMenuService"),
    IContextMenuServiceProvider: Symbol.for("IContextMenuServiceProvider"),
    DOMHelper: Symbol.for('sprotty.DOMHelper'),
    IDiagramLocker: Symbol.for('sprotty.IDiagramLocker'),
    IEdgeRouter: Symbol.for('sprotty.IEdgeRouter'),
    IEdgeRoutePostprocessor: Symbol.for('sprotty.IEdgeRoutePostprocessor'),
    IEditLabelValidationDecorator: Symbol.for('sprotty.IEditLabelValidationDecorator'),
    IEditLabelValidator: Symbol.for('sprotty.IEditLabelValidator'),
    HiddenModelViewer: Symbol.for('sprotty.HiddenModelViewer'),
    HiddenVNodePostprocessor: Symbol.for('sprotty.HiddenVNodeDecorator'),
    HoverState: Symbol.for('sprotty.HoverState'),
    KeyListener: Symbol.for('sprotty.KeyListener'),
    LayoutRegistration: Symbol.for('sprotty.LayoutRegistration'),
    LayoutRegistry: Symbol.for('sprotty.LayoutRegistry'),
    Layouter: Symbol.for('sprotty.Layouter'),
    LogLevel: Symbol.for('sprotty.LogLevel'),
    ILogger: Symbol.for('sprotty.ILogger'),
    IModelFactory: Symbol.for('sprotty.IModelFactory'),
    IModelLayoutEngine: Symbol.for('sprotty.IModelLayoutEngine'),
    ModelRendererFactory: Symbol.for('sprotty.ModelRendererFactory'),
    ModelSource: Symbol.for('sprotty.ModelSource'),
    ModelSourceProvider: Symbol.for('sprotty.ModelSourceProvider'),
    ModelViewer: Symbol.for('sprotty.ModelViewer'),
    /** Multi-inject token for IMouseListener implementations (see mouse-tool). */
    MouseListener: Symbol.for('sprotty.MouseListener'),
    PatcherProvider: Symbol.for('sprotty.PatcherProvider'),
    IPointerListener: Symbol.for('sprotty.IPointerListener'),
    IPopupModelProvider: Symbol.for('sprotty.IPopupModelProvider'),
    PopupModelViewer: Symbol.for('sprotty.PopupModelViewer'),
    PopupMouseListener: Symbol.for('sprotty.PopupMouseListener'),
    PopupVNodePostprocessor: Symbol.for('sprotty.PopupVNodeDecorator'),
    SModelElementRegistration: Symbol.for('sprotty.SModelElementRegistration'),
    SModelRegistry: Symbol.for('sprotty.SModelRegistry'),
    ISnapper: Symbol.for('sprotty.ISnapper'),
    SvgExporter: Symbol.for('sprotty.SvgExporter'),
    ISvgExportPostprocessor: Symbol.for('sprotty.ISvgExportPostprocessor'),
    ITouchListener: Symbol.for('sprotty.ITouchListener'),
    IUIExtension: Symbol.for('sprotty.IUIExtension'),
    UIExtensionRegistry: Symbol.for('sprotty.UIExtensionRegistry'),
    IVNodePostprocessor: Symbol.for('sprotty.IVNodePostprocessor'),
    ViewRegistration: Symbol.for('sprotty.ViewRegistration'),
    ViewRegistry: Symbol.for('sprotty.ViewRegistry'),
    IViewer: Symbol.for('sprotty.IViewer'),
    ViewerOptions: Symbol.for('sprotty.ViewerOptions'),
    IViewerProvider: Symbol.for('sprotty.IViewerProvider'),
};
/* eslint-enable */
