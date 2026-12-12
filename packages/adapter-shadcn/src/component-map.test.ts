import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { identify } from './adapter.ts';
import { shadcnMap } from './component-map.ts';

describe('shadcnMap', () => {
  const { name, version } = identify();
  const file = path.join(import.meta.dirname, `../../../catalogs/${name}@${version}/catalog.json`);
  const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;

  it('has an entry for every catalog component, and nothing else', () => {
    expect(Object.keys(shadcnMap.components).sort()).toEqual(
      Object.keys(catalog.components).sort(),
    );
  });

  // The MCP server has no component map and writes TSX imports from the catalog's module and symbols
  it('imports each component from its catalog module, by its own name', () => {
    for (const [component, entry] of Object.entries(shadcnMap.components)) {
      expect(entry.import).toEqual({
        from: catalog.components[component]?.module,
        name: component,
      });
      expect(entry.import.member).toBeUndefined();
      expect(catalog.components[component]?.origin.symbol).toBe(component);
    }
  });

  it('names real header cells and starter components', () => {
    const known = (component: string) => shadcnMap.components[component] !== undefined;
    const used = (items: readonly unknown[] | undefined): string[] =>
      (items ?? []).flatMap((item) =>
        typeof item === 'string'
          ? []
          : [
              (item as { component: string }).component,
              ...used(
                Object.values((item as { slots?: Record<string, unknown[]> }).slots ?? {}).flat(),
              ),
            ],
      );
    for (const entry of Object.values(shadcnMap.components)) {
      const starter = Object.values(entry.starter?.slots ?? {}).flat();
      expect(used(starter).every(known)).toBe(true);
    }
  });

  it('wraps screens in the theme', () => {
    expect(shadcnMap.provider).toBeDefined();
  });
});
