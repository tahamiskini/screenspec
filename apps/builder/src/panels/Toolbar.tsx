import {
  ActionIcon,
  Button,
  Menu,
  SegmentedControl,
  Select,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { SCREEN_NAME } from '@screen-builder/screens-store/browser';
import { LAYOUTS } from '@screen-builder/spec';
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconDownload,
  IconExternalLink,
  IconFilePlus,
  IconLayoutDashboard,
  IconSearch,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { emptySpec } from '../catalog.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { isDirty } from '../editor/editor-store.ts';
import { MOD_KEY } from '../editor/keys.ts';
import { loadScreen, useSaveScreen, useScreenList } from '../screens-queries.ts';
import { collapsibleButton, dropdownClassNames, outlineButton } from './chrome.ts';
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
  // Matches the breakpoint in builder.css where Export and Live view lose their text.
  const narrow = useMediaQuery('(max-width: 1200px)') ?? false;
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
      <div className="brand">
        <span className="logo" aria-hidden>
          <IconLayoutDashboard size={14} stroke={2} />
        </span>
        <span className="brand-name">Screen Builder</span>
      </div>
      <div className="crumb">
        <span className="crumb-path">screens /</span>
        <div className="crumb-name">
          <TextInput
            size="xs"
            className="crumb-field"
            classNames={{ input: 'crumb-input' }}
            aria-label="Screen file name"
            placeholder="file name, e.g. login"
            ref={nameRef}
            value={screenName}
            error={screenName !== '' && !nameValid}
            onChange={(event) => store.getState().setScreenName(event.currentTarget.value)}
          />
          {dirty && <span className="dirty-dot" title="Unsaved changes" aria-hidden />}
        </div>
      </div>
      <div className="toolbar-group toolbar-end">
        <Select
          size="xs"
          className="tb-open"
          searchable
          classNames={{ input: 'tb-input', ...dropdownClassNames }}
          leftSection={<IconSearch size={14} stroke={1.75} />}
          placeholder="Open a saved screen"
          aria-label="Open a saved screen"
          data={screenList.data?.map((screen) => screen.name) ?? []}
          value={null}
          nothingFoundMessage={screenList.error?.message ?? 'No saved screens yet'}
          onChange={(name) => void open(name)}
          onDropdownOpen={() => void screenList.refetch()}
        />
        <Tooltip label="New screen" openDelay={300}>
          <ActionIcon
            variant="default"
            size={34}
            classNames={outlineButton}
            aria-label="New screen"
            onClick={create}
          >
            <IconFilePlus size={16} stroke={1.75} />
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
        <span className="toolbar-divider" aria-hidden />
        <Tooltip label={`Undo (${MOD_KEY}+Z)`} openDelay={300}>
          <ActionIcon
            variant="default"
            size={34}
            classNames={outlineButton}
            aria-label="Undo"
            disabled={!canUndo}
            onClick={() => store.getState().undo()}
          >
            <IconArrowBackUp size={16} stroke={1.75} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={`Redo (${MOD_KEY}+Shift+Z)`} openDelay={300}>
          <ActionIcon
            variant="default"
            size={34}
            classNames={outlineButton}
            aria-label="Redo"
            disabled={!canRedo}
            onClick={() => store.getState().redo()}
          >
            <IconArrowForwardUp size={16} stroke={1.75} />
          </ActionIcon>
        </Tooltip>
        <Menu position="bottom-end" withinPortal classNames={dropdownClassNames}>
          <Menu.Target>
            <Tooltip label="Export" openDelay={300} disabled={!narrow}>
              <Button
                size="xs"
                variant="default"
                aria-label="Export"
                leftSection={<IconDownload size={14} stroke={1.75} />}
                classNames={collapsibleButton}
              >
                Export
              </Button>
            </Tooltip>
          </Menu.Target>
          <Menu.Dropdown>
            {EXPORT_FORMATS.map(({ format, label }) => (
              <Menu.Item key={format} onClick={() => download(format)}>
                {label}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
        {nameValid && !dirty && (
          <Tooltip label="Live view" openDelay={300} disabled={!narrow}>
            <Button
              component="a"
              href={`/view/${screenName}`}
              target="_blank"
              size="xs"
              variant="default"
              aria-label="Live view"
              classNames={collapsibleButton}
              rightSection={<IconExternalLink size={14} stroke={1.75} />}
            >
              Live view
            </Button>
          </Tooltip>
        )}
        <Button
          size="xs"
          disabled={!dirty || saveScreen.isPending}
          onClick={() => void save()}
          title={nameValid ? `Save to screens/${screenName}.screen.json` : undefined}
          classNames={{ root: 'tb-save' }}
        >
          Save
        </Button>
        <span
          className="status"
          title={label.text}
          data-error={label.error || undefined}
          data-dirty={dirty || undefined}
        >
          {label.text}
        </span>
      </div>
    </header>
  );
}
