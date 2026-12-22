import { IconCircleCheck, IconLoader2, IconPlus, IconRefresh } from '@tabler/icons-react';
import type { DesignSystemSummary } from '../design-systems-api.ts';
import {
  useDesignSystem,
  useDesignSystems,
  useSaveDesignSystem,
} from '../design-systems-queries.ts';
import { Link } from '../router.tsx';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { DesignSystemsShell } from './DesignSystemsShell.tsx';

function sourceLines(summary: DesignSystemSummary): [string, string] {
  const { source } = summary;
  const version = summary.catalogVersion ?? 'no catalog yet';
  if (source.kind === 'folder') return [source.path, `folder · ${version}`];
  if (source.kind === 'npm')
    return [`npm: ${source.package}@${source.version}`, `npm · ${version}`];
  if (source.kind === 'git') return [`git: ${source.repository}@${source.ref}`, `git · ${version}`];
  return [source.label, version];
}

/** Re-extracts a changed design system from the file it was saved with. */
function RefreshButton({ name }: { name: string }) {
  const detail = useDesignSystem(name);
  const save = useSaveDesignSystem();
  const file = detail.data?.file;
  return (
    <>
      <Button
        className="h-7 px-2.5"
        disabled={!file || save.isPending}
        onClick={() => file && save.mutate({ name, file })}
      >
        {save.isPending ? (
          <IconLoader2 size={14} stroke={1.75} aria-hidden className="animate-spin" />
        ) : (
          <IconRefresh size={14} stroke={1.75} aria-hidden />
        )}
        {save.isPending ? 'Refreshing…' : 'Refresh'}
      </Button>
      {save.error && (
        <p role="alert" className="basis-full text-xs text-danger">
          {save.error.message}
        </p>
      )}
    </>
  );
}

function Status({ summary }: { summary: DesignSystemSummary }) {
  const { status, builtIn } = summary;
  if (status === 'error') {
    return <p className="text-[13px] text-danger">{summary.message}</p>;
  }
  if (status === 'no-catalog') {
    return <p className="text-[13px]">{summary.message}</p>;
  }
  const changed = status === 'changed';
  return (
    <p className="flex items-center gap-1.5 text-[13px]">
      <IconCircleCheck size={14} stroke={1.75} aria-hidden className="text-muted-foreground" />
      {changed ? (
        <span>
          Library changed: <span className="font-mono text-xs">{summary.installedVersion}</span>{' '}
          available
        </span>
      ) : builtIn ? (
        'Catalog matches the installed version'
      ) : (
        'Catalog matches the installed files'
      )}
    </p>
  );
}

function Row({ summary }: { summary: DesignSystemSummary }) {
  const [first, second] = sourceLines(summary);
  return (
    <tr className="border-b border-ink/25 align-middle last:border-b-0 hover:bg-desk/45">
      <th scope="row" className="px-4 py-3 text-left font-normal">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          {summary.name}
          {summary.builtIn && <Badge variant="outline">Built in</Badge>}
        </p>
        <p className="text-xs text-muted-foreground">
          {summary.builtIn ? 'Read-only' : 'Added by your team'}
        </p>
      </th>
      <td className="px-4 py-3">
        <p className="font-mono text-xs">{first}</p>
        <p className="font-mono text-xs text-muted-foreground">{second}</p>
      </td>
      <td className="px-4 py-3 text-[13px]">
        <b className="text-sm font-semibold">{summary.components}</b> components
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col items-start gap-1.5">
          <Status summary={summary} />
          {!summary.builtIn && (
            <div className="flex flex-wrap gap-1.5">
              {summary.status === 'changed' && <RefreshButton name={summary.name} />}
              <Button asChild className="h-7 px-2.5">
                <Link href={`/design-systems/${summary.name}`}>Edit</Link>
              </Button>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

const HEAD = 'px-4 text-left font-mono text-[11px] font-semibold';

/** `/design-systems`: every design system the builder knows, and the way to add one. */
export function DesignSystemsPage() {
  const list = useDesignSystems();
  const systems = list.data ?? [];

  return (
    <DesignSystemsShell title="Design systems" back={{ href: '/', label: 'Back to screens' }}>
      <main className="flex-1 overflow-auto py-7">
        <div className="mx-auto w-[960px]">
          <div className="mb-3 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-[17px] leading-tight font-semibold">Installed design systems</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {list.data
                  ? `${systems.length} installed. Screens stay pinned to the version they were made with.`
                  : 'Screens stay pinned to the version they were made with.'}
              </p>
            </div>
            <Button asChild>
              <Link href="/design-systems/new">
                <IconPlus size={14} stroke={1.75} aria-hidden />
                Add design system
              </Link>
            </Button>
          </div>
          <p className="mb-4 rounded-sm border border-ink bg-panel px-3 py-2.5 text-[13px]">
            A design system is the component library your screens are built from. Add yours, and
            designers can only place what developers really ship.
          </p>
          {list.isPending && (
            <p role="status" className="text-[13px] text-muted-foreground">
              Loading design systems…
            </p>
          )}
          {list.error && (
            <p role="alert" className="text-[13px] text-danger">
              {list.error.message}
            </p>
          )}
          {list.data && systems.length === 0 && (
            <p className="text-[13px] text-muted-foreground">
              No design systems yet. Add one to start.
            </p>
          )}
          {systems.length > 0 && (
            <table
              aria-label="Installed design systems"
              className="w-full rounded-sm border border-ink bg-panel"
            >
              <thead>
                <tr className="h-[34px] border-b border-ink bg-paper">
                  <th scope="col" className={`${HEAD} w-[24%]`}>
                    NAME
                  </th>
                  <th scope="col" className={`${HEAD} w-[26%]`}>
                    SOURCE
                  </th>
                  <th scope="col" className={`${HEAD} w-[14%]`}>
                    COMPONENTS
                  </th>
                  <th scope="col" className={HEAD}>
                    STATUS
                  </th>
                </tr>
              </thead>
              <tbody>
                {systems.map((summary) => (
                  <Row key={summary.name} summary={summary} />
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            The MCP server needs a restart to see a new or refreshed design system. Built-in design
            systems can't be edited or removed.
          </p>
        </div>
      </main>
    </DesignSystemsShell>
  );
}
