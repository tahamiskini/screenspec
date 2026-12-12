import { type ReactNode, useEffect, useState } from 'react';
import { Canvas, type CanvasEditing } from '../canvas/Canvas.tsx';
import { ErrorBoundary } from '../errors/ErrorBoundary.tsx';
import { PanelFallback } from '../errors/PanelFallback.tsx';
import { CanvasBar } from '../panels/CanvasBar.tsx';
import { ComponentCase } from '../panels/ComponentCase.tsx';
import { IssuesDock } from '../panels/IssuesDock.tsx';
import { PropsPanel } from '../panels/PropsPanel.tsx';
import { Toolbar } from '../panels/Toolbar.tsx';
import { TooltipProvider } from '../ui/tooltip.tsx';
import { CanvasFrame } from './CanvasFrame.tsx';
import { regionOf } from './describe.ts';
import { DragAndDrop, useNodeDrag } from './dnd.tsx';
import { useEditor, useEditorStore } from './EditorContext.tsx';
import { FrameProvider, useFrame } from './frame-context.tsx';
import { createHotkeyListener } from './hotkeys.ts';

/** Wraps one region of the builder so that a crash there leaves the other regions usable. */
function Guarded({ panel, children }: { panel: string; children: ReactNode }) {
  return (
    <ErrorBoundary
      fallback={(error, reset) => <PanelFallback panel={panel} error={error} reset={reset} />}
    >
      {children}
    </ErrorBoundary>
  );
}

/** The builder screen: toolbar, component case, canvas, props panel and issues. */
export function Editor() {
  return (
    <TooltipProvider>
      <FrameProvider>
        <EditorScreen />
      </FrameProvider>
    </TooltipProvider>
  );
}

function EditorScreen() {
  const store = useEditorStore();
  const frame = useFrame();
  const spec = useEditor((state) => state.spec);

  // Created once: the canvas's memoized nodes rely on its identity staying the same.
  const [editing] = useState<CanvasEditing>(() => ({
    useNodeSelected: (id) =>
      // biome-ignore lint/correctness/useHookAtTopLevel: called as a hook by each canvas node
      useEditor((state) => state.selection?.kind === 'node' && state.selection.id === id),
    useRegionState: (name) =>
      // biome-ignore lint/correctness/useHookAtTopLevel: called as a hook by each canvas region
      useEditor((state) => {
        const { selection } = state;
        if (selection?.kind === 'region') {
          return selection.name === name ? 'selected' : 'normal';
        }
        if (selection?.kind === 'node') {
          return regionOf(state.spec, selection.id) === name ? 'normal' : 'quiet';
        }
        return 'normal';
      }),
    // biome-ignore lint/correctness/useHookAtTopLevel: called as a hook by each canvas node
    useIssueCount: (id) => useEditor((state) => state.issueCounts.get(id) ?? 0),
    useSelectedNodeId: () =>
      // biome-ignore lint/correctness/useHookAtTopLevel: called as a hook by the canvas's bare-node overlay
      useEditor((state) => (state.selection?.kind === 'node' ? state.selection.id : null)),
    useIssueCounts: () =>
      // biome-ignore lint/correctness/useHookAtTopLevel: called as a hook by the canvas's bare-node overlay
      useEditor((state) => state.issueCounts),
    useNodeDrag,
    onSelectNode: (id) => store.getState().select({ kind: 'node', id }),
    onSelectRegion: (name) => store.getState().select({ kind: 'region', name }),
  }));

  // Effect: key presses in the page and in the canvas frame's document, which are separate event targets.
  useEffect(() => {
    const listener = createHotkeyListener(store);
    const targets = frame ? [document, frame.document] : [document];
    for (const target of targets) target.addEventListener('keydown', listener);
    return () => {
      for (const target of targets) target.removeEventListener('keydown', listener);
    };
  }, [store, frame]);

  return (
    <DragAndDrop>
      <div className="editor grid h-dvh grid-cols-[300px_minmax(0,1fr)_320px] grid-rows-[56px_minmax(0,1fr)] max-[1100px]:grid-cols-[248px_minmax(0,1fr)_288px]">
        <Guarded panel="The toolbar">
          <Toolbar />
        </Guarded>
        <aside
          className="flex min-h-0 flex-col overflow-hidden border-r border-ink bg-panel"
          aria-label="Components"
        >
          <Guarded panel="The component list">
            <ComponentCase />
          </Guarded>
        </aside>
        <div className="flex min-h-0 min-w-0 flex-col bg-desk" data-canvas-column="">
          <Guarded panel="The canvas width">
            <CanvasBar />
          </Guarded>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape does the same from the keyboard */}
          <main
            className="forme min-h-0 flex-1 overflow-auto bg-desk bg-[radial-gradient(#c4bba7_1px,transparent_1.5px)] bg-size-[16px_16px] bg-local p-7 [scrollbar-gutter:stable_both-edges]"
            data-canvas-well=""
            aria-label="Canvas"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                store.getState().select(null);
              }
            }}
          >
            <Guarded panel="The canvas">
              <CanvasFrame>
                <Canvas spec={spec} editing={editing} />
              </CanvasFrame>
            </Guarded>
          </main>
        </div>
        <aside
          className="flex min-h-0 flex-col overflow-hidden border-l border-ink bg-panel"
          aria-label="Properties and issues"
        >
          <div className="min-h-0 flex-1 overflow-auto">
            <Guarded panel="The props panel">
              <PropsPanel />
            </Guarded>
          </div>
          <Guarded panel="The issues list">
            <IssuesDock />
          </Guarded>
        </aside>
      </div>
    </DragAndDrop>
  );
}
