import { SCREEN_NAME } from '@screen-builder/screens-store/browser';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { emptySpec } from '../catalog.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { isDirty } from '../editor/editor-store.ts';
import { loadScreen, useSaveScreen, useScreenList } from '../screens-queries.ts';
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
  const [status, setStatus] = useState<ActionStatus>();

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

  async function open(name: string) {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) return;
    const request = ++openRequest.current;
    try {
      const loaded = await loadScreen(queryClient, name);
      if (request !== openRequest.current) return;
      store.getState().open(name, loaded.spec);
      report(`Opened ${name}`);
    } catch (error) {
      if (request === openRequest.current) {
        report(error instanceof Error ? error.message : String(error), true);
      }
    }
  }

  function create() {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) return;
    openRequest.current++;
    store.getState().open('', emptySpec());
    setStatus(undefined);
  }

  function download(format: ExportFormat) {
    const { spec, issues, screenName } = store.getState();
    downloadText(exportFile(format, { spec, issues, screenName }));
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
    savedScreens: screenList.data?.map((screen) => screen.name) ?? [],
    savedScreensError: screenList.error?.message,
    refreshSavedScreens: () => void screenList.refetch(),
    setScreenName: (name: string) => store.getState().setScreenName(name),
    setLayout: (next: string) => store.getState().run({ type: 'setLayout', layout: next }),
    undo: () => store.getState().undo(),
    redo: () => store.getState().redo(),
    save: () => void save(),
    open: (name: string) => void open(name),
    create,
    download,
  };
}
