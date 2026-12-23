import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ComponentDef, DesignSystemId } from '@screen-builder/catalog';
import { extractComponent, loadProgram, type PropsEntry } from '@screen-builder/extract-ts';
import { INLINE } from './inline.ts';

const MODULE = '@mantine/core';
const PACKAGE_ROOT = path.join(import.meta.dirname, '..');

/** The installed Mantine version. Read from disk because the package doesn't export its package.json. */
export function identify(): DesignSystemId {
  const file = path.join(PACKAGE_ROOT, 'node_modules', MODULE, 'package.json');
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as { version: string };
  return { name: 'mantine', version: pkg.version, source: `npm:${MODULE}` };
}

/**
 * Where each component's props live. A compound part is named without its dot ("TableThead") and
 * referenced with it ("Table.Thead").
 */
export function entriesFor(components: readonly string[]): PropsEntry[] {
  return components.map((component) => {
    const parts = component.match(/^([A-Z][a-z0-9]*)([A-Z].*)?$/);
    return {
      component,
      module: MODULE,
      propsType: `${component}Props`,
      symbol: component,
      ...(parts?.[2] && isCompoundPart(component) ? { symbol: `${parts[1]}.${parts[2]}` } : {}),
    };
  });
}

/** Compound parts are listed explicitly; most PascalCase names (e.g. "TextInput") are not parts. */
const COMPOUND_PARTS = new Set([
  'CardSection',
  'TableThead',
  'TableTbody',
  'TableTr',
  'TableTh',
  'TableTd',
]);

function isCompoundPart(component: string): boolean {
  return COMPOUND_PARTS.has(component);
}

/**
 * Reads the props of the given components from the installed `@mantine/core` types, in the order given.
 * The program always loads them in name order: TypeScript orders union members by when it first sees
 * them, so a different load order would reorder allowed values in the committed catalog.
 */
export function extract(components: readonly string[]): ComponentDef[] {
  const entries = entriesFor([...components].sort());
  const loaded = loadProgram({ cwd: PACKAGE_ROOT, entries });
  const byName = new Map(
    entries.map((entry) => [entry.component, extractComponent(loaded, entry)]),
  );
  return components.flatMap((name) => {
    const def = byName.get(name);
    const inline = INLINE[name];
    return def ? [{ ...def, ...(inline ? { inline } : {}) }] : [];
  });
}
