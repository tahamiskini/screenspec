import type { Catalog } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { checkCatalog } from './check-catalog.ts';
import { catalog, def } from './testing/fixtures.ts';

const summary = (value: Catalog) =>
  checkCatalog(value)
    .filter((result) => result.status !== 'pass')
    .map(({ status, component }) => [status, component]);

describe('checkCatalog', () => {
  it('passes the fixture catalog', () => {
    expect(summary(catalog)).toEqual([]);
  });

  it.each<[string, Catalog, unknown[][]]>([
    ['an unsupported format', { ...catalog, irVersion: 1 as never }, [['fail', undefined]]],
    [
      'a component with nothing to edit',
      {
        ...catalog,
        components: {
          ...catalog.components,
          Empty: { ...def('Table'), name: 'Empty', props: {}, slots: {} },
        },
      },
      [['warn', 'Empty']],
    ],
    [
      'an example that sets a prop the component does not have',
      {
        ...catalog,
        components: {
          ...catalog.components,
          Card: { ...def('Card'), examples: [{ name: 'Wide', props: { width: 3 } }] },
        },
      },
      [['fail', 'Card']],
    ],
  ])('reports %s', (_label, value, expected) => {
    expect(summary(value)).toEqual(expected);
    expect(checkCatalog(value).find((r) => r.status !== 'pass')?.fix).toBeTruthy();
  });
});
