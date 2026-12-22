import { compareVersions } from '@screen-builder/adapter-generic/npm-versions';
import {
  type ComponentChange,
  type DesignSystemFile,
  describeChange,
} from '@screen-builder/catalog';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
  IconLoader2,
  IconRefresh,
} from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import type { DesignSystemDetail, DiffResponse, SaveResponse } from '../design-systems-api.ts';
import {
  useCancelNpm,
  useCloneGit,
  useDesignSystem,
  useDesignSystems,
  useDiffDesignSystem,
  useGitTags,
  useInstallNpm,
  useNpmVersions,
  useSaveDesignSystem,
} from '../design-systems-queries.ts';
import { ApiError } from '../screens-queries.ts';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { fieldClasses } from '../ui/input.tsx';
import { DesignSystemsShell } from './DesignSystemsShell.tsx';
import { gitErrorTitle } from './git-errors.ts';

/** Whether a change takes something away from designers, which is what can break a saved screen. */
function isBreaking(change: ComponentChange): boolean {
  return (
    change.kind === 'prop-removed' ||
    change.kind === 'slot-removed' ||
    (change.kind === 'prop-type-changed' && change.valuesRemoved.length > 0)
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-ink/25 px-4 py-2.5 last:border-b-0">
      <dt className="w-40 flex-none text-xs text-muted-foreground">{term}</dt>
      <dd className="min-w-0 text-[13px]">{children}</dd>
    </div>
  );
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-xs">{children}</span>;
}

/** What the saved design system is: where it comes from, its versions and the hand-written files. */
function Facts({ detail }: { detail: DesignSystemDetail }) {
  const { file } = detail;
  return (
    <dl aria-label="About this design system" className="rounded-sm border border-ink bg-panel">
      <Fact term="Source">
        {file.source.kind === 'folder' && (
          <>
            Folder <Mono>{file.source.path}</Mono>
          </>
        )}
        {file.source.kind === 'npm' && (
          <>
            npm <Mono>{file.source.package}</Mono> <Mono>{file.source.version}</Mono>
          </>
        )}
        {file.source.kind === 'git' && (
          <>
            Git repository <Mono>{file.source.url}</Mono>
          </>
        )}
      </Fact>
      {file.source.kind === 'git' && (
        <>
          <Fact term="Tag">
            <Mono>{file.source.ref}</Mono>
          </Fact>
          <Fact term="Commit">
            <Mono>{file.source.commit}</Mono>
          </Fact>
        </>
      )}
      {detail.packageName && (
        <Fact term="Library">
          <Mono>{detail.packageName}</Mono>
        </Fact>
      )}
      <Fact term="Versions">
        installed <Mono>{detail.installedVersion ?? 'unknown'}</Mono>, catalog{' '}
        <Mono>{detail.catalogVersion ?? 'none yet'}</Mono>
        {detail.status === 'changed' && (
          <Badge variant="outline" className="ml-2">
            Library changed
          </Badge>
        )}
      </Fact>
      <Fact term="Components">{file.components.length}</Fact>
      <Fact term="Hand-written files">
        {detail.hasFrame || detail.hasAdapter ? (
          <ul className="list-none space-y-1">
            {detail.hasFrame && (
              <li>
                <Mono>frame.tsx</Mono>: overridden by frame.tsx. It wraps the canvas in place of the
                theme in design-system.json.
              </li>
            )}
            {detail.hasAdapter && (
              <li>
                <Mono>adapter.ts</Mono>: applied when you extract with the CLI, not in the preview
                below.
              </li>
            )}
          </ul>
        ) : (
          'None. Everything comes from design-system.json.'
        )}
      </Fact>
      {detail.message && <Fact term="Status">{detail.message}</Fact>}
    </dl>
  );
}

function ReportHeading({ children, count }: { children: string; count?: number }) {
  return (
    <h4 className="mt-3 mb-1 flex items-center gap-2 text-[13px] font-semibold first:mt-0">
      {children}
      {count !== undefined && <Badge variant="secondary">{count}</Badge>}
    </h4>
  );
}

/**
 * The diff report, in the issues dock's manner: a quiet list, with red only for what breaks (removed
 * components and props, and saved screens that would no longer match).
 */
function Report({ diff }: { diff: DiffResponse }) {
  const { report } = diff;
  const { added, removed, changed } = report.diff;
  const unchanged = added.length === 0 && removed.length === 0 && changed.length === 0;
  return (
    <div className="mt-3 rounded-sm border border-ink bg-panel p-3.5">
      <p className="mb-2.5 text-[13px]">
        Writing the catalog again changes <Mono>{diff.before}</Mono> to <Mono>{diff.after}</Mono>.
      </p>
      {unchanged && <p className="text-[13px] text-muted-foreground">No component changes.</p>}
      {removed.length > 0 && (
        <>
          <ReportHeading count={removed.length}>Removed components</ReportHeading>
          <ul className="list-none space-y-0.5">
            {removed.map((name) => (
              <li key={name} className="flex items-center gap-2 text-[13px] text-danger">
                <IconAlertTriangle size={14} stroke={1.75} aria-hidden />
                {name}
              </li>
            ))}
          </ul>
        </>
      )}
      {added.length > 0 && (
        <>
          <ReportHeading count={added.length}>Added components</ReportHeading>
          <p className="text-[13px]">{added.join(', ')}</p>
        </>
      )}
      {changed.length > 0 && (
        <>
          <ReportHeading count={changed.length}>Changed components</ReportHeading>
          <ul className="list-none space-y-1.5">
            {changed.map((component) => (
              <li key={component.name} className="text-[13px]">
                <b className="font-semibold">{component.name}</b>
                <ul className="list-none">
                  {component.changes.map((change) => {
                    const text = describeChange(change);
                    return (
                      <li
                        key={text}
                        className={`pl-3 text-xs ${isBreaking(change) ? 'text-danger' : 'text-muted-foreground'}`}
                      >
                        {text}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      <ReportHeading count={report.broken.length}>Saved screens it would break</ReportHeading>
      {report.broken.length === 0 ? (
        <p className="flex items-center gap-2 text-[13px] text-ok">
          <IconCircleCheck size={14} stroke={1.75} aria-hidden />
          {report.unaffected.length + report.skipped.length === 0
            ? 'There are no saved screens to break.'
            : 'No saved screen breaks.'}
        </p>
      ) : (
        <ul className="list-none space-y-1.5">
          {report.broken.map(({ name, issues }) => (
            <li key={name} className="text-[13px]">
              <b className="font-semibold text-danger">{name}</b>
              <ul className="list-none">
                {issues.map((issue) => (
                  <li key={`${issue.path}:${issue.code}`} className="pl-3 text-xs text-danger">
                    <Mono>{issue.path}</Mono>: {issue.message}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Refresh: first the report of what extracting again would change, then, once the person accepts, the
 * write. The old catalog stays in `catalogs/`, so screens pinned to it keep working.
 */
function Refresh({ detail }: { detail: DesignSystemDetail }) {
  const { name } = detail;
  const diff = useDiffDesignSystem();
  const save = useSaveDesignSystem();
  const saved = save.data;
  return (
    <section aria-labelledby="refresh-heading" className="mt-6">
      <h3 id="refresh-heading" className="text-[15px] font-semibold">
        Refresh the catalog
      </h3>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
        Reads the library again. You see what would change before anything is written, and the old
        catalog stays, so saved screens keep the version they were made with.
      </p>
      <Button
        disabled={diff.isPending || save.isPending}
        onClick={() => {
          save.reset();
          diff.mutate({ name });
        }}
      >
        {diff.isPending ? (
          <IconLoader2 size={14} stroke={1.75} aria-hidden className="animate-spin" />
        ) : (
          <IconRefresh size={14} stroke={1.75} aria-hidden />
        )}
        {diff.isPending ? 'Comparing…' : diff.data ? 'Compare again' : 'Refresh'}
      </Button>
      {diff.error && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {diff.error.message}
        </p>
      )}
      {diff.data && (
        <>
          <Report diff={diff.data} />
          <div className="mt-3 flex items-center gap-3">
            <Button
              variant="highlight"
              disabled={save.isPending || save.isSuccess}
              onClick={() => save.mutate({ name, file: detail.file })}
            >
              {save.isPending ? 'Writing…' : save.isSuccess ? 'Written' : 'Write new catalog'}
            </Button>
            <span className="text-xs text-muted-foreground">
              The old catalog <Mono>{diff.data.before}</Mono> stays in catalogs/.
            </span>
          </div>
        </>
      )}
      {save.error && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {save.error.message}
        </p>
      )}
      {saved && <Written saved={saved} />}
    </section>
  );
}

/** What a written catalog says: its id, and that the MCP server needs a restart. */
function Written({ saved }: { saved: SaveResponse }) {
  return (
    <div role="status" className="mt-3 rounded-sm border border-ink bg-panel p-3.5 text-[13px]">
      <p className="flex items-center gap-2 font-semibold">
        <IconCircleCheck size={16} aria-hidden className="text-ok" />
        Wrote catalog <Mono>{saved.catalogId}</Mono>
      </p>
      <p className="mt-2 flex gap-2.5">
        <IconInfoCircle size={16} aria-hidden className="mt-0.5 flex-none text-muted-foreground" />
        <span>
          <b className="font-semibold">Restart the MCP server</b> so your agents see it.
          {saved.failed && ' Failing components are marked in the catalog.'}
        </span>
      </p>
    </div>
  );
}

/** A failed call: for git, the reason as a heading, then the message, and what stays as it was. */
function GitProblem({ error, children }: { error: Error; children?: ReactNode }) {
  const title = error instanceof ApiError ? gitErrorTitle(error.code) : undefined;
  return (
    <div role="alert" className="mt-3 text-[13px] text-danger">
      <p>
        {title && <b className="font-semibold">{title}. </b>}
        {error.message}
      </p>
      {children}
    </div>
  );
}

/**
 * Upgrading a git source (ADR 36 decision 4, ADR 34 decision 10): list the repository's tags with the
 * person's own git sign-in, clone the one they pick next to the saved clone, show the upgrade report, and
 * write the new file and catalog only when they accept. If access was lost, the reason is shown and
 * nothing changes: the clone, the catalog and the saved screens keep working.
 */
function GitUpgrade({ detail }: { detail: DesignSystemDetail }) {
  const { name, file } = detail;
  const source = file.source.kind === 'git' ? file.source : undefined;
  const tags = useGitTags();
  const clone = useCloneGit();
  const diff = useDiffDesignSystem();
  const save = useSaveDesignSystem();
  const [picked, setPicked] = useState('');
  if (!source) return null;

  const newer = (tags.data?.tags ?? []).filter((tag) => tag !== source.ref);
  const tag = newer.includes(picked) ? picked : (newer[0] ?? '');
  const busy = tags.isPending || clone.isPending || diff.isPending || save.isPending;
  /** The saved file, pointed at a tag and the commit it was cloned at. */
  const pointedAt = (ref: string, commit: string): DesignSystemFile => ({
    ...file,
    source: { kind: 'git', url: source.url, ref, commit },
  });
  const candidate = clone.data ? pointedAt(clone.data.git.ref, clone.data.commit) : undefined;

  async function compare() {
    save.reset();
    diff.reset();
    try {
      const cloned = await clone.mutateAsync({ name, url: source?.url ?? '', tag });
      await diff.mutateAsync({ name, file: pointedAt(tag, cloned.commit) });
    } catch {
      // Each mutation shows its own failure below
    }
  }

  const failure = tags.error ?? clone.error ?? diff.error;
  return (
    <section aria-labelledby="git-upgrade-heading" className="mt-6">
      <h3 id="git-upgrade-heading" className="text-[15px] font-semibold">
        Upgrade to another tag
      </h3>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
        Looks for tags with your own git sign-in, clones the one you pick beside the current clone,
        and shows what would change. Nothing is replaced until you write the new catalog.
      </p>
      <Button
        disabled={busy}
        onClick={() => {
          clone.reset();
          diff.reset();
          save.reset();
          tags.mutate({ url: source.url });
        }}
      >
        {tags.isPending ? (
          <IconLoader2 size={14} stroke={1.75} aria-hidden className="animate-spin" />
        ) : (
          <IconRefresh size={14} stroke={1.75} aria-hidden />
        )}
        {tags.isPending ? 'Checking…' : 'Check for newer tags'}
      </Button>
      {tags.data && newer.length === 0 && (
        <p role="status" className="mt-3 text-[13px] text-muted-foreground">
          No other tags: <Mono>{source.ref}</Mono> is the only one.
        </p>
      )}
      {tags.data && newer.length > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <label htmlFor="upgrade-tag" className="text-[13px]">
            Tag
          </label>
          <select
            id="upgrade-tag"
            className={`${fieldClasses} h-8 w-48 font-mono text-xs`}
            value={tag}
            onChange={(event) => setPicked(event.currentTarget.value)}
          >
            {newer.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <Button disabled={busy || tag === ''} onClick={() => void compare()}>
            {clone.isPending || diff.isPending ? 'Comparing…' : 'Clone and compare'}
          </Button>
        </div>
      )}
      {failure && (
        <GitProblem error={failure}>
          <p className="mt-1 text-xs text-muted-foreground">
            Nothing was changed: the current clone, catalog and saved screens keep working.
          </p>
        </GitProblem>
      )}
      {diff.data && candidate && (
        <>
          <Report diff={diff.data} />
          <div className="mt-3 flex items-center gap-3">
            <Button
              variant="highlight"
              disabled={save.isPending || save.isSuccess}
              onClick={() => save.mutate({ name, file: candidate })}
            >
              {save.isPending ? 'Writing…' : save.isSuccess ? 'Written' : 'Write new catalog'}
            </Button>
            <span className="text-xs text-muted-foreground">
              Moves to <Mono>{clone.data?.git.ref}</Mono> (commit{' '}
              <Mono>{clone.data?.commit.slice(0, 8)}</Mono>). The old catalog{' '}
              <Mono>{diff.data.before}</Mono> stays in catalogs/.
            </span>
          </div>
        </>
      )}
      {save.error && <GitProblem error={save.error} />}
      {save.data && <Written saved={save.data} />}
    </section>
  );
}

/**
 * Upgrading an npm source (ADR 34 decision 10): list the published versions with your own `.npmrc`, install
 * the one you pick over the current one (exact, install scripts blocked, nothing too new for pnpm's minimum
 * release age), show the upgrade report, and write the new file and catalog only when you accept. Cancelling
 * puts the old version back, and `pnpm-lock.yaml` and the folder's `package.json` as they were.
 */
function NpmUpgrade({ detail }: { detail: DesignSystemDetail }) {
  const { name, file } = detail;
  const source = file.source.kind === 'npm' ? file.source : undefined;
  const versions = useNpmVersions();
  const install = useInstallNpm();
  const diff = useDiffDesignSystem();
  const save = useSaveDesignSystem();
  const cancel = useCancelNpm();
  const [picked, setPicked] = useState('');
  if (!source) return null;

  const newer = (versions.data?.versions ?? []).filter(
    (entry) => compareVersions(entry.version, source.version) > 0,
  );
  const chosen = newer.find((entry) => entry.version === picked && !entry.tooNew);
  const version = chosen?.version ?? newer.find((entry) => !entry.tooNew)?.version ?? '';
  const busy =
    versions.isPending || install.isPending || diff.isPending || save.isPending || cancel.isPending;
  // An install that was not written or cancelled: the folder holds a version the saved file doesn't name
  const waiting =
    detail.installedVersion !== undefined && detail.installedVersion !== source.version;
  const candidate: DesignSystemFile | undefined = install.data
    ? { ...file, source: { ...source, version: install.data.npm.version } }
    : waiting
      ? { ...file, source: { ...source, version: detail.installedVersion ?? source.version } }
      : undefined;

  async function compare() {
    save.reset();
    diff.reset();
    cancel.reset();
    try {
      const installed = await install.mutateAsync({
        name,
        package: source?.package ?? '',
        version,
      });
      await diff.mutateAsync({
        name,
        file: {
          ...file,
          source: { kind: 'npm', package: source?.package ?? '', version: installed.npm.version },
        },
      });
    } catch {
      // Each mutation shows its own failure below
    }
  }

  async function discard() {
    try {
      await cancel.mutateAsync({ name });
      install.reset();
      diff.reset();
      save.reset();
    } catch {
      // shown below
    }
  }

  const failure = versions.error ?? install.error ?? diff.error;
  return (
    <section aria-labelledby="npm-upgrade-heading" className="mt-6">
      <h3 id="npm-upgrade-heading" className="text-[15px] font-semibold">
        Upgrade to another version
      </h3>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
        Lists the published versions with your own npm sign-in, installs the one you pick over the
        current one, and shows what would change. The old version comes back if you cancel.
      </p>
      <Button
        disabled={busy}
        onClick={() => {
          install.reset();
          diff.reset();
          save.reset();
          versions.mutate({ package: source.package });
        }}
      >
        {versions.isPending ? (
          <IconLoader2 size={14} stroke={1.75} aria-hidden className="animate-spin" />
        ) : (
          <IconRefresh size={14} stroke={1.75} aria-hidden />
        )}
        {versions.isPending ? 'Checking…' : 'Check for newer versions'}
      </Button>
      {versions.data && newer.length === 0 && (
        <p role="status" className="mt-3 text-[13px] text-muted-foreground">
          No newer version: <Mono>{source.version}</Mono> is the newest
          {versions.data.hiddenPrereleases > 0 ? ' release (pre-releases are not listed)' : ''}.
        </p>
      )}
      {versions.data && newer.length > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <label htmlFor="upgrade-version" className="text-[13px]">
            Version
          </label>
          <select
            id="upgrade-version"
            className={`${fieldClasses} h-8 w-[28rem] font-mono text-xs`}
            value={version}
            onChange={(event) => setPicked(event.currentTarget.value)}
          >
            {newer.map((entry) => (
              <option key={entry.version} value={entry.version} disabled={entry.tooNew}>
                {entry.version}
                {entry.tooNew
                  ? `: published ${new Date(entry.published ?? '').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}, too new to install (minimum release age ${versions.data?.minimumReleaseAge})`
                  : ''}
              </option>
            ))}
          </select>
          <Button disabled={busy || version === ''} onClick={() => void compare()}>
            {install.isPending || diff.isPending ? 'Installing…' : 'Install and compare'}
          </Button>
        </div>
      )}
      {failure && (
        <GitProblem error={failure}>
          <p className="mt-1 text-xs text-muted-foreground">
            Nothing was changed: the installed version, the catalog and saved screens keep working.
          </p>
        </GitProblem>
      )}
      {install.data && install.data.ignoredBuilds.length > 0 && (
        <p role="status" className="mt-3 text-xs text-muted-foreground">
          Install scripts did not run for <Mono>{install.data.ignoredBuilds.join(', ')}</Mono>.
          Screen Builder doesn't run them: approve one in pnpm-workspace.yaml if the library needs
          it.
        </p>
      )}
      {waiting && !diff.data && !save.data && (
        <p role="status" className="mt-3 text-[13px]">
          <Mono>
            {source.package}@{detail.installedVersion}
          </Mono>{' '}
          is installed but not written yet. Compare it again, or cancel to go back to{' '}
          <Mono>{source.version}</Mono>.
        </p>
      )}
      {diff.data && candidate && !save.data && (
        <>
          <Report diff={diff.data} />
          <div className="mt-3 flex items-center gap-3">
            <Button
              variant="highlight"
              disabled={busy}
              onClick={() => save.mutate({ name, file: candidate })}
            >
              {save.isPending ? 'Writing…' : 'Write new catalog'}
            </Button>
            <Button disabled={busy} onClick={() => void discard()}>
              {cancel.isPending ? 'Cancelling…' : 'Cancel upgrade'}
            </Button>
            <span className="text-xs text-muted-foreground">
              Moves to{' '}
              <Mono>{candidate.source.kind === 'npm' ? candidate.source.version : ''}</Mono>. The
              old catalog <Mono>{diff.data.before}</Mono> stays in catalogs/.
            </span>
          </div>
        </>
      )}
      {waiting && !diff.data && (
        <div className="mt-3">
          <Button disabled={busy} onClick={() => void discard()}>
            {cancel.isPending ? 'Cancelling…' : 'Cancel upgrade'}
          </Button>
        </div>
      )}
      {cancel.data && (
        <p role="status" className="mt-3 text-[13px] text-muted-foreground">
          Upgrade cancelled: <Mono>{source.version}</Mono> is installed again.
        </p>
      )}
      {cancel.error && <GitProblem error={cancel.error} />}
      {save.error && <GitProblem error={save.error} />}
      {save.data && <Written saved={save.data} />}
    </section>
  );
}

/** `/design-systems/<name>`: what a saved design system is, and how to refresh its catalog. */
export function EditPage({ name }: { name: string }) {
  const detail = useDesignSystem(name);
  const list = useDesignSystems();
  const builtIn = list.data?.find((summary) => summary.name === name)?.builtIn === true;

  let body: ReactNode;
  if (builtIn) {
    body = (
      <>
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          Built in, read-only
          <Badge variant="outline">Built in</Badge>
        </p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {name} ships with the builder. Its catalog is written by its adapter, not by a
          design-system.json, so it can't be edited or refreshed here.
        </p>
      </>
    );
  } else if (detail.error) {
    body = (
      <p role="alert" className="text-[13px] text-danger">
        {detail.error.message}
      </p>
    );
  } else if (!detail.data) {
    body = (
      <p role="status" className="text-[13px] text-muted-foreground">
        Loading {name}…
      </p>
    );
  } else {
    body = (
      <>
        <Facts detail={detail.data} />
        {detail.data.file.source.kind === 'git' && <GitUpgrade detail={detail.data} />}
        {detail.data.file.source.kind === 'npm' && <NpmUpgrade detail={detail.data} />}
        <Refresh detail={detail.data} />
      </>
    );
  }

  return (
    <DesignSystemsShell
      title={name}
      back={{ href: '/design-systems', label: 'Design systems' }}
      aside={`design-systems/${name}`}
    >
      <main className="flex-1 overflow-auto py-7">
        <div className="mx-auto w-[760px]">{body}</div>
      </main>
    </DesignSystemsShell>
  );
}
