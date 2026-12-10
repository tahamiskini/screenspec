import type { Catalog, Example } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { checkExamples } from './examples.ts';
import { fixtureCatalog } from './testing/fixture-catalog.ts';

function withExamples(component: string, examples: Example[]): Catalog {
  const def = fixtureCatalog.components[component];
  if (!def) throw new Error(`No ${component} in the fixture catalog`);
  return {
    ...fixtureCatalog,
    components: { ...fixtureCatalog.components, [component]: { ...def, examples } },
  };
}

describe('checkExamples', () => {
  it('accepts valid examples', () => {
    const catalog = withExamples('Button', [
      {
        name: 'Filled',
        props: { variant: 'filled', fullWidth: true },
        slots: { children: ['Go'] },
      },
    ]);
    expect(checkExamples(catalog)).toEqual([]);
  });

  it.each([
    ['an unknown prop', { name: 'X', props: { ta: 'center' } }, 'unknown_prop', 'props.ta'],
    [
      'a value not in the list',
      { name: 'X', props: { variant: 'ghost' } },
      'invalid_value',
      'props.variant',
    ],
    [
      'a value of the wrong type',
      { name: 'X', props: { fullWidth: 'yes' } },
      'invalid_value',
      'props.fullWidth',
    ],
    [
      'an unknown slot',
      { name: 'X', props: {}, slots: { icon: ['+'] } },
      'unknown_slot',
      'slots.icon',
    ],
  ] as const)('reports %s', (_case, example, code, path) => {
    const [issue] = checkExamples(withExamples('Button', [example]));
    expect(issue).toMatchObject({ component: 'Button', example: 'X', issue: { code, path } });
  });

  it('does not report what an example leaves out: required props, required slots, placement', () => {
    const catalog = withExamples('TableTr', [{ name: 'Row', props: {} }]);
    const table = catalog.components.Table;
    if (!table) throw new Error('No Table');
    const both: Catalog = {
      ...catalog,
      components: {
        ...catalog.components,
        Table: { ...table, examples: [{ name: 'Empty', props: {} }] },
      },
    };
    expect(checkExamples(both)).toEqual([]);
  });
});
