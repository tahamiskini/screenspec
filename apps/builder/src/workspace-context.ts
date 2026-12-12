import { createContext, useContext } from 'react';
import type { InitialScreen } from './editor/EditorContext.tsx';

/** A screen to start the editor with, and the catalog it is for. */
export interface OpenedScreen extends InitialScreen {
  /** What the new editor's toolbar says first, e.g. "Opened home", since the old toolbar is gone. */
  readonly notice?: string;
  /** `name@version` of the screen's catalog. Changing it makes a fresh editor. */
  readonly id: string;
}

interface WorkspaceValue {
  /** The toolbar's first message, from the screen this editor was started for. */
  readonly notice: string | undefined;
  /** Replaces the editor with a fresh one for a screen of another design system. */
  readonly switchTo: (screen: OpenedScreen) => void;
}

export const WorkspaceContext = createContext<WorkspaceValue | null>(null);

/** Lets the toolbar open a screen that needs another design system. */
export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error('useWorkspace must be used inside <Workspace>');
  }
  return value;
}
