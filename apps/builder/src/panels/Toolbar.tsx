import {
  ActionIcon,
  Anchor,
  Button,
  SegmentedControl,
  Select,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { SCREEN_NAME } from '@screen-builder/screens-store/browser';
import { LAYOUTS } from '@screen-builder/spec';
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconDeviceFloppy,
  IconExternalLink,
  IconFilePlus,
  IconFolderOpen,
} from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';
import { emptySpec } from '../catalog.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { isDirty } from '../editor/editor-store.ts';
import { MOD_KEY } from '../editor/keys.ts';

const LAYOUT_OPTIONS = Object.values(LAYOUTS).map((layout) => ({
  value: layout.id,
  label: layout.label,
}));

/** Screen name, open, new, save, undo and redo, and layout. */
export function Toolbar() {
  const store = useEditorStore();
  const screenName = useEditor((state) => state.screenName);
  const layout = useEditor((state) => state.spec.layout);
  const dirty = useEditor(isDirty);
  const canUndo = useEditor((state) => state.past.length > 0);
  const canRedo = useEditor((state) => state.future.length > 0);
  const [screens, setScreens] = useState<string[]>([]);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();

  const refresh = useCallback(async () => {
    const listed = await api.list();
    if (listed.ok) {
      setScreens(listed.value.map((screen) => screen.name));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nameValid = SCREEN_NAME.test(screenName);
  const nameRef = useRef<HTMLInputElement>(null);

  async function save() {
    if (!nameValid) {
      nameRef.current?.focus();
      setStatus({
        text: 'Name the file first: lowercase letters, digits and dashes, e.g. login',
        error: true,
      });
      return;
    }
    const { spec } = store.getState();
    const saved = await api.save(screenName, spec);
    if (!saved.ok) {
      setStatus({ text: saved.message, error: true });
      return;
    }
    store.getState().markSaved(screenName);
    const count = saved.value.issues.length;
    setStatus({
      text: count === 0 ? 'Saved' : `Saved with ${count} issue${count === 1 ? '' : 's'}`,
    });
    void refresh();
  }

  async function open(name: string | null) {
    if (!name || (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?'))) {
      return;
    }
    const loaded = await api.load(name);
    if (!loaded.ok) {
      setStatus({ text: loaded.message, error: true });
      return;
    }
    store.getState().open(name, loaded.value.spec);
    setStatus({ text: `Opened ${name}` });
  }

  function create() {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) {
      return;
    }
    store.getState().open('', emptySpec());
    setStatus(undefined);
  }

  return (
    <header className="toolbar">
      <div className="toolbar-group">
        <span className="brand">
          <svg width="16" height="20" viewBox="0 0 16 20" aria-hidden>
            <path d="M1 1h14v18H1z" fill="var(--sb-vermilion)" />
            <path d="M1 13h14" stroke="var(--sb-ink)" strokeWidth="1.5" />
            <circle cx="8" cy="16" r="1.25" fill="var(--sb-ink)" />
          </svg>
          Screen Builder
        </span>
        <TextInput
          size="xs"
          w={168}
          classNames={{ input: 'tb-input' }}
          aria-label="Screen file name"
          placeholder="file name, e.g. login"
          ref={nameRef}
          value={screenName}
          error={screenName !== '' && !nameValid}
          onChange={(event) => store.getState().setScreenName(event.currentTarget.value)}
        />
        <Button
          size="xs"
          color="vermilion"
          leftSection={<IconDeviceFloppy size={14} stroke={2} />}
          disabled={!dirty}
          onClick={() => void save()}
          title={nameValid ? `Save to screens/${screenName}.screen.json` : undefined}
          classNames={{ root: 'tb-save' }}
        >
          Save
        </Button>
        <Select
          size="xs"
          w={150}
          classNames={{ input: 'tb-input' }}
          leftSection={<IconFolderOpen size={14} stroke={1.75} />}
          placeholder="Open"
          aria-label="Open a saved screen"
          data={screens}
          value={null}
          nothingFoundMessage="No saved screens yet"
          onChange={(name) => void open(name)}
          onDropdownOpen={() => void refresh()}
        />
        <Tooltip label="New screen" openDelay={300}>
          <ActionIcon size={30} className="tb-icon" aria-label="New screen" onClick={create}>
            <IconFilePlus size={16} stroke={1.75} />
          </ActionIcon>
        </Tooltip>
      </div>
      <div className="toolbar-group">
        <Tooltip label={`Undo (${MOD_KEY}+Z)`} openDelay={300}>
          <ActionIcon
            size={30}
            className="tb-icon"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={() => store.getState().undo()}
          >
            <IconArrowBackUp size={16} stroke={1.75} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={`Redo (${MOD_KEY}+Shift+Z)`} openDelay={300}>
          <ActionIcon
            size={30}
            className="tb-icon"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={() => store.getState().redo()}
          >
            <IconArrowForwardUp size={16} stroke={1.75} />
          </ActionIcon>
        </Tooltip>
        <SegmentedControl
          size="xs"
          aria-label="Layout"
          classNames={{
            root: 'tb-seg',
            control: 'tb-seg-control',
            indicator: 'tb-seg-indicator',
            label: 'tb-seg-label',
          }}
          data={LAYOUT_OPTIONS}
          value={layout}
          onChange={(next) => store.getState().run({ type: 'setLayout', layout: next })}
        />
      </div>
      <div className="toolbar-group toolbar-status">
        <span
          className="status"
          data-error={status?.error || undefined}
          data-dirty={dirty || undefined}
        >
          {status?.text ??
            (dirty ? 'Unsaved changes' : screenName ? 'All changes saved' : 'Not saved yet')}
        </span>
        {nameValid && !dirty && (
          <Anchor className="tb-link" href={`/view/${screenName}`} target="_blank">
            Live view
            <IconExternalLink size={13} stroke={1.75} />
          </Anchor>
        )}
      </div>
    </header>
  );
}
