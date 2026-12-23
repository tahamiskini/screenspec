import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ComponentDef, DesignSystemId } from '@screen-builder/catalog';
import { extractComponent, loadProgram, type PropsEntry } from '@screen-builder/extract-ts';
import { CATEGORIES } from './curation.ts';
import { INLINE } from './inline.ts';
import { MODULE_PREFIX, moduleFor } from './module.ts';

const PACKAGE_ROOT = path.join(import.meta.dirname, '..');
const UI_DIR = path.join(PACKAGE_ROOT, 'ui');

/** The shadcn/ui registry style the committed component files come from. */
export const STYLE = 'new-york-v4';

/**
 * The committed component files, as `name@version`'s version: the style name plus the first 8 characters
 * of a SHA-256 over every file in `ui/` (names and contents, in name order), so editing a component
 * changes the version (ADR 13). shadcn/ui has no semver.
 */
export function identify(): DesignSystemId {
  const hash = createHash('sha256');
  for (const file of readdirSync(UI_DIR).sort()) {
    hash
      .update(`${file}\0`)
      .update(readFileSync(path.join(UI_DIR, file)))
      .update('\0');
  }
  return {
    name: 'shadcn',
    version: `${STYLE}-${hash.digest('hex').slice(0, 8)}`,
    source: `local:${MODULE_PREFIX}`,
  };
}

/** Where each component's props live: the aliases in `props.ts`, as the components export none. */
export function entriesFor(components: readonly string[]): PropsEntry[] {
  return components.map((component) => ({
    component,
    module: './src/props.ts',
    propsType: `${component}Props`,
    symbol: component,
  }));
}

/**
 * Reads the props of the given components from the committed files, in the order given, and records the
 * module each is imported from (one module per component, unlike Mantine's single package).
 */
export function extract(components: readonly string[]): ComponentDef[] {
  const entries = entriesFor([...components].sort());
  const loaded = loadProgram({ cwd: PACKAGE_ROOT, entries });
  const byName = new Map(
    entries.map((entry) => [entry.component, extractComponent(loaded, entry)]),
  );
  return components.flatMap((name) => {
    const def = byName.get(name);
    if (!def) return [];
    const category = CATEGORIES[name];
    const inline = INLINE[name];
    return [
      {
        ...def,
        module: moduleFor(name),
        ...(category ? { category } : {}),
        ...(inline ? { inline } : {}),
      },
    ];
  });
}
