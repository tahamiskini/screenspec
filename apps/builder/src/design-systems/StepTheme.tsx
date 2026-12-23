import { type ProviderNeed, suggestedProvider } from '@screen-builder/adapter-generic/suggest';
import { IconCheck, IconPlus, IconTrash } from '@tabler/icons-react';
import { type Dispatch, useState } from 'react';
import { useStartFrame } from '../design-systems-queries.ts';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { Checkbox, Radio } from '../ui/checkbox.tsx';
import { Input } from '../ui/input.tsx';
import { exportKey, frameTemplate } from './draft-file.ts';
import { ComponentPreview } from './preview.tsx';
import type { RenderReport, WizardAction, WizardState } from './use-wizard.ts';
import { Card, Code, SectionHead, StepHeading } from './wizard-parts.tsx';

function FrameTemplate({
  state,
  dispatch,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
}) {
  const [copied, setCopied] = useState(false);
  const start = useStartFrame();
  const inspection = state.found?.inspection;
  if (!inspection) return null;
  const link = state.found?.link;
  const text = frameTemplate(inspection, link && 'dependencies' in link ? link.dependencies : []);
  // An npm install leaves a draft folder; any other source has none until the last step
  const canWrite = state.found?.link.npm !== undefined;
  const written = state.frameFile !== undefined;
  return (
    <div className="mt-3">
      {canWrite ? (
        <p className="mb-2 text-xs text-muted-foreground">
          {written ? (
            <>
              Written to <Code>design-systems/{state.name}/frame.tsx</Code>. Edit it in your editor,
              then reload it here: the samples are drawn inside its <Code>Frame</Code>. It replaces
              the provider fields while it exists, and saving never rewrites it.
            </>
          ) : (
            <>
              The draft folder <Code>design-systems/{state.name}/</Code> exists, so the wizard can
              start <Code>frame.tsx</Code> there from this template. It replaces the provider fields
              while it exists, and saving never rewrites it.
            </>
          )}
        </p>
      ) : (
        <p className="mb-2 text-xs text-muted-foreground">
          Saving does not write a <Code>frame.tsx</Code>. After saving, create{' '}
          <Code>design-systems/{state.name}/frame.tsx</Code> with this text and fill it in; it
          replaces the provider fields while it exists.
        </p>
      )}
      <pre className="overflow-auto rounded-sm bg-ink p-3 font-mono text-xs leading-[1.55] text-paper">
        {text}
      </pre>
      <div className="mt-2 flex gap-2">
        {canWrite && !written && (
          <Button
            className="h-7 px-2.5"
            disabled={start.isPending}
            onClick={() =>
              start.mutate(
                { name: state.name, text },
                { onSuccess: (done) => dispatch({ type: 'frame-file', file: done.file }) },
              )
            }
          >
            {start.isPending ? 'Writing…' : 'Write frame.tsx'}
          </Button>
        )}
        {written && (
          <Button className="h-7 px-2.5" onClick={() => dispatch({ type: 'frame-reload' })}>
            Reload frame.tsx
          </Button>
        )}
        <Button
          className="h-7 px-2.5"
          onClick={() => {
            void navigator.clipboard?.writeText(text);
            setCopied(true);
          }}
        >
          {copied ? 'Copied' : 'Copy template'}
        </Button>
      </div>
      {start.error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {start.error.message}
        </p>
      )}
    </div>
  );
}

function PreviewSide({
  state,
  reports,
  themeKey,
}: {
  state: WizardState;
  reports: Readonly<Record<string, RenderReport>>;
  themeKey: string;
}) {
  const entry =
    state.found?.inspection.exports.find(
      (candidate) =>
        candidate.valueKind === 'component' && candidate.propsRead && candidate.name === 'Button',
    ) ??
    state.found?.inspection.exports.find(
      (candidate) => candidate.valueKind === 'component' && candidate.propsRead,
    );
  if (!entry) return <p className="text-xs text-muted-foreground">No component to draw yet.</p>;
  const key = exportKey(entry);
  const report = reports[key];
  return (
    <div>
      <div className="mb-1.5 flex justify-between font-mono text-[11px] font-semibold text-muted-foreground">
        <span>LIVE PREVIEW</span>
        <span>{entry.name}</span>
      </div>
      {/* The key redraws the sample, and so reports again, when the theme changes */}
      <ComponentPreview key={themeKey} entry={entry} reportId={key} />
      <p className="mt-2 flex gap-1.5 text-xs text-muted-foreground" role="status">
        {report === true && <IconCheck size={14} aria-hidden />}
        {report === true
          ? 'One sample component rendered without errors.'
          : typeof report === 'string'
            ? `The sample did not draw: ${report}`
            : 'Drawing the sample…'}
      </p>
    </div>
  );
}

/** What a provider asks of the person who picks it. */
function providerNote(needs: readonly ProviderNeed[]): string {
  if (needs.length === 0) return 'Component, wraps children';
  const names = needs.map((need) => need.name).join(', ');
  return needs.every((need) => need.plain)
    ? `Component, needs a value for: ${names}`
    : `Component, needs a frame.tsx to pass it: ${names}`;
}

/** Step 2: the provider and CSS the components need before they can draw. */
export function StepTheme({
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
  const inspection = state.found?.inspection;
  if (!inspection) return null;
  const { theme } = state;
  const suggested = suggestedProvider(inspection.providers);

  return (
    <>
      <StepHeading title="Theme and styles">
        A component can't draw before its provider and styles exist, so set these first. The sample
        on the right is the real library.
      </StepHeading>
      <div className="grid grid-cols-[1fr_330px] items-start gap-5">
        <div>
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold">Theme provider</legend>
            <Card className="py-1.5">
              {inspection.providers.map((candidate) => {
                const inCode = candidate.needs?.filter((need) => !need.plain) ?? [];
                const usable = candidate.kind === 'component' && inCode.length === 0;
                return (
                  <label
                    key={candidate.name}
                    className="flex items-center gap-2.5 border-b border-ink/25 py-2 text-[13px] last:border-b-0"
                  >
                    <Radio
                      name="provider"
                      checked={theme.provider === candidate.name}
                      disabled={!usable}
                      onChange={() => dispatch({ type: 'provider', provider: candidate.name })}
                    />
                    <span className="flex-1">
                      <span className="font-mono text-xs">{candidate.name}</span>
                      {candidate === suggested && (
                        <Badge variant="outline" className="ml-1.5">
                          Suggested
                        </Badge>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {candidate.kind === 'component'
                          ? providerNote(candidate.needs ?? [])
                          : candidate.kind === 'value'
                            ? 'A theme object: a frame.tsx passes it to a provider'
                            : 'Returns a theme object: needs a frame.tsx'}
                      </span>
                    </span>
                  </label>
                );
              })}
              <label className="flex items-center gap-2.5 py-2 text-[13px]">
                <Radio
                  name="provider"
                  checked={theme.provider === undefined}
                  onChange={() => dispatch({ type: 'provider', provider: undefined })}
                />
                None, the library needs no provider
              </label>
            </Card>
          </fieldset>

          <SectionHead>Provider props</SectionHead>
          {theme.provider === undefined ? (
            <p className="text-xs text-muted-foreground">Choose a provider to give it props.</p>
          ) : (
            <>
              {theme.props.map((row, index) => (
                <div key={row.id} className="mb-1.5 grid grid-cols-[1fr_1.4fr_34px] gap-2">
                  <Input
                    className="font-mono text-xs"
                    aria-label={`Prop name ${index + 1}`}
                    value={row.key}
                    onChange={(event) =>
                      dispatch({
                        type: 'row',
                        id: row.id,
                        change: { key: event.currentTarget.value },
                      })
                    }
                  />
                  <Input
                    className="font-mono text-xs"
                    aria-label={`Value ${index + 1}`}
                    placeholder='"light" or 12'
                    value={row.value}
                    onChange={(event) =>
                      dispatch({
                        type: 'row',
                        id: row.id,
                        change: { value: event.currentTarget.value },
                      })
                    }
                  />
                  <Button
                    size="icon"
                    aria-label={`Remove prop ${row.key || index + 1}`}
                    onClick={() => dispatch({ type: 'row-remove', id: row.id })}
                  >
                    <IconTrash size={16} stroke={1.75} aria-hidden />
                  </Button>
                </div>
              ))}
              <Button className="h-7 px-2.5" onClick={() => dispatch({ type: 'row-add' })}>
                <IconPlus size={14} stroke={1.75} aria-hidden />
                Add prop
              </Button>
            </>
          )}

          <fieldset className="mt-[22px]">
            <legend className="mb-2 text-[13px] font-semibold">CSS files</legend>
            <Card className="py-1.5">
              {inspection.cssFiles.length === 0 && (
                <p className="py-2 text-xs text-muted-foreground">
                  The package ships no CSS files.
                </p>
              )}
              {inspection.cssFiles.map((css) => (
                <label
                  key={css}
                  className="flex items-center gap-2.5 border-b border-ink/25 py-2 last:border-b-0"
                >
                  <Checkbox
                    checked={theme.css.includes(css)}
                    onChange={(event) =>
                      dispatch({ type: 'css', css, on: event.currentTarget.checked })
                    }
                  />
                  <span className="font-mono text-xs">{css}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    Loaded in the canvas frame
                  </span>
                </label>
              ))}
            </Card>
          </fieldset>

          <SectionHead>Need more than a provider?</SectionHead>
          <Card>
            <div className="flex items-center justify-between gap-3">
              <p className="max-w-[46ch] text-xs text-muted-foreground">
                Custom themes, nested providers or fonts need code. A <Code>frame.tsx</Code> in the
                design system's folder does that.
              </p>
              <Button
                aria-pressed={state.frame}
                onClick={() => dispatch({ type: 'frame', frame: !state.frame })}
              >
                {state.frame ? 'Skip the frame.tsx' : 'Start a frame.tsx instead'}
              </Button>
            </div>
            {state.frame && <FrameTemplate state={state} dispatch={dispatch} />}
          </Card>
        </div>
        <PreviewSide state={state} reports={reports} themeKey={themeKey} />
      </div>
    </>
  );
}
