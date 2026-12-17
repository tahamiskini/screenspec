import type { Dispatch } from 'react';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { Radio } from '../ui/checkbox.tsx';
import { Field, FieldDescription, FieldError, FieldLabel } from '../ui/field.tsx';
import { Input } from '../ui/input.tsx';
import { NAME_PATTERN, type WizardAction, type WizardState } from './use-wizard.ts';
import { Card, SectionHead, StepHeading } from './wizard-parts.tsx';

/** What reading the folder is doing. */
export interface ReadStatus {
  readonly pending: boolean;
  readonly error: string | undefined;
  readonly read: () => void;
}

/** Whether the name and path typed are the ones the folder was read for. */
export function readFor(state: WizardState) {
  const { found } = state;
  return found && found.name === state.name.trim() && found.path === state.path.trim()
    ? found
    : undefined;
}

/** Step 1: which library, and what is in it. */
export function StepFind({
  state,
  dispatch,
  status,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  status: ReadStatus;
}) {
  const found = readFor(state);
  const nameInvalid = state.name !== '' && !NAME_PATTERN.test(state.name);
  const canRead = NAME_PATTERN.test(state.name) && state.path.trim() !== '' && !status.pending;

  return (
    <>
      <StepHeading title="Find your library">
        Point at the component library designers should build with. Screen Builder reads its package
        and types; it doesn't change your library.
      </StepHeading>

      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-[13px] font-semibold">Where does it live?</legend>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-sm border border-ink bg-panel p-3 has-checked:outline-2 has-checked:-outline-offset-3 has-checked:outline-primary">
          <Radio name="source" value="folder" defaultChecked />
          <span>
            <span className="block text-[13.5px] font-semibold">Folder</span>
            <span className="text-xs text-muted-foreground">
              A library in a folder on this machine, built or as source
            </span>
          </span>
        </label>
        <label className="flex cursor-not-allowed items-start gap-2.5 rounded-sm border border-ink/30 bg-panel p-3 text-ink/50">
          <Radio name="source" value="npm" disabled />
          <span>
            <span className="block text-[13.5px] font-semibold">
              npm package{' '}
              <Badge variant="outline" className="ml-1.5">
                Coming in a later version
              </Badge>
            </span>
            <span className="text-xs">Install an exact version from your registry</span>
          </span>
        </label>
      </fieldset>

      <Field className="mt-4">
        <FieldLabel htmlFor="ds-name">Design system name</FieldLabel>
        <FieldDescription>
          Used in screens and as the folder name, so it can't be renamed later. Lower-case letters,
          digits and dashes, starting with a letter.
        </FieldDescription>
        <Input
          id="ds-name"
          className="font-mono text-xs"
          value={state.name}
          aria-invalid={nameInvalid || undefined}
          onChange={(event) => dispatch({ type: 'name', name: event.currentTarget.value })}
        />
        {nameInvalid && (
          <FieldError>Start with a letter, then lower-case letters, digits and dashes.</FieldError>
        )}
      </Field>

      <Field className="mt-4">
        <FieldLabel htmlFor="ds-path">Library folder</FieldLabel>
        <FieldDescription>
          Absolute, or relative to this repository. A browser can't hand over a folder's path, so
          type or paste it.
        </FieldDescription>
        <div className="flex gap-2">
          <Input
            id="ds-path"
            className="font-mono text-xs"
            placeholder="../orbit-ui"
            value={state.path}
            onChange={(event) => dispatch({ type: 'path', path: event.currentTarget.value })}
          />
          <Button disabled={!canRead} onClick={status.read}>
            {status.pending ? 'Reading…' : 'Read folder'}
          </Button>
        </div>
        {status.error && (
          <p role="alert" className="mt-1 text-xs text-danger">
            {status.error}
          </p>
        )}
      </Field>

      {found && (
        <>
          <SectionHead>What we found</SectionHead>
          <Card>
            <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
              <dt className="text-muted-foreground">Package</dt>
              <dd className="font-mono text-xs">{found.link.packageName}</dd>
              <dt className="text-muted-foreground">Version</dt>
              <dd className="font-mono text-xs">
                {found.link.version}{' '}
                <span className="font-sans text-muted-foreground">
                  · catalog pinned as {found.link.catalogVersion}
                </span>
              </dd>
              <dt className="text-muted-foreground">Exports found</dt>
              <dd>
                <b className="font-semibold">{found.inspection.exports.length}</b>{' '}
                <span className="text-muted-foreground">(components, hooks and helpers)</span>
              </dd>
              <dt className="text-muted-foreground">Types</dt>
              <dd className="font-mono text-xs">{found.link.typesEntry ?? 'none found'}</dd>
              <dt className="text-muted-foreground">Design system name</dt>
              <dd className="font-mono text-xs">{found.name}</dd>
            </dl>
          </Card>
          {found.inspection.problems.length > 0 && (
            <ul aria-label="Problems" className="mt-3 list-disc pl-5 text-[13px] text-danger">
              {found.inspection.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          {found.inspection.skippedEntries.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Not read:{' '}
              {found.inspection.skippedEntries
                .map((skipped) => `${skipped.entry} (${skipped.reason})`)
                .join(' ')}
            </p>
          )}
        </>
      )}
      {!found && !status.pending && (
        <p className="mt-4 text-xs text-muted-foreground">
          Next reads the folder. Nothing is written until the last step.
        </p>
      )}
    </>
  );
}
