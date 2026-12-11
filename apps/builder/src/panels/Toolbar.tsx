import {
  ActionIcon,
  Anchor,
  Button,
  Menu,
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
  IconDownload,
  IconExternalLink,
  IconFilePlus,
  IconFolderOpen,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { emptySpec } from '../catalog.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { isDirty } from '../editor/editor-store.ts';
import { MOD_KEY } from '../editor/keys.ts';
import { loadScreen, useSaveScreen, useScreenList } from '../screens-queries.ts';
import { downloadText } from './download-text.ts';
import { type ExportFormat, exportFile } from './export-file.ts';
import { type ActionStatus, statusLabel } from './status.ts';

const EXPORT_FORMATS: readonly { format: ExportFormat; label: string }[] = [
  { format: 'markdown', label: 'Markdown (.md)' },
  { format: 'tsx', label: 'TSX (.tsx)' },
  { format: 'json', label: 'JSON (.screen.json)' },
];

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
  const spec = useEditor((state) => state.spec);
  const queryClient = useQueryClient();
  const screenList = useScreenList();
  const saveScreen = useSaveScreen();
  const openRequest = useRef(0);
  const [status, setStatus] = useState<ActionStatus>();

  function report(text: string, error?: boolean) {
    setStatus({ text, ...(error ? { error } : {}), spec: store.getState().spec });
  }

  const nameValid = SCREEN_NAME.test(screenName);
  const nameRef = useRef<HTMLInputElement>(null);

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

  async function open(name: string | null) {
    if (!name || (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?'))) {
      return;
    }
    const request = ++openRequest.current;
    try {
      const loaded = await loadScreen(queryClient, name);
      if (request !== openRequest.current) {
        return;
      }
      store.getState().open(name, loaded.spec);
      report(`Opened ${name}`);
    } catch (error) {
      if (request === openRequest.current) {
        report(error instanceof Error ? error.message : String(error), true);
      }
    }
  }

  function create() {
    if (isDirty(store.getState()) && !window.confirm('Discard unsaved changes?')) {
      return;
    }
    openRequest.current++;
    store.getState().open('', emptySpec());
    setStatus(undefined);
  }

  function download(format: ExportFormat) {
    const { spec, issues, screenName } = store.getState();
    downloadText(exportFile(format, { spec, issues, screenName }));
  }

  const label = statusLabel(status, spec, dirty, screenName);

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
          disabled={!dirty || saveScreen.isPending}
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
          data={screenList.data?.map((screen) => screen.name) ?? []}
          value={null}
          nothingFoundMessage={screenList.error?.message ?? 'No saved screens yet'}
          onChange={(name) => void open(name)}
          onDropdownOpen={() => void screenList.refetch()}
        />
        <Tooltip label="New screen" openDelay={300}>
          <ActionIcon size={30} className="tb-icon" aria-label="New screen" onClick={create}>
            <IconFilePlus size={16} stroke={1.75} />
          </ActionIcon>
        </Tooltip>
        <Menu position="bottom-start" withinPortal>
          <Menu.Target>
            <Button
              size="xs"
              variant="default"
              leftSection={<IconDownload size={14} stroke={1.75} />}
              classNames={{ root: 'tb-export' }}
            >
              Export
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {EXPORT_FORMATS.map(({ format, label }) => (
              <Menu.Item key={format} onClick={() => download(format)}>
                {label}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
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
          data-error={label.error || undefined}
          data-dirty={dirty || undefined}
        >
          {label.text}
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
