import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import { checkCatalog, checkMap, checkTsx, failures } from '@screen-builder/check-kit';
import { describe, expect, it } from 'vitest';
import { identify } from './adapter.ts';
import { shadcnMap } from './component-map.ts';

describe('shadcnMap', () => {
  const { name, version } = identify();
  const file = path.join(import.meta.dirname, `../../../catalogs/${name}@${version}/catalog.json`);
  const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;

  it('matches the catalog, imports the way the catalog does, and has a valid catalog', () => {
    expect(failures(checkCatalog(catalog))).toEqual([]);
    expect(failures(checkMap(catalog, shadcnMap))).toEqual([]);
  });

  it('exports a sample screen with every component to TSX that type-checks', () => {
    const results = checkTsx({
      cwd: path.join(import.meta.dirname, '..'),
      catalog,
      map: shadcnMap,
      // The alias the components are imported through, as the builder and the harness resolve it
      compilerOptions: {
        paths: { '@/components/ui/*': [path.join(import.meta.dirname, '../ui/*')] },
      },
    });
    expect(failures(results)).toEqual([]);
  }, 120_000);

  it('wraps screens in the theme', () => {
    expect(shadcnMap.provider).toBeDefined();
  });
});
