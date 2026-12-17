import { IconArrowBackUp, IconArrowForwardUp, IconStack2 } from '@tabler/icons-react';
import { MOD_KEY } from '../editor/keys.ts';
import { Link, navigate } from '../router.tsx';
import { Button } from '../ui/button.tsx';
import { DropdownMenuItem } from '../ui/dropdown-menu.tsx';
import { Input } from '../ui/input.tsx';
import { useMediaQuery } from '../ui/use-media-query.ts';
import { EXPORT_FORMATS } from './export-file.ts';
import { NewScreen } from './NewScreen.tsx';
import { OpenScreen } from './OpenScreen.tsx';
import {
  Brand,
  CompareLink,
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
  const compact = useMediaQuery('(max-width: 1100px)');
  const { screenName, nameValid, dirty, label } = toolbar;

  return (
    // overflow-x-auto is the last resort below 900px; the items above give way well before it.
    <header className="col-span-3 flex min-w-0 items-center gap-4 overflow-x-auto border-b border-ink bg-background px-4 max-[1200px]:gap-3 max-[1000px]:gap-2">
      <Brand />
      <div className="flex min-w-0 flex-[0_1_auto] items-center gap-1">
        <span className="text-[13px] text-muted-foreground max-[1000px]:hidden">screens /</span>
        <Input
          ref={toolbar.nameRef}
          aria-label="Screen file name"
          placeholder="file name, e.g. login"
          value={screenName}
          aria-invalid={screenName !== '' && !nameValid ? true : undefined}
          onChange={(event) => toolbar.setScreenName(event.currentTarget.value)}
          className="h-6 w-auto max-w-[28ch] min-w-[8ch] border-transparent bg-transparent px-1.5 text-[15px] font-semibold field-sizing-content hover:border-ink/40 focus-visible:bg-panel"
        />
        {dirty && (
          <span
            title="Unsaved changes"
            aria-hidden
            className="size-[7px] rounded-full bg-unsaved"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 max-[1200px]:gap-1.5">
        <OpenScreen
          className="flex-[0_1_200px] max-[1000px]:w-[34px] max-[1000px]:min-w-0 max-[1000px]:flex-none max-[1000px]:justify-center max-[1000px]:px-0 max-[1000px]:[&>span]:hidden"
          screens={toolbar.savedScreens}
          emptyMessage={toolbar.savedScreensError ?? 'No saved screens yet'}
          onOpenChange={(open) => open && toolbar.refreshSavedScreens()}
          onValueChange={toolbar.open}
        />
        <NewScreen
          choices={toolbar.newChoices}
          onCreate={toolbar.create}
          onAddDesignSystem={() => toolbar.confirmLeave() && navigate('/design-systems/new')}
        />
        <Tip label="Design systems">
          <Button asChild size="icon">
            <Link
              href="/design-systems"
              aria-label="Design systems"
              onClick={(event) => {
                if (!toolbar.confirmLeave()) event.preventDefault();
              }}
            >
              <IconStack2 size={16} stroke={1.75} aria-hidden />
            </Link>
          </Button>
        </Tip>
        <LayoutSwitch compact={compact} value={toolbar.layout} onValueChange={toolbar.setLayout} />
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
        {nameValid && !dirty && <CompareLink href={`/view/${screenName}?compare`} />}
        <Button
          variant="highlight"
          disabled={!dirty || toolbar.saving}
          onClick={toolbar.save}
          title={nameValid ? `Save to screens/${screenName}.screen.json` : undefined}
        >
          Save
        </Button>
        <span
          className="status min-w-0 max-w-40 shrink truncate text-xs leading-tight text-muted-foreground max-[1100px]:not-data-[error]:hidden data-[conflict]:max-w-64 data-[conflict]:whitespace-normal data-[error]:text-danger"
          title={label.text}
          data-e2e="toolbar:status"
          data-error={label.error || undefined}
          data-conflict={toolbar.changedOnDisk || undefined}
          data-dirty={dirty || undefined}
        >
          {label.text}
        </span>
        {toolbar.changedOnDisk && <Button onClick={toolbar.reload}>Reload</Button>}
      </div>
    </header>
  );
}
