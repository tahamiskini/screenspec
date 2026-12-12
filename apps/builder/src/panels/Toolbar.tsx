import { IconArrowBackUp, IconArrowForwardUp, IconFilePlus } from '@tabler/icons-react';
import { MOD_KEY } from '../editor/keys.ts';
import { Button } from '../ui/button.tsx';
import { DropdownMenuItem } from '../ui/dropdown-menu.tsx';
import { Input } from '../ui/input.tsx';
import { useMediaQuery } from '../ui/use-media-query.ts';
import { EXPORT_FORMATS } from './export-file.ts';
import { OpenScreen } from './OpenScreen.tsx';
import {
  Brand,
  ExportMenu,
  LayoutSwitch,
  LiveViewLink,
  Tip,
  ToolbarDivider,
} from './toolbar-parts.tsx';
import { useToolbar } from './use-toolbar.ts';

/** Screen name, open, new, save, undo and redo, layout, export and live view. */
export function Toolbar() {
  const toolbar = useToolbar();
  const collapsed = useMediaQuery('(max-width: 1200px)');
  const { screenName, nameValid, dirty, label } = toolbar;

  return (
    <header className="col-span-3 flex min-w-0 items-center gap-4 border-b border-ink bg-background px-4 max-[1200px]:gap-3">
      <Brand />
      <div className="flex flex-none items-center gap-1">
        <span className="text-[13px] text-muted-foreground">screens /</span>
        <Input
          ref={toolbar.nameRef}
          aria-label="Screen file name"
          placeholder="file name, e.g. login"
          value={screenName}
          aria-invalid={screenName !== '' && !nameValid ? true : undefined}
          onChange={(event) => toolbar.setScreenName(event.currentTarget.value)}
          className="h-6 w-auto max-w-[28ch] min-w-[12ch] border-transparent bg-transparent px-1.5 text-[15px] font-semibold field-sizing-content hover:border-ink/40 focus-visible:bg-panel"
        />
        {dirty && (
          <span
            title="Unsaved changes"
            aria-hidden
            className="size-[7px] rounded-full bg-unsaved"
          />
        )}
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-2 max-[1200px]:gap-1.5">
        <OpenScreen
          className="flex-[0_1_200px]"
          names={toolbar.savedScreens}
          emptyMessage={toolbar.savedScreensError ?? 'No saved screens yet'}
          onOpenChange={(open) => open && toolbar.refreshSavedScreens()}
          onValueChange={toolbar.open}
        />
        <Tip label="New screen">
          <Button size="icon" aria-label="New screen" onClick={toolbar.create}>
            <IconFilePlus size={16} stroke={1.75} aria-hidden />
          </Button>
        </Tip>
        <LayoutSwitch value={toolbar.layout} onValueChange={toolbar.setLayout} />
        <ToolbarDivider />
        <Tip label={`Undo (${MOD_KEY}+Z)`}>
          <Button size="icon" aria-label="Undo" disabled={!toolbar.canUndo} onClick={toolbar.undo}>
            <IconArrowBackUp size={16} stroke={1.75} aria-hidden />
          </Button>
        </Tip>
        <Tip label={`Redo (${MOD_KEY}+Shift+Z)`}>
          <Button size="icon" aria-label="Redo" disabled={!toolbar.canRedo} onClick={toolbar.redo}>
            <IconArrowForwardUp size={16} stroke={1.75} aria-hidden />
          </Button>
        </Tip>
        <ExportMenu collapsed={collapsed}>
          {EXPORT_FORMATS.map(({ format, label }) => (
            <DropdownMenuItem key={format} onSelect={() => toolbar.download(format)}>
              {label}
            </DropdownMenuItem>
          ))}
        </ExportMenu>
        {nameValid && !dirty && <LiveViewLink collapsed={collapsed} href={`/view/${screenName}`} />}
        <Button
          variant="highlight"
          disabled={!dirty || toolbar.saving}
          onClick={toolbar.save}
          title={nameValid ? `Save to screens/${screenName}.screen.json` : undefined}
        >
          Save
        </Button>
        <span
          className="status min-w-0 max-w-40 shrink truncate text-xs leading-tight text-muted-foreground data-[error]:text-danger"
          title={label.text}
          data-e2e="toolbar:status"
          data-error={label.error || undefined}
          data-dirty={dirty || undefined}
        >
          {label.text}
        </span>
      </div>
    </header>
  );
}
