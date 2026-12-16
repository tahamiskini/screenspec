import path from 'node:path';
import type {
  Catalog,
  ComponentDef,
  ComponentMap,
  ComponentMapEntry,
  StackEmitter,
} from '@screen-builder/catalog';
import { componentImport } from '@screen-builder/spec';
import { fixtureCatalog } from '@screen-builder/spec/testing';

/** The package folder: the check's `cwd`, so `react` resolves from this package's `node_modules`. */
export const CWD = path.join(import.meta.dirname, '../..');

/** Maps the fake `test` library (the fixture catalog's source) to its declaration file. */
export const COMPILER_OPTIONS = {
  paths: {
    test: [path.join(import.meta.dirname, 'test-lib.d.ts')],
    'test/avatar': [path.join(import.meta.dirname, 'test-lib-avatar.d.ts')],
  },
};

export const catalog: Catalog = fixtureCatalog;

/** A component map for the fixture catalog, with imports taken from the catalog like the MCP server does. */
export function fixtureMap(
  overrides: Readonly<Record<string, Partial<ComponentMapEntry<unknown>>>> = {},
  extra: Partial<ComponentMap<unknown>> = {},
): ComponentMap<unknown> {
  const components = Object.fromEntries(
    Object.values(catalog.components).map((def) => [
      def.name,
      { render: 'div', import: componentImport(catalog, def), ...overrides[def.name] },
    ]),
  );
  return { designSystem: 'mantine', components, ...extra };
}

/** A stack written as the fixture library's `Row` component. */
export const rowStack: StackEmitter = ({ gap }) => ({
  tag: 'Row',
  attributes: [`gap={${gap}}`],
  imports: [{ from: 'test', name: 'Row' }],
});

/** A component of the fixture catalog, to build variations from. */
export function def(name: string): ComponentDef {
  const found = catalog.components[name];
  if (!found) throw new Error(`The fixture catalog has no ${name}`);
  return found;
}
