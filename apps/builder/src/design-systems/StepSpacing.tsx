import type { Dispatch } from 'react';
import { Badge } from '../ui/badge.tsx';
import { Radio } from '../ui/checkbox.tsx';
import { cn } from '../ui/cn.ts';
import { fieldClasses } from '../ui/input.tsx';
import {
  type DraftChoices,
  directionValues,
  exportKey,
  spacingCandidates,
  spacingOf,
} from './draft-file.ts';
import { SpacingPreview } from './preview.tsx';
import { spacingCode } from './spacing-code.ts';
import type { WizardAction, WizardState } from './use-wizard.ts';
import { SectionHead, StepHeading } from './wizard-parts.tsx';

const OPTION =
  'flex cursor-pointer flex-col gap-1.5 rounded-sm border border-ink bg-panel p-3 text-left has-checked:outline-2 has-checked:-outline-offset-3 has-checked:outline-primary';

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
}) {
  return (
    <label className="contents">
      <span className="text-muted-foreground">{label}</span>
      <select
        className={cn(fieldClasses, 'h-7 font-mono text-xs')}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        {options.map((option) => (
          <option key={option || 'none'} value={option}>
            {option || 'none'}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Step 5: how rows and columns are spaced, in the builder and in exported code. */
export function StepSpacing({
  state,
  dispatch,
  choices,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  choices: DraftChoices;
}) {
  const found = state.found;
  if (!found) return null;
  const candidates = spacingCandidates(found.inspection);
  const { spacing } = state;
  const chosen =
    spacing.kind === 'component'
      ? candidates.find((candidate) => candidate.component.name === spacing.component)
      : undefined;
  const first = found.inspection.exports.find((entry) => state.selected.includes(exportKey(entry)));
  const child = first?.name ?? 'Item';
  const values =
    spacing.kind === 'component'
      ? directionValues(chosen?.component.def, spacing.direction)
      : { row: 'row', column: 'column' };
  const asComponent = candidates[0];
  const componentChoice =
    spacing.kind === 'component'
      ? spacing
      : asComponent &&
        ({
          kind: 'component',
          component: asComponent.component.name,
          gap: asComponent.gap,
          direction: asComponent.direction,
        } as const);
  const componentSpacing = componentChoice
    ? spacingOf({ ...choices, spacing: componentChoice })
    : undefined;

  function chooseComponent(name: string) {
    const candidate = candidates.find((item) => item.component.name === name);
    if (candidate)
      dispatch({
        type: 'spacing',
        spacing: {
          kind: 'component',
          component: name,
          gap: candidate.gap,
          direction: candidate.direction,
        },
      });
  }

  return (
    <>
      <StepHeading title="Spacing">
        Rows and columns on a screen need something to space them. Pick how exported code should do
        it.
      </StepHeading>
      <fieldset className="mb-4 grid grid-cols-2 gap-3">
        <legend className="sr-only">Spacing</legend>
        <label
          className={cn(OPTION, !asComponent && 'cursor-not-allowed border-ink/30 text-ink/50')}
        >
          <span className="flex items-center gap-2.5">
            <Radio
              name="spacing"
              disabled={!asComponent}
              checked={spacing.kind === 'component'}
              onChange={() => asComponent && chooseComponent(asComponent.component.name)}
            />
            <span className="text-[13.5px] font-semibold">Use a component</span>
            {asComponent && state.spacing.kind === 'component' && (
              <Badge variant="outline" className="ml-auto">
                Suggested
              </Badge>
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            {asComponent
              ? "Your library's own layout component. Exported code reads like your team wrote it."
              : 'No component with a gap prop was found.'}
          </span>
          {spacing.kind === 'component' && chosen && (
            <span className="mt-1.5 grid w-full grid-cols-[130px_1fr] items-center gap-x-3 gap-y-1.5 border-t border-ink/25 pt-2.5 text-[13px]">
              <Select
                label="Component"
                value={spacing.component}
                onChange={chooseComponent}
                options={candidates.map((item) => item.component.name)}
              />
              <Select
                label="Gap prop"
                value={spacing.gap}
                onChange={(gap) => dispatch({ type: 'spacing', spacing: { ...spacing, gap } })}
                options={Object.keys(chosen.component.def?.props ?? {}).filter((name) =>
                  /gap|spac/i.test(name),
                )}
              />
              <label className="contents">
                <span className="text-muted-foreground">Pixels per unit</span>
                <span className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    className={cn(fieldClasses, 'h-7 w-20 font-mono text-xs')}
                    aria-label="Pixels in one unit of the gap prop"
                    value={spacing.gapUnit ?? 1}
                    onChange={(event) => {
                      const unit = Number(event.currentTarget.value);
                      dispatch({
                        type: 'spacing',
                        spacing: { ...spacing, gapUnit: unit > 0 ? unit : 1 },
                      });
                    }}
                  />
                  <span className="text-xs text-muted-foreground">
                    1 when the prop takes px; 8 when it counts units of the theme's spacing
                  </span>
                </span>
              </label>
              <Select
                label="Direction prop"
                value={spacing.direction}
                onChange={(direction) =>
                  dispatch({ type: 'spacing', spacing: { ...spacing, direction } })
                }
                options={[
                  '',
                  ...Object.keys(chosen.component.def?.props ?? {}).filter((name) =>
                    /direction|orient/i.test(name),
                  ),
                ]}
              />
            </span>
          )}
        </label>
        <label className={OPTION}>
          <span className="flex items-center gap-2.5">
            <Radio
              name="spacing"
              checked={spacing.kind === 'flex'}
              onChange={() => dispatch({ type: 'spacing', spacing: { kind: 'flex' } })}
            />
            <span className="text-[13.5px] font-semibold">Plain CSS flex</span>
          </span>
          <span className="text-xs text-muted-foreground">
            A <code className="font-mono">div</code> with{' '}
            <code className="font-mono">display: flex</code>. Needs nothing from the library.
          </span>
        </label>
      </fieldset>
      {chosen && state.selected.includes(exportKey(chosen.component)) && (
        <p role="status" className="mb-4 text-xs text-danger">
          {chosen.component.name} is also ticked in step 3, so designers would see it next to the
          built-in Stack that writes it. Untick it there unless they need its other props.
        </p>
      )}

      <SectionHead>What it looks like</SectionHead>
      <div className="grid grid-cols-2 gap-5">
        {(['row', 'column'] as const).map((mode) => (
          <div key={mode}>
            <p className="mb-1.5 font-mono text-[11px] font-semibold text-muted-foreground">
              {mode.toUpperCase()} · gap 12
            </p>
            <SpacingPreview
              key={`${mode}-${JSON.stringify(spacing)}`}
              reportId={`spacing-${mode}`}
              entry={chosen?.component}
              gap={spacing.kind === 'component' ? spacing.gap : ''}
              gapUnit={spacing.kind === 'component' ? (spacing.gapUnit ?? 1) : 1}
              direction={spacing.kind === 'component' ? spacing.direction : ''}
              mode={mode}
              values={values}
            />
          </div>
        ))}
      </div>

      <SectionHead>The TSX it writes</SectionHead>
      <div className="grid grid-cols-2 gap-5">
        {[
          {
            label: 'Use a component',
            spacing: componentSpacing,
            active: spacing.kind === 'component',
          },
          {
            label: 'Plain CSS flex',
            spacing: { kind: 'flex' } as const,
            active: spacing.kind === 'flex',
          },
        ].map(({ label, spacing: written, active }) => (
          <div key={label}>
            <p className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-mono">{label}</span>
              {active && <Badge variant="outline">Chosen</Badge>}
            </p>
            <pre className="overflow-auto rounded-sm bg-ink p-3 font-mono text-xs leading-[1.55] text-paper">
              {written
                ? spacingCode(written, found.link.packageName, 'row', child)
                : 'No layout component to write.'}
            </pre>
          </div>
        ))}
      </div>
    </>
  );
}
