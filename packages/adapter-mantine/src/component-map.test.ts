import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { identify } from './adapter.ts';
import { mantineMap } from './component-map.ts';

describe('mantineMap', () => {
  it('has an entry for every catalog component, and nothing else', () => {
    const { version } = identify();
    const file = path.join(
      import.meta.dirname,
      `../../../catalogs/mantine@${version}/catalog.json`,
    );
    const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;
    expect(Object.keys(mantineMap.components).sort()).toEqual(
      Object.keys(catalog.components).sort(),
    );
  });
});
