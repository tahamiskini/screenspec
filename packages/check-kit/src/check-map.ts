import type { Catalog, CheckResult, ComponentMap, ImportRef } from '@screen-builder/catalog';
import { componentImport } from '@screen-builder/spec';

/** An import as text, e.g. `{ Table.Tr } from '@mantine/core'`, for messages. */
export function importText(ref: ImportRef): string {
  const name = ref.member ? `${ref.name}.${ref.member}` : ref.name;
  return ref.kind === 'default'
    ? `default ${name} from '${ref.from}'`
    : `{ ${name} } from '${ref.from}'`;
}

function sameImport(a: ImportRef, b: ImportRef): boolean {
  return (
    a.from === b.from &&
    a.name === b.name &&
    (a.member ?? '') === (b.member ?? '') &&
    (a.kind ?? 'named') === (b.kind ?? 'named')
  );
}

/**
 * Checks that the component map and the catalog describe the same components, and that the map imports
 * each one the way the catalog alone does (the MCP server has no map, so it writes the catalog's imports).
 */
export function checkMap(catalog: Catalog, map: ComponentMap<unknown>): CheckResult[] {
  const results: CheckResult[] = [];
  const mapped = new Set(Object.keys(map.components));

  for (const [name, def] of Object.entries(catalog.components)) {
    const entry = map.components[name];
    if (!entry) {
      results.push({
        stage: 'catalog',
        component: name,
        status: 'fail',
        message: `${name} is in the catalog but not in the component map.`,
        fix: `Add ${name} to the component map, or take it out of the curation and extract again.`,
      });
      continue;
    }
    results.push({
      stage: 'catalog',
      component: name,
      status: 'pass',
      message: `${name} is in the catalog and the component map.`,
    });
    const expected = componentImport(catalog, def);
    results.push(
      sameImport(entry.import, expected)
        ? {
            stage: 'import',
            component: name,
            status: 'pass',
            message: `${name} is imported as ${importText(expected)}.`,
          }
        : {
            stage: 'import',
            component: name,
            status: 'fail',
            message: `The map imports ${name} as ${importText(entry.import)}, but the catalog says ${importText(expected)}.`,
            fix: `Make the component's import in the map match its catalog module and symbol (${importText(expected)}), or extract again.`,
          },
    );
    if (entry.headerCell !== undefined && !mapped.has(entry.headerCell)) {
      results.push(unknown(name, 'its header cell', entry.headerCell));
    }
    for (const used of starterComponents(entry.starter)) {
      if (!mapped.has(used)) results.push(unknown(name, 'its starter', used));
    }
  }

  for (const name of mapped) {
    if (catalog.components[name]) continue;
    results.push({
      stage: 'catalog',
      component: name,
      status: 'fail',
      message: `${name} is in the component map but not in the catalog.`,
      fix: `Remove ${name} from the component map, or add it to the curation and extract again.`,
    });
  }
  return results;
}

function unknown(component: string, what: string, name: string): CheckResult {
  return {
    stage: 'catalog',
    component,
    status: 'fail',
    message: `${what} of ${component} names ${name}, which is not in the component map.`,
    fix: `Use a component that exists, or add ${name} to the map and the catalog.`,
  };
}

interface Starter {
  readonly slots?: Readonly<
    Record<string, readonly (string | ({ readonly component: string } & Starter))[]>
  >;
}

/** Every component a starter names, at any depth. */
function starterComponents(starter: Starter | undefined): string[] {
  return Object.values(starter?.slots ?? {})
    .flat()
    .flatMap((item) =>
      typeof item === 'string' ? [] : [item.component, ...starterComponents(item)],
    );
}
