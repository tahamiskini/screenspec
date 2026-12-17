import type { CheckResult } from '@screen-builder/catalog';
import {
  IconAlertTriangle,
  IconCheck,
  IconCircleCheck,
  IconInfoCircle,
  IconRefresh,
  IconX,
} from '@tabler/icons-react';
import { useDesignSystemSource } from '../design-system-context.tsx';
import type { SaveResponse } from '../design-systems-api.ts';
import type { DesignSystemsApiError } from '../design-systems-queries.ts';
import { writeLastDesignSystem } from '../last-design-system.ts';
import { Link } from '../router.tsx';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { cn } from '../ui/cn.ts';
import { groupResults, type useCheckAndSave } from './use-check-and-save.ts';
import { Card, Code, StepHeading } from './wizard-parts.tsx';

type Checks = ReturnType<typeof useCheckAndSave>;

function ResultLine({ result }: { result: CheckResult }) {
  const bad = result.status === 'fail';
  const Icon = bad ? IconX : result.status === 'warn' ? IconAlertTriangle : IconCheck;
  return (
    <li className="grid grid-cols-[18px_84px_1fr] items-baseline gap-2 px-3.5 py-[3px] text-[13px]">
      <Icon
        size={14}
        stroke={1.75}
        aria-label={result.status}
        className={cn('self-center', bad ? 'text-danger' : 'text-muted-foreground')}
      />
      <span className={cn('font-mono text-xs', bad ? 'text-danger' : 'text-muted-foreground')}>
        {result.stage}
      </span>
      <span>{result.message}</span>
      {result.fix && result.status !== 'pass' && (
        <p className="col-start-3 my-0.5 rounded-r-sm border-l-2 border-danger bg-danger/5 px-2 py-1 text-xs">
          <b className="font-semibold">Fix:</b> {result.fix}
        </p>
      )}
    </li>
  );
}

function Saved({ saved, name }: { saved: SaveResponse; name: string }) {
  const source = useDesignSystemSource();
  const usable = source.catalogIds.some((id) => id.startsWith(`${name}@`));
  return (
    <div role="status" className="mt-4 rounded-sm border border-ink bg-panel p-3.5 text-[13px]">
      <p className="flex items-center gap-2 font-semibold">
        <IconCircleCheck size={16} aria-hidden className="text-ok" />
        Saved {name}: catalog <span className="font-mono text-xs">{saved.catalogId}</span>
      </p>
      <p className="mt-2 flex gap-2.5">
        <IconInfoCircle size={16} aria-hidden className="mt-0.5 flex-none text-muted-foreground" />
        <span>
          <b className="font-semibold">Restart the MCP server</b> so your agents see {name}.
          {saved.failed && ' Failing components are marked in the catalog.'}
        </span>
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs text-muted-foreground">Install output</summary>
        <pre className="mt-1 max-h-48 overflow-auto rounded-sm bg-ink p-2 font-mono text-xs text-paper">
          {saved.install.lines.join('\n') || '(nothing printed)'}
        </pre>
      </details>
      <div className="mt-3">
        {usable ? (
          <Button asChild>
            <Link href="/" onClick={() => writeLastDesignSystem(name)}>
              Make a screen with {name}
            </Link>
          </Button>
        ) : (
          <p className="flex items-center gap-3">
            Reload the builder to use it: Vite picks up the new folder on a fresh page load.
            <Button onClick={() => window.location.reload()}>Reload</Button>
          </p>
        )}
      </div>
    </div>
  );
}

/** Step 6: the check kit's results, grouped by component, and what saving did. */
export function StepCheck({
  name,
  order,
  checks,
}: {
  name: string;
  order: readonly string[];
  checks: Checks;
}) {
  const { check, save, results } = checks;
  const passing = results.filter((result) => result.status === 'pass').length;
  const issues = results.filter((result) => result.status === 'fail').length;
  const saveError = save.error as DesignSystemsApiError | null;

  return (
    <>
      <StepHeading title="Check and save">
        The same checks the CLI runs. Each result says which stage found it.
      </StepHeading>
      {check.isPending && (
        <p role="status" className="text-[13px] text-muted-foreground">
          Running the checks…
        </p>
      )}
      {check.error && (
        <p role="alert" className="text-[13px] text-danger">
          {check.error.message}
        </p>
      )}
      {check.data && (
        <>
          <div className="mb-3 flex items-center gap-2.5 text-[13.5px]">
            {issues > 0 && (
              <Badge variant="destructive">
                {issues} issue{issues === 1 ? '' : 's'}
              </Badge>
            )}
            <b className="font-semibold">
              {passing} of {results.length} checks pass
            </b>
            <Button className="ml-auto h-7 px-2.5" disabled={check.isPending} onClick={checks.run}>
              <IconRefresh size={14} stroke={1.75} aria-hidden />
              Run again
            </Button>
          </div>
          <div className="rounded-sm border border-ink bg-panel">
            {groupResults(results, order).map((group) => {
              const failing = group.results.some((result) => result.status === 'fail');
              return (
                <section
                  key={group.component || 'general'}
                  aria-label={group.component || 'General'}
                  className={cn(
                    'border-b border-ink/25 last:border-b-0',
                    failing && 'shadow-[inset_0_0_0_1px_rgb(212_47_47/0.7)]',
                  )}
                >
                  <h3 className="flex items-center gap-2 px-3.5 pt-2.5 pb-1 text-[13px] font-semibold">
                    {group.component || 'General'}{' '}
                    <span className="font-mono text-xs font-normal text-muted-foreground">
                      {group.results.length} checks
                    </span>
                  </h3>
                  <ul className="pb-2">
                    {group.results.map((result) => (
                      <ResultLine key={`${result.stage}-${result.message}`} result={result} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
      {save.isPending && (
        <p role="status" className="mt-4 text-[13px]">
          Saving, and installing dependencies. This can take a minute.
        </p>
      )}
      {saveError && (
        <div role="alert" className="mt-4 text-[13px] text-danger">
          {saveError.message}
          {saveError.install && (
            <pre className="mt-1 max-h-48 overflow-auto rounded-sm bg-ink p-2 font-mono text-xs text-paper">
              {saveError.install.lines.join('\n')}
            </pre>
          )}
        </div>
      )}
      {save.data && <Saved saved={save.data} name={name} />}
      {!save.data && (
        <Card className="mt-4 flex gap-2.5 text-[13px]">
          <IconInfoCircle
            size={16}
            aria-hidden
            className="mt-0.5 flex-none text-muted-foreground"
          />
          <p>
            Saving writes <Code>design-systems/{name}/</Code> and extracts a catalog. After saving,
            restart the MCP server so your agents see it.
          </p>
        </Card>
      )}
    </>
  );
}
