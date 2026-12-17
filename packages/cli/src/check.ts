import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fetchHint, libraryPackage } from '@screen-builder/adapter-generic';
import { createComponentMap } from '@screen-builder/adapter-generic/map';
import { type CheckResult, err, type ImportRef, ok, type Result } from '@screen-builder/catalog';
import { checkImports, failures, runChecks } from '@screen-builder/check-kit';
import { readCatalog } from '@screen-builder/screens-store';
import { findDesignSystems, generatedFiles, loadGenericSource } from './design-systems.ts';

/** What `check --ds` found. */
export interface DesignSystemChecks {
  readonly results: CheckResult[];
  /** Whether any result is a failure. */
  readonly failed: boolean;
}

/** The generated files that differ from what the generators produce now, as `discovery` results. */
function checkGenerated(
  dir: string,
  files: Readonly<Record<string, string>>,
  name: string,
): CheckResult[] {
  return Object.entries(files).map(([file, text]): CheckResult => {
    const target = path.join(dir, file);
    const current = existsSync(target) ? readFileSync(target, 'utf8') : undefined;
    return current === text
      ? { stage: 'discovery', status: 'pass', message: `${file} is up to date.` }
      : {
          stage: 'discovery',
          status: 'fail',
          message: `${file} ${current === undefined ? 'is missing' : 'is out of date'}.`,
          fix: `Run \`pnpm cli extract --ds ${name}\`, which writes it.`,
        };
  });
}

/** One `types` result per component that the extraction found no props for. */
function checkTypes(raw: unknown, components: readonly string[]): CheckResult[] {
  const props = raw as Record<string, Record<string, unknown> | undefined>;
  return components.flatMap((component): CheckResult[] =>
    Object.keys(props[component] ?? {}).length > 0
      ? []
      : [
          {
            stage: 'types',
            component,
            status: 'fail',
            message: `${component}: no props were found for it.`,
            fix: `Check that ${component} is exported with the type its props are read from (React.ComponentProps<typeof ${component}> in props.ts), and that the library's .d.ts or source files are in the folder.`,
          },
        ],
  );
}

/**
 * Runs the checks for the design system folder `<root>/design-systems/<name>`: the JSON reads and the
 * generated files are current (`discovery`), the extraction found props (`types`), the imports resolve
 * (`import`), and the catalog, component map and a sample screen's TSX export check out (the check kit).
 * The catalog checked is the one for the folder's current version in `catalogsDir`. An unknown name or an
 * unreadable folder is an error; every other problem is a result.
 */
export async function checkDesignSystem(
  root: string,
  name: string,
  catalogsDir: string,
): Promise<Result<DesignSystemChecks, string>> {
  const found = findDesignSystems(root)[name];
  if (!found) return err(`There is no design-systems/${name}/design-system.json in ${root}.`);
  const done = (results: CheckResult[]) => ok({ results, failed: failures(results).length > 0 });

  if (!found.file.ok) {
    return done([
      {
        stage: 'discovery',
        status: 'fail',
        message: found.file.error,
        fix: `Fix design-systems/${name}/design-system.json.`,
      },
    ]);
  }
  const file = found.file.value;
  const results: CheckResult[] = [
    { stage: 'discovery', status: 'pass', message: 'design-system.json is valid.' },
  ];

  let packageName: string;
  let id: { readonly name: string; readonly version: string };
  try {
    packageName = libraryPackage(found.dir, file);
    id = (await loadGenericSource(found.dir, file)).identify();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return done([
      ...results,
      {
        stage: 'discovery',
        status: 'fail',
        message: `The library can't be read: ${message}`,
        fix:
          file.source.kind === 'git'
            ? `The clone of the git source isn't usable here: ${fetchHint(name)}.`
            : 'Check the source in design-system.json: the folder must exist and have a package.json with a name and a version.',
      },
    ]);
  }
  const generated = generatedFiles(found.dir, file);
  if (generated.ok) results.push(...checkGenerated(found.dir, generated.value, name));

  const catalogId = `${id.name}@${id.version}`;
  const catalog = readCatalog(catalogsDir, catalogId);
  if (!catalog.ok) {
    return done([
      ...results,
      {
        stage: 'catalog',
        status: 'fail',
        message: `There is no catalog for ${catalogId} in ${catalogsDir}.`,
        fix: `Run \`pnpm cli extract --ds ${name}\`.`,
      },
    ]);
  }
  const rawFile = path.join(catalogsDir, catalogId, 'raw.json');
  if (existsSync(rawFile)) {
    results.push(
      ...checkTypes(
        JSON.parse(readFileSync(rawFile, 'utf8')),
        file.components.map((entry) => entry.name),
      ),
    );
  }

  // The kit needs imports, starters and the stack emitter, not render functions
  const renders = Object.fromEntries(file.components.map((entry) => [entry.name, () => null]));
  const map = createComponentMap(file, renders, { name, packageName });
  const imports: Record<string, ImportRef> = Object.fromEntries(
    Object.entries(map.components).map(([component, entry]) => [component, entry.import]),
  );
  results.push(
    ...runChecks({ cwd: found.dir, catalog: catalog.value, map }),
    ...checkImports({ cwd: found.dir, imports }),
  );
  return done(results);
}

const MARK = { pass: 'ok  ', warn: 'warn', fail: 'FAIL' } as const;

/** The report `check` prints: results grouped by component (the rest under "General"), with fixes. */
export function formatChecks(name: string, results: readonly CheckResult[]): string[] {
  const groups = new Map<string, CheckResult[]>();
  for (const result of results) {
    const key = result.component ?? 'General';
    groups.set(key, [...(groups.get(key) ?? []), result]);
  }
  const lines = [`Checks for ${name}`];
  for (const [component, group] of [...groups].sort(([a], [b]) => compareGroups(a, b))) {
    lines.push('', component);
    for (const result of group) {
      lines.push(`  ${MARK[result.status]} ${result.stage.padEnd(9)} ${result.message}`);
      if (result.fix && result.status !== 'pass') lines.push(`       fix: ${result.fix}`);
    }
  }
  const failed = failures(results).length;
  const warned = results.filter((result) => result.status === 'warn').length;
  lines.push(
    '',
    failed > 0
      ? `${failed} failed, ${warned} warnings`
      : `All ${results.length} checks passed${warned > 0 ? ` (${warned} warnings)` : ''}`,
  );
  return lines;
}

function compareGroups(a: string, b: string): number {
  if (a === 'General') return -1;
  if (b === 'General') return 1;
  return 0;
}
