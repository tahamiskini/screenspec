import type { Spec } from '@screen-builder/spec';
import { validate } from '@screen-builder/spec';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { useStore } from 'zustand';
import { DesignSystemProvider, type UnavailableDesignSystem } from '../design-system-context.tsx';
import type { LoadedDesignSystem } from '../design-system-source.ts';
import { createEditorStore, type EditorState, type EditorStore } from './editor-store.ts';

const EditorContext = createContext<EditorStore | null>(null);

/** The screen an editor starts with. */
export interface InitialScreen {
  /** The saved file name, or empty for a new screen. */
  readonly name: string;
  readonly spec: Spec;
  /** The version of the saved file it was opened from; left out for a new screen. */
  readonly version?: string;
}

/**
 * Creates one editor store for the components inside and shares the screen's design system with them. The store checks specs against that design system's catalog.
 * Give it a `key` of the catalog id: opening a screen of another design system then makes a fresh store.
 */
export function EditorProvider({
  children,
  designSystem,
  initial,
}: {
  children: ReactNode;
  designSystem: LoadedDesignSystem | UnavailableDesignSystem;
  initial: InitialScreen;
}) {
  const [store] = useState(() =>
    createEditorStore(initial.spec, {
      screenName: initial.name,
      ...(initial.version !== undefined && { version: initial.version }),
      validate:
        'catalog' in designSystem ? (spec) => validate(spec, designSystem.catalog) : undefined,
    }),
  );
  return (
    <DesignSystemProvider value={designSystem}>
      <EditorContext.Provider value={store}>{children}</EditorContext.Provider>
    </DesignSystemProvider>
  );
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
