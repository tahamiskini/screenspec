import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { designSystemNames } from '../score-code.ts';
import type { DesignSystemNames } from '../types.ts';
import { TEMPLATES_DIR } from './paths.ts';

/**
 * Where to read the names a design system exports, relative to its template app. Mantine ships as a
 * package, so its index lists every component. shadcn/ui is copied source with no package, so only the
 * components of `raw.json` are known there.
 */
const PACKAGE_INDEX: Readonly<Record<string, string>> = {
  mantine: 'node_modules/@mantine/core/esm/index.mjs',
};

/** The capitalised names in the last `export { ... }` of a bundled index: components, not hooks or helpers. */
function exportedComponents(index: string): string[] {
  const exports = [...index.matchAll(/^export \{([^}]*)\};?\s*$/gm)].at(-1)?.[1] ?? '';
  return exports
    .split(',')
    .map(
      (entry) =>
        entry
          .split(/\s+as\s+/)
          .at(-1)
          ?.trim() ?? '',
    )
    .filter((name) => /^[A-Z][a-z]/.test(name));
}

/**
 * The full component and prop names of a design system: `catalogs/<id>/raw.json` (every prop of each
 * curated component, Mantine style props such as `mb` included) plus the components the design system's
 * package exports. `undefined` when there is no `raw.json`.
 */
export async function loadDesignSystemNames(
  catalogsDir: string,
  id: string,
  designSystem: string,
): Promise<DesignSystemNames | undefined> {
  let raw: Record<string, Record<string, unknown>>;
  try {
    raw = JSON.parse(await readFile(path.join(catalogsDir, id, 'raw.json'), 'utf8'));
  } catch {
    return undefined;
  }
  const indexFile = PACKAGE_INDEX[designSystem];
  let exported: string[] = [];
  if (indexFile) {
    try {
      exported = exportedComponents(
        await readFile(path.join(TEMPLATES_DIR, designSystem, indexFile), 'utf8'),
      );
    } catch {
      // The template app is not installed: only the components of raw.json are known.
    }
  }
  return designSystemNames(raw, exported);
}
