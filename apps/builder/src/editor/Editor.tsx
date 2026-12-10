import { useHotkeys } from '@mantine/hooks';
import { useState } from 'react';
import { Canvas, type CanvasEditing } from '../canvas/Canvas.tsx';
import { ComponentCase } from '../panels/ComponentCase.tsx';
import { IssuesDock } from '../panels/IssuesDock.tsx';
import { PropsPanel } from '../panels/PropsPanel.tsx';
import { Toolbar } from '../panels/Toolbar.tsx';
import { regionOf } from './describe.ts';
import { useEditor, useEditorStore } from './EditorContext.tsx';

/** The builder screen: toolbar, component case, canvas, props panel and issues. */
export function Editor() {
  const store = useEditorStore();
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
    onSelectNode: (id) => store.getState().select({ kind: 'node', id }),
    onSelectRegion: (name) => store.getState().select({ kind: 'region', name }),
  }));

  useHotkeys([
    ['mod+Z', () => store.getState().undo()],
    ['mod+shift+Z', () => store.getState().redo()],
    ['Escape', () => store.getState().select(null)],
    [
      'Delete',
      () => {
        const { selection, run } = store.getState();
        if (selection?.kind === 'node') {
          run({ type: 'removeNode', nodeId: selection.id });
        }
      },
    ],
  ]);

  return (
    <div className="editor">
      <Toolbar />
      <aside className="panel panel-left" aria-label="Components">
        <ComponentCase />
      </aside>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape does the same from the keyboard */}
      <main
        className="forme"
        aria-label="Canvas"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            store.getState().select(null);
          }
        }}
      >
        <div className="sheet">
          <Canvas spec={spec} editing={editing} />
        </div>
      </main>
      <aside className="panel panel-right" aria-label="Properties and issues">
        <div className="props-scroll">
          <PropsPanel />
        </div>
        <IssuesDock />
      </aside>
    </div>
  );
}
