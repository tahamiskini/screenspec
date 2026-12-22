import { componentStates, failingState } from '@screen-builder/adapter-generic/suggest';
import { IconSearch } from '@tabler/icons-react';
import { type Dispatch, useState } from 'react';
import type { InspectedExport } from '../design-systems-api.ts';
import { Button } from '../ui/button.tsx';
import { Checkbox } from '../ui/checkbox.tsx';
import { cn } from '../ui/cn.ts';
import { Input } from '../ui/input.tsx';
import { exportKey, listedExports } from './draft-file.ts';
import { ComponentPreview } from './preview.tsx';
import type { RenderReport, WizardAction, WizardState } from './use-wizard.ts';
import { StateBadge, StepHeading } from './wizard-parts.tsx';

function ComponentCard({
  entry,
  selected,
  report,
  themeKey,
  onToggle,
}: {
  entry: InspectedExport;
  selected: boolean;
  report: RenderReport | undefined;
  themeKey: string;
  onToggle: (on: boolean) => void;
}) {
  const key = exportKey(entry);
  const states = componentStates({
    name: entry.name,
    module: entry.module,
    inspected: entry,
    renders: report,
  });
  const why = failingState(states)?.reason;
  return (
    <li
      className={cn(
        'flex flex-col rounded-sm border border-ink bg-panel',
        selected && 'outline-2 -outline-offset-2 outline-primary',
      )}
    >
      <label className="flex items-center gap-2 px-3 pt-2.5 pb-2">
        <Checkbox checked={selected} onChange={(event) => onToggle(event.currentTarget.checked)} />
        <span className="font-mono text-xs font-semibold">{entry.name}</span>
        {entry.module !== entry.name && <span className="sr-only"> from {entry.module}</span>}
      </label>
      <div className="mx-3 min-h-[62px]">
        {entry.propsRead || entry.valueKind === 'component' ? (
          <ComponentPreview key={themeKey} entry={entry} reportId={key} />
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1 px-3 pt-2 pb-2.5">
        <StateBadge label="found" state={states.found} />
        <StateBadge label="types read" state={states.types} />
        <StateBadge label="import resolves" state={states.import} />
        <StateBadge label="renders" state={states.renders} />
      </div>
      {why && (
        <p className="mx-3 mb-2.5 text-xs text-muted-foreground">{why} It stays selectable.</p>
      )}
    </li>
  );
}

/** Step 3: which exports designers get, each drawn live with its four states. */
export function StepPick({
  state,
  dispatch,
  reports,
  themeKey,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  reports: Readonly<Record<string, RenderReport>>;
  themeKey: string;
}) {
  const [search, setSearch] = useState('');
  const inspection = state.found?.inspection;
  if (!inspection) return null;
  const components = listedExports(inspection);
  const needle = search.trim().toLowerCase();
  const shown = components.filter((entry) => entry.name.toLowerCase().includes(needle));
  const selected = new Set(state.selected);
  const rendering = components.filter((entry) => reports[exportKey(entry)] === true).map(exportKey);

  return (
    <>
      <StepHeading title="Pick components">
        Tick the ones designers get. Each is drawn live, so you can see what you are handing over. A
        component that doesn't draw yet stays selectable.
      </StepHeading>
      <div className="mb-3 flex items-center gap-3">
        <div className="relative flex-1">
          <IconSearch
            size={14}
            aria-hidden
            className="pointer-events-none absolute top-[9px] left-[9px] text-muted-foreground"
          />
          <Input
            className="pl-[30px]"
            aria-label="Search exports"
            placeholder={`Search ${components.length} components`}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </div>
        <span className="text-xs whitespace-nowrap text-muted-foreground" aria-live="polite">
          {state.selected.length} of {components.length} selected
        </span>
        <Button
          className="h-7 px-2.5"
          disabled={state.selected.length === 0}
          onClick={() => dispatch({ type: 'select-none' })}
        >
          Select none
        </Button>
        <Button
          className="h-7 px-2.5"
          disabled={rendering.length === 0}
          onClick={() => dispatch({ type: 'select', keys: rendering })}
        >
          Select all that render
        </Button>
      </div>
      <p className="mb-3 flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
        Four checks per component: found, types read, import resolves, renders. A dashed one is not
        met yet.
      </p>
      {shown.length === 0 && (
        <p className="text-[13px] text-muted-foreground">No component matches “{search}”.</p>
      )}
      <ul aria-label="Components" className="grid grid-cols-2 gap-3">
        {shown.map((entry) => (
          <ComponentCard
            key={exportKey(entry)}
            entry={entry}
            selected={selected.has(exportKey(entry))}
            report={reports[exportKey(entry)]}
            themeKey={themeKey}
            onToggle={(on) => dispatch({ type: 'toggle', key: exportKey(entry), on })}
          />
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        Showing {shown.length} of {inspection.exports.length} exports. Hooks, types and helpers are
        hidden.
      </p>
    </>
  );
}
