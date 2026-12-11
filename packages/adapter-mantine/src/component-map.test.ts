import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { identify } from './adapter.ts';
import { mantineMap } from './component-map.ts';

describe('mantineMap', () => {
  const file = path.join(
    import.meta.dirname,
    `../../../catalogs/mantine@${identify().version}/catalog.json`,
  );
  const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;

  it('has an entry for every catalog component, and nothing else', () => {
    expect(Object.keys(mantineMap.components).sort()).toEqual(
      Object.keys(catalog.components).sort(),
    );
  });

  // The MCP server has no component map and writes TSX imports from the catalog's symbols instead
  it('imports each component the way its catalog symbol names it', () => {
    for (const [name, entry] of Object.entries(mantineMap.components)) {
      const { name: imported, member } = entry.import;
      expect(member ? `${imported}.${member}` : imported).toBe(
        catalog.components[name]?.origin.symbol,
      );
      expect(`npm:${entry.import.from}`).toBe(catalog.designSystem.source);
    }
  });

  it('lets a Button take the row when it is full width, and names real header cells', () => {
    const { inline } = mantineMap.components.Button ?? {};
    expect(typeof inline === 'function' && inline({})).toBe(true);
    expect(typeof inline === 'function' && inline({ fullWidth: true })).toBe(false);
    for (const entry of Object.values(mantineMap.components)) {
      if (entry.headerCell) expect(mantineMap.components[entry.headerCell]).toBeDefined();
    }
  });
});
