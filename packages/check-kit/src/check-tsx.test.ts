import type { Catalog, PropDef } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { checkImports } from './check-imports.ts';
import { checkTsx } from './check-tsx.ts';
import { failures, runChecks } from './run-checks.ts';
import { COMPILER_OPTIONS, CWD, catalog, def, fixtureMap, rowStack } from './testing/fixtures.ts';

const options = { cwd: CWD, catalog, compilerOptions: COMPILER_OPTIONS };
const summary = (results: ReturnType<typeof checkTsx>) =>
  failures(results).map(({ stage, component }) => [stage, component]);

describe('checkTsx', () => {
  it('passes a sample screen that type-checks, with the default div stack', () => {
    const results = checkTsx({ ...options, map: fixtureMap() });
    expect(summary(results)).toEqual([]);
    expect(results.map((r) => r.stage)).toEqual(
      expect.arrayContaining(['import', 'export', 'stack']),
    );
  });

  it('passes a stack written as a library component', () => {
    expect(summary(checkTsx({ ...options, map: fixtureMap({}, { stack: rowStack }) }))).toEqual([]);
  });

  it.each([
    ['a module that does not exist', { from: 'tset', name: 'Button' }, 'Button'],
    ['a name the module does not export', { from: 'test', name: 'Buton' }, 'Button'],
    [
      'a default import of a module with none',
      { from: 'test', name: 'Button', kind: 'default' as const },
      'Button',
    ],
  ])('reports %s as an import failure with a fix', (_label, wrong, component) => {
    const results = checkTsx({ ...options, map: fixtureMap({ [component]: { import: wrong } }) });
    expect(summary(results)).toContainEqual(['import', component]);
    const result = failures(results).find((r) => r.stage === 'import');
    expect(result?.message).toMatch(/TS|Cannot find|has no/i);
    expect(result?.fix).toBeTruthy();
    if (!('kind' in wrong)) {
      expect(failures(results).every((r) => r.stage === 'import')).toBe(true);
    }
  });

  it('reports a stack that does not type-check as a stack failure', () => {
    const map = fixtureMap(
      {},
      {
        stack: ({ gap }) => ({
          tag: 'Row',
          attributes: [`spacing={${gap}}`],
          imports: [{ from: 'test', name: 'Row' }],
        }),
      },
    );
    const results = checkTsx({ ...options, map });
    expect(summary(results)).toEqual([
      ['stack', undefined],
      ['stack', undefined],
      ['stack', undefined],
    ]);
  });

  it('reports a stack import that does not resolve as a stack failure', () => {
    const map = fixtureMap(
      {},
      {
        stack: ({ gap }) => ({
          tag: 'Row',
          attributes: [`gap={${gap}}`],
          imports: [{ from: 'test', name: 'Rows' }],
        }),
      },
    );
    expect(summary(checkTsx({ ...options, map })).every(([stage]) => stage === 'stack')).toBe(true);
  });

  it('reports a props problem in the sample as an export failure for the component', () => {
    const map = fixtureMap({ Button: { starter: { props: { variant: 'huge' } } } });
    const broken: Catalog = {
      ...catalog,
      components: {
        ...catalog.components,
        Button: {
          ...def('Button'),
          props: {
            ...def('Button').props,
            variant: { ...(def('Button').props.variant as PropDef), type: { kind: 'string' } },
          },
        },
      },
    };
    const results = checkTsx({ ...options, catalog: broken, map });
    expect(summary(results)).toContainEqual(['export', 'Button']);
  });
});

describe('runChecks', () => {
  it('runs the catalog, map and TSX checks together', () => {
    expect(failures(runChecks({ ...options, map: fixtureMap() }))).toEqual([]);
  });
});

describe('checkImports', () => {
  it.each([
    ['a named import', { Button: { from: 'test', name: 'Button' } }, []],
    ['a member of an export', { TableTr: { from: 'test', name: 'Table', member: 'Tr' } }, []],
    [
      'a default import',
      { Avatar: { from: 'test/avatar', name: 'Avatar', kind: 'default' as const } },
      [],
    ],
    ['a missing module', { Button: { from: 'nowhere', name: 'Button' } }, ['Button']],
    ['a missing export', { Button: { from: 'test', name: 'Nope' } }, ['Button']],
    ['a missing member', { TableTr: { from: 'test', name: 'Table', member: 'Td' } }, ['TableTr']],
    [
      'a missing default export',
      { Button: { from: 'test', name: 'Button', kind: 'default' as const } },
      ['Button'],
    ],
  ])('%s', (_label, imports, failing) => {
    const results = checkImports({ cwd: CWD, imports, compilerOptions: COMPILER_OPTIONS });
    expect(failures(results).map((r) => r.component)).toEqual(failing);
    expect(results).toHaveLength(Object.keys(imports).length);
    for (const result of failures(results)) expect(result.fix).toBeTruthy();
  });
});
