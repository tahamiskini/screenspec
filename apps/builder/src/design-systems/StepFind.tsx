import { checkPackageName } from '@screen-builder/adapter-generic/npm-versions';
import { type Dispatch, useState } from 'react';
import type { NpmPeerInfo } from '../design-systems-api.ts';
import { useGitTags, useNpmVersions } from '../design-systems-queries.ts';
import { ApiError } from '../screens-queries.ts';
import { Button } from '../ui/button.tsx';
import { Checkbox, Radio } from '../ui/checkbox.tsx';
import { Field, FieldDescription, FieldError, FieldLabel } from '../ui/field.tsx';
import { fieldClasses, Input } from '../ui/input.tsx';
import { EMOTION_CACHE } from './draft-file.ts';
import { gitErrorTitle } from './git-errors.ts';
import { type Found, NAME_PATTERN, type WizardAction, type WizardState } from './use-wizard.ts';
import { Card, SectionHead, StepHeading } from './wizard-parts.tsx';

/** What reading the folder is doing. */
export interface ReadStatus {
  readonly pending: boolean;
  readonly error: string | undefined;
  /** The API's code of the failure, e.g. `git_refused`. */
  readonly errorCode?: string | undefined;
  /** What pnpm printed when an npm install failed, with credentials removed. */
  readonly installLines?: readonly string[] | undefined;
  readonly read: () => void;
  /** Installs the npm package again with these peer dependencies, then reads it. */
  readonly readWithPeers?: (peers: readonly string[]) => void;
}

/** Whether the name and path typed are the ones the folder was read for. */
export function readFor(state: WizardState) {
  const { found } = state;
  if (!found || found.name !== state.name.trim()) return undefined;
  const { git } = found.link;
  const npm = npmOf(found.link);
  if (state.source === 'git') {
    return git && git.url === state.gitUrl.trim() && git.ref === state.gitTag ? found : undefined;
  }
  if (state.source === 'npm') {
    return npm?.package === state.npmPackage.trim() && npm.version === state.npmVersion
      ? found
      : undefined;
  }
  return !git && !npm && found.path === state.path.trim() ? found : undefined;
}

/** What an npm install recorded, or undefined for a folder or a git clone. */
function npmOf(link: Found['link']) {
  return link.npm;
}

/** Whether what is typed is enough to read: a valid name, and a folder, a repository with a tag, or a package with a version chosen. */
export function canReadSource(state: WizardState): boolean {
  if (!NAME_PATTERN.test(state.name)) return false;
  if (state.source === 'git') return state.gitUrl.trim() !== '' && state.gitTag !== '';
  if (state.source === 'npm') {
    return checkPackageName(state.npmPackage).ok && state.npmVersion !== '';
  }
  return state.path.trim() !== '';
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

/** The date of a publish time, as `17 Dec 2026`, in the person's own locale and the UTC calendar. */
function publishedOn(published: string | undefined): string {
  if (!published) return 'at an unknown time';
  return new Date(published).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * The npm form of the source: the package name, its versions (`pnpm view`, with your own `.npmrc`, so private
 * and scoped registries work), and one version to install. A version younger than pnpm's minimum release age
 * is shown but can't be picked. Nothing here asks for or stores a registry credential.
 */
function NpmFields({
  state,
  dispatch,
  status,
}: {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  status: ReadStatus;
}) {
  const listing = useNpmVersions();
  const packageName = state.npmPackage.trim();
  const checked = checkPackageName(packageName);
  // The list belongs to the package it was fetched for; typing another name makes it stale
  const versions =
    listing.data && listing.variables?.package === packageName ? listing.data : undefined;
  const canRead = canReadSource(state) && !status.pending;
  return (
    <>
      <Field className="mt-4">
        <FieldLabel htmlFor="ds-npm-package">Package name</FieldLabel>
        <FieldDescription>
          For example @your-team/ui. pnpm reads your own .npmrc, so scoped and private registries
          work as they do in your apps: Screen Builder never reads, stores or shows a token.
        </FieldDescription>
        <div className="flex gap-2">
          <Input
            id="ds-npm-package"
            className="font-mono text-xs"
            placeholder="@your-team/ui"
            value={state.npmPackage}
            aria-invalid={(packageName !== '' && !checked.ok) || undefined}
            onChange={(event) =>
              dispatch({ type: 'npm-package', package: event.currentTarget.value })
            }
          />
          <Button
            disabled={!checked.ok || listing.isPending}
            onClick={() => listing.mutate({ package: packageName })}
          >
            {listing.isPending ? 'Listing…' : 'List versions'}
          </Button>
        </div>
        {packageName !== '' && !checked.ok && <FieldError>{checked.error}</FieldError>}
        {listing.error && listing.variables?.package === packageName && (
          <p role="alert" className="mt-1 text-xs text-danger">
            {listing.error instanceof ApiError && gitErrorTitle(listing.error.code) && (
              <b className="font-semibold">{gitErrorTitle(listing.error.code)}. </b>
            )}
            {listing.error.message}
          </p>
        )}
      </Field>

      {versions && (
        <Field className="mt-4">
          <FieldLabel htmlFor="ds-npm-version">Version to install</FieldLabel>
          <FieldDescription>
            {versions.versions.length === 0
              ? 'This package has no stable releases. Pre-releases are not listed.'
              : `Exact versions only. pnpm's minimum release age here is ${versions.minimumReleaseAge}: a release younger than that can't be installed yet.`}
          </FieldDescription>
          <div className="flex gap-2">
            <select
              id="ds-npm-version"
              className={`${fieldClasses} h-8 font-mono text-xs`}
              value={state.npmVersion}
              onChange={(event) =>
                dispatch({ type: 'npm-version', version: event.currentTarget.value })
              }
            >
              <option value="">Choose a version</option>
              {versions.versions.map((entry) => (
                <option key={entry.version} value={entry.version} disabled={entry.tooNew}>
                  {entry.version}
                  {entry.latest ? ' (latest)' : ''}
                  {entry.tooNew
                    ? `: published ${publishedOn(entry.published)}, too new to install (minimum release age ${versions.minimumReleaseAge})`
                    : ''}
                </option>
              ))}
            </select>
            <Button disabled={!canRead} onClick={status.read}>
              {status.pending ? 'Installing…' : 'Install and read'}
            </Button>
          </div>
        </Field>
      )}
      <ReadError status={status} />
      {status.installLines && status.installLines.length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground">What pnpm printed</summary>
          <pre className="mt-1 max-h-48 overflow-auto rounded-sm border border-ink/30 bg-panel p-2 font-mono text-[11px]">
            {status.installLines.join('\n')}
          </pre>
        </details>
      )}
    </>
  );
}

/**
 * Packages to add to the install: the peers pnpm left out, with a box each, and any other package by name.
 * pnpm leaves out an optional peer, but a library can need one to draw (an Emotion library's `@emotion/react` and
 * `@emotion/styled`), and a `frame.tsx` may import a package the library does not expose, such as
 * `@emotion/cache`, which is suggested for a library that uses Emotion. Installing again with these starts the
 * draft over.
 */
function AlsoInstall({
  peers,
  dependencies,
  status,
}: {
  peers: readonly NpmPeerInfo[];
  dependencies: readonly string[];
  status: ReadStatus;
}) {
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [other, setOther] = useState('');
  const emotion = peers.some((peer) => peer.name === '@emotion/react');
  const offered: readonly { name: string; why: string }[] = [
    // What pnpm left out, and the optional peers it installed only because another package of the
    // repository asks for them: the design system has to depend on those itself
    ...peers
      .filter(
        (peer) =>
          !peer.name.startsWith('@types/') &&
          (peer.installed === undefined || (peer.optional && !dependencies.includes(peer.name))),
      )
      .map((peer) => ({
        name: peer.name,
        why: `${peer.range}${peer.optional ? ', optional peer' : ', peer'}${
          peer.installed === undefined ? '' : ', here only through another package'
        }`,
      })),
    // Not a peer of the library, but its frame.tsx imports it to style the canvas frame
    ...(emotion && !dependencies.includes(EMOTION_CACHE)
      ? [{ name: EMOTION_CACHE, why: 'for a frame.tsx: puts Emotion styles into the canvas' }]
      : []),
  ];
  if (!status.readWithPeers) return null;
  const typed = other.split(/[\s,]+/).filter(Boolean);
  const typedOk = typed.every((name) => checkPackageName(name).ok);
  const names = [...new Set([...ticked, ...(typedOk ? typed : [])])];
  return (
    <fieldset className="mt-3 rounded-sm border border-ink bg-panel p-3">
      <legend className="px-1 text-[13px] font-semibold">Install more packages with it</legend>
      <p className="mb-2 text-xs text-muted-foreground">
        pnpm leaves out optional peer dependencies. If the library's components fail to draw,
        install the ones it needs. Each gets the newest version that is old enough for the minimum
        release age.
      </p>
      {offered.map((peer) => (
        <label key={peer.name} className="flex items-center gap-2 py-1 text-[13px]">
          <Checkbox
            checked={ticked.includes(peer.name)}
            onChange={(event) =>
              setTicked(
                event.currentTarget.checked
                  ? [...ticked, peer.name]
                  : ticked.filter((name) => name !== peer.name),
              )
            }
          />
          <span className="font-mono text-xs">{peer.name}</span>
          <span className="text-xs text-muted-foreground">{peer.why}</span>
        </label>
      ))}
      <label className="mt-1 flex items-center gap-2 text-[13px]">
        <span className="text-xs text-muted-foreground">Other packages</span>
        <Input
          className="h-7 w-80 font-mono text-xs"
          aria-label="Other packages to install"
          placeholder="@your-team/theme, another-package"
          value={other}
          aria-invalid={!typedOk || undefined}
          onChange={(event) => setOther(event.currentTarget.value)}
        />
      </label>
      <Button
        className="mt-2 h-7 px-2.5"
        disabled={names.length === 0 || status.pending}
        onClick={() => status.readWithPeers?.(names)}
      >
        {status.pending ? 'Installing…' : 'Install these too and read again'}
      </Button>
    </fieldset>
  );
}

/** What an install did that the person should know: blocked install scripts and peer dependencies. */
function InstallNotices({ link, status }: { link: Found['link']; status: ReadStatus }) {
  if (!('ignoredBuilds' in link)) return null;
  const missingPeers = link.peers.filter((peer) => !peer.optional && peer.installed === undefined);
  return (
    <>
      {link.ignoredBuilds.length > 0 && (
        <div role="status" className="mt-3 rounded-sm border border-ink bg-panel p-3 text-[13px]">
          <p className="font-semibold">Install scripts did not run</p>
          <p className="mt-1 text-muted-foreground">
            Screen Builder doesn't run install scripts. If this library needs one, approve it in
            pnpm-workspace.yaml (allowBuilds). Packages that asked:{' '}
            <span className="font-mono text-xs text-foreground">
              {link.ignoredBuilds.join(', ')}
            </span>
          </p>
        </div>
      )}
      {link.peers.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Peer dependencies:{' '}
          {link.peers
            .map(
              (peer) =>
                `${peer.name} ${peer.range}${peer.installed ? ` (installed ${peer.installed})` : peer.optional ? ' (optional, not installed)' : ' (not installed)'}`,
            )
            .join(', ')}
          .
        </p>
      )}
      <AlsoInstall peers={link.peers} dependencies={link.dependencies} status={status} />
      {missingPeers.length > 0 && (
        <p role="status" className="mt-1 text-xs text-danger">
          Not installed: {missingPeers.map((peer) => peer.name).join(', ')}. Components that need
          them may not draw.
        </p>
      )}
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
        <label className="flex cursor-pointer items-start gap-2.5 rounded-sm border border-ink bg-panel p-3 has-checked:outline-2 has-checked:-outline-offset-3 has-checked:outline-primary">
          <Radio
            name="source"
            value="npm"
            checked={state.source === 'npm'}
            onChange={() => dispatch({ type: 'source', source: 'npm' })}
          />
          <span>
            <span className="block text-[13.5px] font-semibold">npm package</span>
            <span className="text-xs text-muted-foreground">
              Install an exact version from your registry, old enough for pnpm's release age
            </span>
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
      ) : state.source === 'npm' ? (
        <NpmFields state={state} dispatch={dispatch} status={status} />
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
              {found.link.npm && (
                <>
                  <dt className="text-muted-foreground">Installed</dt>
                  <dd className="font-mono text-xs">
                    {found.link.npm.package}@{found.link.npm.version}{' '}
                    <span className="font-sans text-muted-foreground">
                      · design-systems/{found.name}/ is a draft until the last step
                    </span>
                  </dd>
                </>
              )}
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
          <InstallNotices link={found.link} status={status} />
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
            : state.source === 'npm'
              ? 'Next installs the version into a draft folder, design-systems/<name>/, and reads it. Cancelling deletes the draft and restores pnpm-lock.yaml.'
              : 'Next reads the folder. Nothing is written until the last step.'}
        </p>
      )}
    </>
  );
}
