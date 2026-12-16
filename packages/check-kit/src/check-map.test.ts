import { describe, expect, it } from 'vitest';
import { checkMap } from './check-map.ts';
import { catalog, fixtureMap } from './testing/fixtures.ts';

const failed = (results: ReturnType<typeof checkMap>) =>
  results
    .filter((result) => result.status === 'fail')
    .map(({ stage, component }) => [stage, component]);

describe('checkMap', () => {
  it('passes a map that matches the catalog', () => {
    const results = checkMap(catalog, fixtureMap());
    expect(failed(results)).toEqual([]);
    expect(results.filter((r) => r.stage === 'import' && r.status === 'pass')).toHaveLength(
      Object.keys(catalog.components).length,
    );
  });

  it.each([
    [
      'a component missing from the map',
      () => {
        const { Title: _, ...rest } = fixtureMap().components;
        return { ...fixtureMap(), components: rest };
      },
      [['catalog', 'Title']],
    ],
    [
      'a map entry that is not in the catalog',
      () => {
        const map = fixtureMap();
        return {
          ...map,
          components: { ...map.components, Ghost: fixtureMap().components.Card as never },
        };
      },
      [['catalog', 'Ghost']],
    ],
    [
      'a different module than the catalog',
      () => fixtureMap({ Button: { import: { from: '@mantine/core', name: 'Button' } } }),
      [['import', 'Button']],
    ],
    [
      'a part imported as its own export',
      () => fixtureMap({ TableTr: { import: { from: 'test', name: 'TableTr' } } }),
      [['import', 'TableTr']],
    ],
    [
      'a default import where the catalog says named',
      () => fixtureMap({ Card: { import: { from: 'test', name: 'Card', kind: 'default' } } }),
      [['import', 'Card']],
    ],
    [
      'a header cell that is not in the map',
      () => fixtureMap({ TableTr: { headerCell: 'TableTh' } }),
      [['catalog', 'TableTr']],
    ],
    [
      'a starter that names an unknown component',
      () => fixtureMap({ Table: { starter: { slots: { children: [{ component: 'Nope' }] } } } }),
      [['catalog', 'Table']],
    ],
  ])('fails %s', (_label, build, expected) => {
    const results = checkMap(catalog, build());
    expect(failed(results)).toEqual(expected);
    expect(results.find((r) => r.status === 'fail')?.fix).toBeTruthy();
  });

  it('accepts an explicit named kind', () => {
    const results = checkMap(
      catalog,
      fixtureMap({ Card: { import: { from: 'test', name: 'Card', kind: 'named' } } }),
    );
    expect(failed(results)).toEqual([]);
  });
});
