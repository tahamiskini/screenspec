import { type Catalog, stableStringify } from '@screen-builder/catalog';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import mantineJson from '../../../catalogs/mantine@9.9.0/catalog.json' with { type: 'json' };
import loginJson from '../../../screens/login.screen.json' with { type: 'json' };
import teamJson from '../../../screens/team-members.screen.json' with { type: 'json' };
import { toJsonSchema } from './export-schema.ts';
import { fixtureCatalog, loginSpec } from './testing/fixture-catalog.ts';
import type { SlotItem, Spec } from './types.ts';
import { validate } from './validate.ts';

function schemaCheck(catalog: Catalog): (spec: unknown) => boolean {
  const check = new Ajv2020({ allErrors: true, strict: true }).compile(toJsonSchema(catalog));
  return (spec) => check(spec);
}

const fits = schemaCheck(fixtureCatalog);
const main = (...items: unknown[]) => loginSpec(items as SlotItem[]);
const button = (rest: Record<string, unknown>) => main({ id: 'b', component: 'Button', ...rest });

/** Specs the validator and the schema must agree on, with whether they are valid. */
const cases: [string, unknown, boolean][] = [
  ['the login spec', loginSpec(), true],
  ['nodes without ids, and text in a region', main('Hello', { component: 'Button' }), true],
  ['an open list with a value outside it', button({ props: { color: 'green' } }), true],
  [
    'a closed object with its fields',
    button({ props: { gradient: { from: 'a', to: 'b' } } }),
    true,
  ],
  [
    'a table with its required content',
    main({
      component: 'Table',
      slots: { children: [{ component: 'TableTr', props: { label: 'x' } }] },
    }),
    true,
  ],
  ['a value outside a closed list', button({ props: { variant: 'filed' } }), false],
  ['a number for an open list of strings', button({ props: { color: 5 } }), false],
  [
    'a closed object with an extra field',
    button({ props: { gradient: { from: 'a', to: 'b', via: 'c' } } }),
    false,
  ],
  ['a closed object missing a field', button({ props: { gradient: { from: 'a' } } }), false],
  ['an unknown prop', button({ props: { size: 'md' } }), false],
  ['a callback prop', button({ props: { onClick: 'go()' } }), false],
  ['an unknown slot', button({ slots: { icon: ['x'] } }), false],
  ['two items in a single slot', button({ slots: { leftSection: ['a', 'b'] } }), false],
  ['a node in a text-only slot', button({ slots: { children: [{ component: 'Title' }] } }), false],
  [
    'text in a slot that takes components',
    main({ component: 'Table', slots: { children: ['x'] } }),
    false,
  ],
  ['a missing required slot', main({ component: 'Table' }), false],
  ['an empty required slot', main({ component: 'Table', slots: { children: [] } }), false],
  [
    'a missing required prop',
    main({ component: 'Table', slots: { children: [{ component: 'TableTr' }] } }),
    false,
  ],
  ['an unknown component', main({ component: 'Buton' }), false],
  [
    'a stack with its props and a button',
    main({
      component: '@stack',
      props: { direction: 'row', gap: 'sm', wrap: true },
      slots: { children: [{ component: 'Button' }, 'text'] },
    }),
    true,
  ],
  [
    'a stack with a gap outside the scale',
    main({ component: '@stack', props: { gap: 'huge' } }),
    false,
  ],
  ['an unknown built-in', main({ component: '@grid' }), false],
  ['an unknown key on a node', main({ component: 'Button', children: ['Go'] }), false],
  ['an id that is not a string', main({ id: 3, component: 'Button' }), false],
  ['an unknown layout', { ...loginSpec(), layout: 'grid' }, false],
  [
    'a region the layout lacks',
    { ...loginSpec(), regions: { ...loginSpec().regions, sidebar: [] } },
    false,
  ],
  [
    'another design system',
    { ...loginSpec(), designSystem: { name: 'mantine', version: '8.0.0' } },
    false,
  ],
  ['an empty name', { ...loginSpec(), name: '' }, false],
  ['another spec version', { ...loginSpec(), specVersion: 2 }, false],
  ['regions that are not an object', { ...loginSpec(), regions: [] }, false],
  ['a non-object', 'login', false],
];

describe('toJsonSchema', () => {
  it('writes the fixture catalog schema', async () => {
    await expect(stableStringify(toJsonSchema(fixtureCatalog))).toMatchFileSnapshot(
      './__golden__/schema/fixture.schema.json',
    );
  });

  // DESIGN.md §9: the validator and the schema accept and reject the same specs
  it.each(cases)('agrees with the validator on %s', (_case, spec, valid) => {
    expect(validate(spec, fixtureCatalog).length === 0).toBe(valid);
    expect(fits(spec)).toBe(valid);
  });

  it.each<[string, unknown]>([
    [
      'a component outside its allowed parents',
      main({ component: 'TableTr', props: { label: 'x' } }),
    ],
    ['a duplicate id', main({ id: 'n1', component: 'Button' })],
  ])('leaves %s to the validator, as JSON Schema cannot say it', (_case, spec) => {
    expect(validate(spec, fixtureCatalog)).not.toEqual([]);
    expect(fits(spec)).toBe(true);
  });

  it('accepts the saved screens with the Mantine catalog', () => {
    const fitsMantine = schemaCheck(mantineJson as unknown as Catalog);
    for (const spec of [loginJson, teamJson] as unknown as Spec[]) {
      expect(fitsMantine(spec)).toBe(true);
      expect(fitsMantine({ ...spec, layout: 'grid' })).toBe(false);
    }
  });
});
