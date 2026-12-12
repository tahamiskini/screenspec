import { type ReactNode, useState } from 'react';
import { useDesignSystemQuery, useDesignSystemSource } from './design-system-context.tsx';
import { emptySpec } from './design-system-source.ts';
import { EditorProvider } from './editor/EditorContext.tsx';
import { defaultChoice, readLastDesignSystem } from './last-design-system.ts';
import { type OpenedScreen, WorkspaceContext } from './workspace-context.ts';

/**
 * The builder page: one editor, keyed by the screen's catalog (ADR 27). A screen of the same design system
 * opens in the editor that is there; one of another starts a fresh editor with its own store, so undo
 * history and selection never carry over.
 */
export function Workspace({ children }: { children: ReactNode }) {
  const source = useDesignSystemSource();
  const [first] = useState(() => defaultChoice(source.forNewScreens, readLastDesignSystem()));
  if (!first) {
    return (
      <Message>No design system is available: there is no catalog with a component map.</Message>
    );
  }
  return <OpenWorkspace first={first}>{children}</OpenWorkspace>;
}

function OpenWorkspace({ first, children }: { first: string; children: ReactNode }) {
  const [opened, setOpened] = useState<OpenedScreen>(() => ({
    id: first,
    name: '',
    spec: emptySpec(first),
  }));
  const design = useDesignSystemQuery(opened.id);

  if (design.isPending) {
    return <Message>{`Loading ${opened.id}…`}</Message>;
  }
  return (
    <WorkspaceContext.Provider value={{ switchTo: setOpened, notice: opened.notice }}>
      <EditorProvider
        key={opened.id}
        designSystem={design.data ?? { id: opened.id, message: design.error?.message ?? '' }}
        initial={opened}
      >
        {children}
      </EditorProvider>
    </WorkspaceContext.Provider>
  );
}

function Message({ children }: { children: string }) {
  return (
    <main className="grid h-dvh place-items-center bg-desk p-7 text-[13px] text-muted-foreground">
      <p role="status">{children}</p>
    </main>
  );
}
