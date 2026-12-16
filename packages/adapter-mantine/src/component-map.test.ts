import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import { checkCatalog, checkMap, checkTsx, failures } from '@screen-builder/check-kit';
import { describe, expect, it } from 'vitest';
import { identify } from './adapter.ts';
import { mantineMap } from './component-map.ts';

describe('mantineMap', () => {
  const file = path.join(
    import.meta.dirname,
    `../../../catalogs/mantine@${identify().version}/catalog.json`,
  );
  const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;

  it('matches the catalog, imports the way the catalog does, and has a valid catalog', () => {
    expect(failures(checkCatalog(catalog))).toEqual([]);
    expect(failures(checkMap(catalog, mantineMap))).toEqual([]);
  });

  it('exports a sample screen with every component to TSX that type-checks', () => {
    const results = checkTsx({
      cwd: path.join(import.meta.dirname, '..'),
      catalog,
      map: mantineMap,
    });
    expect(failures(results)).toEqual([]);
  }, 120_000);

  it('lets a Button take the row when it is full width', () => {
    const { inline } = mantineMap.components.Button ?? {};
    expect(typeof inline === 'function' && inline({})).toBe(true);
    expect(typeof inline === 'function' && inline({ fullWidth: true })).toBe(false);
  });
});
