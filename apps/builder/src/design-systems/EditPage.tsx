import { type ComponentChange, describeChange } from '@screen-builder/catalog';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
  IconLoader2,
  IconRefresh,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { DesignSystemDetail, DiffResponse } from '../design-systems-api.ts';
import {
  useDesignSystem,
  useDesignSystems,
  useDiffDesignSystem,
  useSaveDesignSystem,
} from '../design-systems-queries.ts';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { DesignSystemsShell } from './DesignSystemsShell.tsx';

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
        {file.source.kind === 'folder' ? (
          <>
            Folder <Mono>{file.source.path}</Mono>
          </>
        ) : (
          <>
            npm <Mono>{file.source.package}</Mono> <Mono>{file.source.version}</Mono>
          </>
        )}
      </Fact>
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
            Folder changed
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
        Reads the library folder again. You see what would change before anything is written, and
        the old catalog stays, so saved screens keep the version they were made with.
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
      {saved && (
        <div role="status" className="mt-3 rounded-sm border border-ink bg-panel p-3.5 text-[13px]">
          <p className="flex items-center gap-2 font-semibold">
            <IconCircleCheck size={16} aria-hidden className="text-ok" />
            Wrote catalog <Mono>{saved.catalogId}</Mono>
          </p>
          <p className="mt-2 flex gap-2.5">
            <IconInfoCircle
              size={16}
              aria-hidden
              className="mt-0.5 flex-none text-muted-foreground"
            />
            <span>
              <b className="font-semibold">Restart the MCP server</b> so your agents see it.
              {saved.failed && ' Failing components are marked in the catalog.'}
            </span>
          </p>
        </div>
      )}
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
