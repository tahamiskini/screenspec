import { SCREEN_NAME } from '@screen-builder/screens-store/browser';
import type { Spec } from '@screen-builder/spec';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import {
  prepareDesignSystem,
  useDesignSystemSource,
  useDesignSystemState,
} from '../design-system-context.tsx';
import { designSystemId, emptySpec, parseDesignSystemId } from '../design-system-source.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { isDirty } from '../editor/editor-store.ts';
import {
  defaultChoice,
  readLastDesignSystem,
  writeLastDesignSystem,
} from '../last-design-system.ts';
import { loadScreen, useSaveScreen, useScreenList } from '../screens-queries.ts';
import { useWorkspace } from '../workspace-context.ts';
import { downloadText } from './download-text.ts';
import { type ExportFormat, exportFile } from './export-file.ts';
import { type ActionStatus, statusLabel } from './status.ts';

/**
 * Everything the toolbar shows and does: the screen's name, undo and redo, the saved screens, and the
 * open, new, save and export actions with the status line they report to.
 */
export function useToolbar() {
  const store = useEditorStore();
  const queryClient = useQueryClient();
  const source = useDesignSystemSource();
  const { switchTo, notice } = useWorkspace();
  const designSystem = useDesignSystemState();
  const screenList = useScreenList();
  const saveScreen = useSaveScreen();
  const screenName = useEditor((state) => state.screenName);
  const layout = useEditor((state) => state.spec.layout);
  const spec = useEditor((state) => state.spec);
  const dirty = useEditor(isDirty);
  const canUndo = useEditor((state) => state.past.length > 0);
  const canRedo = useEditor((state) => state.future.length > 0);
  const openRequest = useRef(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<ActionStatus | undefined>(() =>
    notice ? { text: notice, spec: store.getState().spec } : undefined,
  );

  // The design systems New offers, the last used one first.
  const defaultNew = defaultChoice(source.forNewScreens, readLastDesignSystem());
  const newChoices = [defaultNew, ...source.forNewScreens.filter((id) => id !== defaultNew)]
    .filter((id) => id !== undefined)
    .map((id) => {
      const { name, version } = parseDesignSystemId(id);
      return { id, label: `${name} ${version}` };
    });

  const nameValid = SCREEN_NAME.test(screenName);
  const label = statusLabel(status, spec, dirty, screenName);

  function report(text: string, error?: boolean) {
    setStatus({ text, ...(error ? { error } : {}), spec: store.getState().spec });
  }

  async function save() {
    if (!nameValid) {
      nameRef.current?.focus();
      report('Name the file first: lowercase letters, digits and dashes, e.g. login', true);
      return;
    }
    try {
      const saved = await saveScreen.mutateAsync({ name: screenName, spec: store.getState().spec });
      store.getState().markSaved(screenName);
      const count = saved.issues.length;
      report(count === 0 ? 'Saved' : `Saved with ${count} issue${count === 1 ? '' : 's'}`);
    } catch (error) {
      report(error instanceof Error ? error.message : String(error), true);
    }
  }

  /**
   * Shows a screen: in this editor when it uses the design system the editor is for, otherwise in a fresh
   * editor (a new store, so undo history and selection don't carry over). The design system is loaded
   * first, so the switch never shows a loading state; a failed load shows its message in the editor.
   */
  async function show(request: number, name: string, spec: Spec, notice?: string) {
    const id = designSystemId(spec.designSystem);
    writeLastDesignSystem(spec.designSystem.name);
    if (id === designSystemId(store.getState().spec.designSystem)) {
      store.getState().open(name, spec);
      return;
    }
    await prepareDesignSystem(queryClient, source, id).catch(() => undefined);
    if (request === openRequest.current)
      switchTo({ id, name, spec, ...(notice ? { notice } : {}) });
  }

  async function open(name: string) {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) return;
    const request = ++openRequest.current;
    try {
      const loaded = await loadScreen(queryClient, name);
      if (request !== openRequest.current) return;
      await show(request, name, loaded.spec, `Opened ${name}`);
      if (request === openRequest.current) report(`Opened ${name}`);
    } catch (error) {
      if (request === openRequest.current) {
        report(error instanceof Error ? error.message : String(error), true);
      }
    }
  }

  async function create(id: string) {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) return;
    const request = ++openRequest.current;
    await show(request, '', emptySpec(id));
    if (request === openRequest.current) setStatus(undefined);
  }

  function download(format: ExportFormat) {
    const { spec, issues, screenName } = store.getState();
    const imports = 'componentMap' in designSystem ? designSystem.componentMap.components : {};
    downloadText(exportFile(format, { spec, issues, screenName, imports }));
  }

  return {
    screenName,
    nameValid,
    nameRef,
    dirty,
    layout,
    canUndo,
    canRedo,
    label,
    saving: saveScreen.isPending,
    savedScreens:
      screenList.data?.map(({ name, designSystem }) => ({
        name,
        designSystem: `${designSystem.name} ${designSystem.version}`,
      })) ?? [],
    newChoices,
    savedScreensError: screenList.error?.message,
    refreshSavedScreens: () => void screenList.refetch(),
    setScreenName: (name: string) => store.getState().setScreenName(name),
    setLayout: (next: string) => store.getState().run({ type: 'setLayout', layout: next }),
    undo: () => store.getState().undo(),
    redo: () => store.getState().redo(),
    save: () => void save(),
    open: (name: string) => void open(name),
    create: (id: string) => void create(id),
    download,
  };
}
