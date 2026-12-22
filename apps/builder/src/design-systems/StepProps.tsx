import { suggestAllowedValues } from '@screen-builder/adapter-generic/suggest';
import type { PropDef } from '@screen-builder/catalog';
import { type Dispatch, useState } from 'react';
import type { InspectedExport, PartSuggestion } from '../design-systems-api.ts';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { Checkbox } from '../ui/checkbox.tsx';
import { cn } from '../ui/cn.ts';
import { Switch } from '../ui/switch.tsx';
import {
  type DraftModel,
  defaultOn,
  defaultRules,
  droppedByRules,
  exportKey,
  hasOpenEnum,
  typeText,
} from './draft-file.ts';
import type { WizardAction, WizardState } from './use-wizard.ts';
import { Card, Code, SectionHead, StepHeading } from './wizard-parts.tsx';

function note(name: string, prop: PropDef): string | undefined {
  if (name === 'children' || prop.type.kind === 'node') return 'Shown as the Content field';
  if (prop.type.kind === 'boolean') return 'On or off';
  if (prop.type.kind === 'opaque' && prop.type.reason === 'callback')
    return "Functions can't be set in a design";
  if (['asChild', 'as', 'component', 'render'].includes(name))
    return 'Developer-only. Decide: switch on to expose.';
  return undefined;
}

function PropRow({
  entry,
  name,
  prop,
  on,
  closed,
  dispatch,
}: {
  entry: InspectedExport;
  name: string;
  prop: PropDef;
  on: boolean;
  closed: boolean;
  dispatch: Dispatch<WizardAction>;
}) {
  const allowed = suggestAllowedValues(prop, entry.storyArgs?.[name]);
  const open = hasOpenEnum(prop.type);
  return (
    <li
      className={cn(
        'grid grid-cols-[44px_1.2fr_1.1fr_2fr] items-center gap-3.5 border-b border-ink/25 px-3 py-2.5 last:border-b-0',
        !on && '[&_.dim]:opacity-50',
      )}
    >
      <Switch
        aria-label={`Designers can set ${name}`}
        checked={on}
        onCheckedChange={(checked) =>
          dispatch({ type: 'prop', component: entry.name, prop: name, on: checked })
        }
      />
      <span className="dim font-mono text-xs font-medium">{name}</span>
      <span
        className="dim truncate font-mono text-xs text-muted-foreground"
        title={typeText(prop.type)}
      >
        {typeText(prop.type)}
      </span>
      <div className="dim flex flex-wrap items-center gap-1.5">
        {allowed.values.map((value) => (
          <span
            key={value}
            className="inline-flex h-[22px] items-center rounded-full border border-ink bg-panel px-2.5 font-mono text-xs"
          >
            {value}
          </span>
        ))}
        {open && (
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              aria-label={`Close the list of ${name} to these values`}
              checked={closed}
              onChange={(event) =>
                dispatch({
                  type: 'close',
                  component: entry.name,
                  prop: name,
                  closed: event.currentTarget.checked,
                })
              }
            />
            Only these
          </label>
        )}
        {allowed.values.length === 0 && (
          <span className="text-xs text-muted-foreground">{note(name, prop)}</span>
        )}
      </div>
    </li>
  );
}

function Parts({
  parts,
  state,
  dispatch,
}: {
  parts: readonly PartSuggestion[];
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
}) {
  if (parts.length === 0) return null;
  return (
    <>
      <SectionHead>Parts</SectionHead>
      <ul className="flex flex-col gap-2">
        {parts.map((part) => {
          const choice = state.partChoices[part.name];
          const label = part.member ? `${part.owner}.${part.member}` : part.name;
          return (
            <li key={part.name}>
              <Card className="flex items-center gap-3">
                <p className="flex-1 text-[13px]">
                  <span className="font-mono text-xs">{label}</span> goes inside{' '}
                  <span className="font-mono text-xs">{part.owner}</span>
                  <span className="block text-xs text-muted-foreground">
                    Found as{' '}
                    {part.via === 'static' ? 'a sub-component' : 'a component named after it'}.
                    Designers can add it only inside a {part.owner}.
                  </span>
                  {choice === true && (
                    <label className="mt-1.5 flex items-center gap-2 text-xs">
                      <Checkbox
                        aria-label={`Draw ${label} without a wrapper`}
                        checked={state.bareParts[part.name] === true}
                        onChange={(event) =>
                          dispatch({
                            type: 'bare-part',
                            part: part.name,
                            on: event.currentTarget.checked,
                          })
                        }
                      />
                      <span>
                        No wrapper on the canvas, for a part whose styles depend on its place (such
                        as <Code>:last-child</Code>). It must pass <Code>ref</Code> and DOM props
                        on.
                      </span>
                    </label>
                  )}
                </p>
                {choice === true && <Badge variant="outline">Confirmed</Badge>}
                {choice === false && <Badge variant="outline">Rejected</Badge>}
                <Button
                  className="h-7 px-2.5"
                  aria-pressed={choice === true}
                  aria-label={`Confirm ${label} as a part of ${part.owner}`}
                  onClick={() =>
                    dispatch({
                      type: 'part',
                      part: part.name,
                      choice: choice === true ? undefined : true,
                    })
                  }
                >
                  Confirm
                </Button>
                <Button
                  className="h-7 px-2.5"
                  aria-pressed={choice === false}
                  aria-label={`Reject ${label} as a part of ${part.owner}`}
                  onClick={() =>
                    dispatch({
                      type: 'part',
                      part: part.name,
                      choice: choice === false ? undefined : false,
                    })
                  }
                >
                  Reject
                </Button>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ComponentProps({
  entry,
  model,
  state,
  dispatch,
}: {
  entry: InspectedExport;
  model: DraftModel;
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
}) {
  const [reviewing, setReviewing] = useState(false);
  const props = Object.entries(entry.def?.props ?? {});
  const rules = defaultRules(Object.values(model.defs));
  const inherited = props.filter(([name, prop]) => droppedByRules(prop, name, rules));
  const own = props.filter(([name, prop]) => !droppedByRules(prop, name, rules));
  const choices = state.propChoices[entry.name] ?? {};
  const overrides = model.file.curation.overrides[entry.name];
  const parts = model.suggestedParts.filter((part) => part.owner === entry.name);

  return (
    <>
      <Card className="p-0">
        <div className="flex items-center justify-between border-b border-ink px-3 py-2.5">
          <h3 className="text-[15px] font-semibold">{entry.name}</h3>
          <span className="font-mono text-xs text-muted-foreground">{entry.module}</span>
        </div>
        {own.length === 0 && (
          <p className="px-3 py-3 text-[13px] text-muted-foreground">
            {entry.propsRead
              ? 'No props to set.'
              : (entry.propsReason ?? 'No props type was found.')}
          </p>
        )}
        <ul aria-label={`Props of ${entry.name}`}>
          {own.map(([name, prop]) => (
            <PropRow
              key={name}
              entry={entry}
              name={name}
              prop={prop}
              on={choices[name] ?? defaultOn(name, prop)}
              closed={overrides?.closeEnums?.includes(name) ?? false}
              dispatch={dispatch}
            />
          ))}
        </ul>
        {inherited.length > 0 && (
          <div className="border-t border-ink/25 bg-desk/45">
            <div className="flex items-center justify-between px-3 py-2.5 text-[13px]">
              <span>
                <b className="font-semibold">{inherited.length} inherited HTML props dropped</b>{' '}
                <span className="text-muted-foreground">
                  (<Code>data-*</Code>, <Code>aria-*</Code>, <Code>on*</Code>)
                </span>
              </span>
              <button
                type="button"
                className="cursor-pointer text-[13px] underline underline-offset-2 hover:text-primary"
                aria-expanded={reviewing}
                onClick={() => setReviewing(!reviewing)}
              >
                {reviewing ? 'Hide the list' : `Review the ${inherited.length}`}
              </button>
            </div>
            {reviewing && (
              <ul aria-label={`Dropped props of ${entry.name}`} className="px-3 pb-2.5">
                {inherited.map(([name]) => (
                  <li key={name} className="flex items-center gap-2.5 py-1">
                    <Switch
                      aria-label={`Keep ${name}`}
                      checked={choices[name] === true}
                      onCheckedChange={(checked) =>
                        dispatch({ type: 'prop', component: entry.name, prop: name, on: checked })
                      }
                    />
                    <span className="font-mono text-xs">{name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
      <Parts parts={parts} state={state} dispatch={dispatch} />
    </>
  );
}

/** Step 4: which props designers can set, per chosen component. */
export function StepProps({
  state,
  dispatch,
  model,
  openCounts,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  model: DraftModel;
  openCounts: Readonly<Record<string, number>>;
}) {
  const [current, setCurrent] = useState<string>();
  const chosen = (state.found?.inspection.exports ?? []).filter((entry) =>
    state.selected.includes(exportKey(entry)),
  );
  const entry = chosen.find((candidate) => candidate.name === current) ?? chosen[0];
  const total = Object.values(openCounts).reduce((sum, count) => sum + count, 0);

  return (
    <>
      <StepHeading title="Props">
        Switch on what designers can set. Allowed values are filled in from your types; an open list
        can be closed to exactly these values.
      </StepHeading>
      {!entry ? (
        <p className="text-[13px] text-muted-foreground">
          No components are picked. Go back to step 3.
        </p>
      ) : (
        <div className="grid grid-cols-[230px_1fr] items-start gap-5">
          <nav aria-label="Selected components">
            <ul className="rounded-sm border border-ink bg-panel p-1">
              {chosen.map((candidate) => (
                <li key={exportKey(candidate)}>
                  <button
                    type="button"
                    aria-current={candidate.name === entry.name ? 'true' : undefined}
                    onClick={() => setCurrent(candidate.name)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-left text-[13.5px] hover:bg-desk aria-[current=true]:bg-desk aria-[current=true]:font-semibold"
                  >
                    {candidate.name}
                    <Badge variant="secondary" className="font-medium">
                      {openCounts[candidate.name] ?? 0} open
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              {total} open decisions. They are fine to leave: unset props stay off.
            </p>
          </nav>
          <div>
            <ComponentProps
              key={entry.name}
              entry={entry}
              model={model}
              state={state}
              dispatch={dispatch}
            />
          </div>
        </div>
      )}
    </>
  );
}
