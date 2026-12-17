import type { Dispatch } from 'react';
import { useGitTags } from '../design-systems-queries.ts';
import { ApiError } from '../screens-queries.ts';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { Radio } from '../ui/checkbox.tsx';
import { Field, FieldDescription, FieldError, FieldLabel } from '../ui/field.tsx';
import { fieldClasses, Input } from '../ui/input.tsx';
import { gitErrorTitle } from './git-errors.ts';
import { NAME_PATTERN, type WizardAction, type WizardState } from './use-wizard.ts';
import { Card, SectionHead, StepHeading } from './wizard-parts.tsx';

/** What reading the folder is doing. */
export interface ReadStatus {
  readonly pending: boolean;
  readonly error: string | undefined;
  /** The API's code of the failure, e.g. `git_refused`. */
  readonly errorCode?: string | undefined;
  readonly read: () => void;
}

/** Whether the name and path typed are the ones the folder was read for. */
export function readFor(state: WizardState) {
  const { found } = state;
  if (!found || found.name !== state.name.trim()) return undefined;
  const { git } = found.link;
  if (state.source === 'git') {
    return git && git.url === state.gitUrl.trim() && git.ref === state.gitTag ? found : undefined;
  }
  return !git && found.path === state.path.trim() ? found : undefined;
}

/** Whether what is typed is enough to read: a valid name, and a folder, or a repository with a tag chosen. */
export function canReadSource(state: WizardState): boolean {
  if (!NAME_PATTERN.test(state.name)) return false;
  return state.source === 'git'
    ? state.gitUrl.trim() !== '' && state.gitTag !== ''
    : state.path.trim() !== '';
}

/** A failed read: the reason as a heading when it is about git, then git's own message. */
function ReadError({ status }: { status: ReadStatus }) {
  if (!status.error) return null;
  const title = gitErrorTitle(status.errorCode);
  return (
    <p role="alert" className="mt-1 text-xs text-danger">
      {title && <b className="font-semibold">{title}. </b>}
      {status.error}
    </p>
  );
}

/**
 * The git form of the source: the repository URL, its tags (`git ls-remote`, with the person's own
 * credentials), and one tag to clone. Nothing here asks for or stores a credential.
 */
function GitFields({
  state,
  dispatch,
  status,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  status: ReadStatus;
}) {
  const listing = useGitTags();
  const url = state.gitUrl.trim();
  // The list belongs to the URL it was fetched for; typing another URL makes it stale
  const tags = listing.data && listing.variables?.url === url ? listing.data.tags : undefined;
  const canRead = canReadSource(state) && !status.pending;
  return (
    <>
      <Field className="mt-4">
        <FieldLabel htmlFor="ds-git-url">Repository URL</FieldLabel>
        <FieldDescription>
          https://…, ssh://… or git@host:owner/repo.git. Git signs in with your own credential
          helper or SSH agent: Screen Builder never asks for or stores a token, and refuses a URL
          with one in it.
        </FieldDescription>
        <div className="flex gap-2">
          <Input
            id="ds-git-url"
            className="font-mono text-xs"
            placeholder="https://github.com/your-team/ui.git"
            value={state.gitUrl}
            onChange={(event) => dispatch({ type: 'git-url', url: event.currentTarget.value })}
          />
          <Button
            disabled={url === '' || listing.isPending}
            onClick={() => listing.mutate({ url })}
          >
            {listing.isPending ? 'Listing…' : 'List versions'}
          </Button>
        </div>
        {listing.error && listing.variables?.url === url && (
          <p role="alert" className="mt-1 text-xs text-danger">
            {listing.error instanceof ApiError && gitErrorTitle(listing.error.code) && (
              <b className="font-semibold">{gitErrorTitle(listing.error.code)}. </b>
            )}
            {listing.error.message}
          </p>
        )}
      </Field>

      {tags && (
        <Field className="mt-4">
          <FieldLabel htmlFor="ds-git-tag">Tag to clone</FieldLabel>
          <FieldDescription>
            {tags.length === 0
              ? 'This repository has no tags. Tag the release you want designers to use, and list again.'
              : 'The tag to clone. It is cloned shallow, and the catalog is pinned to its commit.'}
          </FieldDescription>
          <div className="flex gap-2">
            <select
              id="ds-git-tag"
              className={`${fieldClasses} h-8 font-mono text-xs`}
              value={state.gitTag}
              onChange={(event) => dispatch({ type: 'git-tag', tag: event.currentTarget.value })}
            >
              <option value="">Choose a tag</option>
              {tags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
            <Button disabled={!canRead} onClick={status.read}>
              {status.pending ? 'Cloning…' : 'Clone and read'}
            </Button>
          </div>
        </Field>
      )}
      <ReadError status={status} />
    </>
  );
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
  const canRead = canReadSource(state) && !status.pending;

  return (
    <>
      <StepHeading title="Find your library">
        Point at the component library designers should build with. Screen Builder reads its package
        and types; it doesn't change your library.
      </StepHeading>

      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="mb-2 text-[13px] font-semibold">Where does it live?</legend>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-sm border border-ink bg-panel p-3 has-checked:outline-2 has-checked:-outline-offset-3 has-checked:outline-primary">
          <Radio
            name="source"
            value="folder"
            checked={state.source === 'folder'}
            onChange={() => dispatch({ type: 'source', source: 'folder' })}
          />
          <span>
            <span className="block text-[13.5px] font-semibold">Folder</span>
            <span className="text-xs text-muted-foreground">
              A library in a folder on this machine, built or as source
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-sm border border-ink bg-panel p-3 has-checked:outline-2 has-checked:-outline-offset-3 has-checked:outline-primary">
          <Radio
            name="source"
            value="git"
            checked={state.source === 'git'}
            onChange={() => dispatch({ type: 'source', source: 'git' })}
          />
          <span>
            <span className="block text-[13.5px] font-semibold">Git repository</span>
            <span className="text-xs text-muted-foreground">
              A tag of a repository, private ones included, with your own git sign-in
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

      {state.source === 'git' ? (
        <GitFields state={state} dispatch={dispatch} status={status} />
      ) : (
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
          <ReadError status={status} />
        </Field>
      )}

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
              {found.link.git && (
                <>
                  <dt className="text-muted-foreground">Tag</dt>
                  <dd className="font-mono text-xs">
                    {found.link.git.ref}{' '}
                    <span className="font-sans text-muted-foreground">
                      · commit {found.link.git.commit.slice(0, 8)}
                    </span>
                  </dd>
                </>
              )}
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
          {state.source === 'git'
            ? 'Next clones the tag into .screen-builder/sources/ and reads it. Nothing is written to design-systems/ until the last step.'
            : 'Next reads the folder. Nothing is written until the last step.'}
        </p>
      )}
    </>
  );
}
