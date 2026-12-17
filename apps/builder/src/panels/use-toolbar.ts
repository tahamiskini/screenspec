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
import {
  ApiError,
  loadScreen,
  screenKeys,
  useSaveScreen,
  useScreen,
  useScreenList,
} from '../screens-queries.ts';
import { useWorkspace } from '../workspace-context.ts';
import { downloadText } from './download-text.ts';
import { type ExportFormat, exportFile } from './export-file.ts';
import { type ActionStatus, statusLabel } from './status.ts';

/** What the toolbar says when the file on disk is not the version the editor has. */
export const CHANGED_ON_DISK = 'This screen changed on disk. Reload it to see the latest version.';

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
  const loaded = useEditor((state) => state.loaded);
  const onDisk = useScreen(loaded?.name);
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
      return { id, name, version };
    });

  const nameValid = SCREEN_NAME.test(screenName);
  // The file on disk (refetched when the window regains focus) has another version than the one this editor
  // loaded or saved, e.g. an agent changed it. Shown, never applied: unsaved edits stay.
  const changedOnDisk =
    loaded !== undefined &&
    onDisk.data !== undefined &&
    !onDisk.isFetching &&
    onDisk.data.version !== loaded.version;
  const label = changedOnDisk
    ? { text: CHANGED_ON_DISK, error: true }
    : statusLabel(status, spec, dirty, screenName);

  function report(text: string, error?: boolean) {
    setStatus({ text, ...(error ? { error } : {}), spec: store.getState().spec });
  }

  async function save() {
    if (!nameValid) {
      nameRef.current?.focus();
      report('Name the file first: lowercase letters, digits and dashes, e.g. login', true);
      return;
    }
    // Replace the file this editor loaded; any other name must not exist yet.
    const current = store.getState().loaded;
    const replacing = current !== undefined && current.name === screenName;
    try {
      const saved = await saveScreen.mutateAsync({
        name: screenName,
        spec: store.getState().spec,
        condition: replacing ? { version: current.version } : { createOnly: true },
      });
      store.getState().markSaved(screenName, saved.version);
      const count = saved.issues.length;
      report(count === 0 ? 'Saved' : `Saved with ${count} issue${count === 1 ? '' : 's'}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'conflict') {
        report(
          replacing
            ? CHANGED_ON_DISK
            : `A screen named ${screenName} already exists. Open it, or choose another name.`,
          true,
        );
        // Fetch what is on disk now, so the Reload button shows.
        void queryClient.invalidateQueries({ queryKey: screenKeys.one(screenName) });
        return;
      }
      report(error instanceof Error ? error.message : String(error), true);
    }
  }

  /**
   * Shows a screen: in this editor when it uses the design system the editor is for, otherwise in a fresh
   * editor (a new store, so undo history and selection don't carry over). The design system is loaded
   * first, so the switch never shows a loading state; a failed load shows its message in the editor.
   */
  async function show(
    request: number,
    name: string,
    spec: Spec,
    version: string | undefined,
    notice?: string,
  ) {
    const id = designSystemId(spec.designSystem);
    writeLastDesignSystem(spec.designSystem.name);
    if (id === designSystemId(store.getState().spec.designSystem)) {
      store.getState().open(name, spec, version);
      return;
    }
    await prepareDesignSystem(queryClient, source, id).catch(() => undefined);
    if (request === openRequest.current)
      switchTo({
        id,
        name,
        spec,
        ...(version !== undefined && { version }),
        ...(notice ? { notice } : {}),
      });
  }

  async function open(name: string, verb = 'Opened') {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) return;
    const request = ++openRequest.current;
    try {
      const loaded = await loadScreen(queryClient, name);
      if (request !== openRequest.current) return;
      await show(request, name, loaded.spec, loaded.version, `${verb} ${name}`);
      if (request === openRequest.current) report(`${verb} ${name}`);
    } catch (error) {
      if (request === openRequest.current) {
        report(error instanceof Error ? error.message : String(error), true);
      }
    }
  }

  async function create(id: string) {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) return;
    const request = ++openRequest.current;
    await show(request, '', emptySpec(id), undefined);
    if (request === openRequest.current) setStatus(undefined);
  }

  function download(format: ExportFormat) {
    const { spec, issues, screenName } = store.getState();
    const map = 'componentMap' in designSystem ? designSystem.componentMap : undefined;
    const imports = map?.components ?? {};
    downloadText(exportFile(format, { spec, issues, screenName, imports, stack: map?.stack }));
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
    changedOnDisk,
    savedScreens:
      screenList.data?.map(({ name, designSystem }) => ({
        name,
        designSystem,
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
    reload: () => {
      const current = store.getState().loaded;
      if (current) void open(current.name, 'Reloaded');
    },
    create: (id: string) => void create(id),
    /** Whether the page may be left: true when nothing is unsaved, else what the person answers. */
    confirmLeave: () => !isDirty(store.getState()) || window.confirm('Discard unsaved changes?'),
    download,
  };
}
