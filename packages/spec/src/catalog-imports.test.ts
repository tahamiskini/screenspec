import type { Catalog, ComponentDef } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { catalogImports, catalogStack, componentImport } from './catalog-imports.ts';
import { toTsx } from './export-tsx.ts';
import { acmeCatalog, acmeSpec } from './testing/acme-catalog.ts';
import { fixtureCatalog, loginSpec } from './testing/fixture-catalog.ts';
import type { SpecNode } from './types.ts';
import { validate } from './validate.ts';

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

describe('componentImport with a per-component module', () => {
  it('imports a component from its own module and the others from the source', () => {
    expect(componentImport(acmeCatalog, acmeCatalog.components.Chip as ComponentDef)).toEqual({
      from: '@acme/ui/chip',
      name: 'Chip',
    });
    expect(componentImport(acmeCatalog, acmeCatalog.components.Panel as ComponentDef)).toEqual({
      from: '@acme/ui',
      name: 'Panel',
    });
  });

  it('gives the TSX export one import line per module', () => {
    expect(toTsx(acmeSpec, catalogImports(acmeCatalog))).toContain(
      "import { Heading, Panel } from '@acme/ui';\nimport { Chip } from '@acme/ui/chip';",
    );
  });
});

describe('acmeCatalog', () => {
  it('has a spec that validates cleanly', () => {
    expect(validate(acmeSpec, acmeCatalog)).toEqual([]);
  });
});

describe('componentImport with a default export', () => {
  it('marks the import as default', () => {
    const avatar: ComponentDef = {
      ...fixtureCatalog.components.Card,
      name: 'Avatar',
      module: 'kite-ui/avatar',
      importKind: 'default',
      origin: { file: 'a.ts', symbol: 'Avatar' },
    } as ComponentDef;
    expect(componentImport(fixtureCatalog, avatar)).toEqual({
      from: 'kite-ui/avatar',
      name: 'Avatar',
      kind: 'default',
    });
  });
});

describe('what the catalog says about layout', () => {
  const withLayout = {
    ...fixtureCatalog,
    components: {
      ...fixtureCatalog.components,
      Button: { ...fixtureCatalog.components.Button, inline: { unless: 'fullWidth' } },
    },
    stack: {
      import: { from: 'test', name: 'Stack' },
      gap: 'gap',
      gapUnit: 4,
      direction: { prop: 'direction', row: 'horizontal', column: 'vertical' },
    },
  } as Catalog;
  const main = (children: SpecNode[]) =>
    toTsx(loginSpec(children), catalogImports(withLayout), catalogStack(withLayout));

  it('keeps a button in a region at its own width, unless it is full width', () => {
    expect(main([{ id: 'a', component: 'Button' }])).toContain(
      "<Button style={{ alignSelf: 'flex-start' }} />",
    );
    expect(main([{ id: 'a', component: 'Button', props: { fullWidth: true } }])).not.toContain(
      'alignSelf',
    );
  });

  it("writes a stack as the design system's own component", () => {
    const code = main([
      { id: 's', component: '@stack', props: { direction: 'row', gap: 'sm' }, slots: {} },
    ]);
    expect(code).toContain('<Stack gap={2} direction="horizontal"');
    expect(code).toContain("import { Stack, Title } from 'test';");
  });

  it('has no stack when the catalog says nothing', () => {
    expect(catalogStack(fixtureCatalog)).toBeUndefined();
  });
});
