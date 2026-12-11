import { validate } from '@screen-builder/spec';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { useStore } from 'zustand';
import { catalog, emptySpec } from '../catalog.ts';
import { createEditorStore, type EditorState, type EditorStore } from './editor-store.ts';

const EditorContext = createContext<EditorStore | null>(null);

/** Creates one editor store for the components inside, or uses the given one (tests drive it directly). */
export function EditorProvider({
  children,
  store: given,
}: {
  children: ReactNode;
  store?: EditorStore;
}) {
  const [created] = useState(() =>
    createEditorStore(emptySpec(), { validate: (spec) => validate(spec, catalog) }),
  );
  const store = given ?? created;
  return <EditorContext.Provider value={store}>{children}</EditorContext.Provider>;
}

/** Reads a slice of the editor state. Components re-render only when their slice changes. */
export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorStore(), selector);
}

/** The store itself, for event handlers that read the latest state without subscribing to it. */
export function useEditorStore(): EditorStore {
  const store = useContext(EditorContext);
  if (!store) {
    throw new Error('useEditor must be used inside <EditorProvider>');
  }
  return store;
}

/** Validation issues for the current spec. */
export function useIssues() {
  return useEditor((state) => state.issues);
}
