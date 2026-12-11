import { describe, expect, it } from 'vitest';
import { catalogImports } from './catalog-imports.ts';
import { fixtureCatalog } from './testing/fixture-catalog.ts';

const catalog = {
  ...fixtureCatalog,
  designSystem: { ...fixtureCatalog.designSystem, source: 'npm:@mantine/core' },
};

describe('catalogImports', () => {
  it.each([
    ['a plain component', 'Button', { from: '@mantine/core', name: 'Button' }],
    ['a part', 'TableTr', { from: '@mantine/core', name: 'Table', member: 'Tr' }],
  ])('%s', (_label, component, expected) => {
    expect(catalogImports(catalog)[component]).toEqual({ import: expected });
  });

  it('has one entry per component', () => {
    expect(Object.keys(catalogImports(catalog)).sort()).toEqual(
      Object.keys(catalog.components).sort(),
    );
  });

  it('uses the source as is when it has no npm: prefix', () => {
    expect(catalogImports(fixtureCatalog).Card).toEqual({ import: { from: 'test', name: 'Card' } });
  });
});
