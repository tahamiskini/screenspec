import { describe, expect, it } from 'vitest';
import { diffCatalogs, formatCatalogDiff, isEmptyDiff } from './diff.ts';
import type { Catalog, ComponentDef, PropDef, SlotDef, TypeNode } from './ir.ts';

const prop = (type: TypeNode, required = false): PropDef => ({
  type,
  required,
  origin: { declaredIn: 'Props', inherited: false },
});
const list = (...values: (string | number)[]): TypeNode => ({ kind: 'enum', values, open: false });
const slot = (overrides: Partial<SlotDef> = {}): SlotDef => ({
  required: false,
  multiple: true,
  accepts: 'any',
  ...overrides,
});
const component = (name: string, overrides: Partial<ComponentDef> = {}): ComponentDef => ({
  name,
  props: {},
  slots: {},
  examples: [],
  origin: { file: 'x.d.ts', symbol: name },
  ...overrides,
});

const base: Catalog = {
  irVersion: 1,
  designSystem: { name: 'acme', version: '1.0.0', source: 'test' },
  types: { Size: list('sm', 'md') },
  components: {
    Button: component('Button', {
      props: {
        variant: prop(list('filled', 'light', 'outline')),
        size: prop({ kind: 'ref', name: 'Size' }),
        compact: prop({ kind: 'boolean' }),
      },
      slots: { children: slot({ accepts: 'text' }) },
    }),
    Table: component('Table', { slots: { children: slot() } }),
    TableTr: component('TableTr', { containment: { parents: ['Table'] } }),
    Badge: component('Badge'),
  },
};

/** A copy of `base` with its components replaced by the result of `edit`. */
function changed(edit: (components: Record<string, ComponentDef>) => void): Catalog {
  const components = { ...base.components };
  edit(components);
  return { ...base, designSystem: { ...base.designSystem, version: '2.0.0' }, components };
}

/** The base Button with some parts replaced. */
const button = (overrides: Partial<ComponentDef>) => ({
  ...(base.components.Button as ComponentDef),
  ...overrides,
});

describe('diffCatalogs', () => {
  it('finds nothing in a catalog compared with itself', () => {
    const diff = diffCatalogs(base, base);
    expect(isEmptyDiff(diff)).toBe(true);
    expect(formatCatalogDiff(diff)).toEqual([
      'Catalog changes: acme@1.0.0 → acme@1.0.0',
      '  no changes',
    ]);
  });

  it.each([
    [
      'a component added',
      changed((c) => {
        c.Avatar = component('Avatar');
      }),
      { added: ['Avatar'], removed: [], changed: [] },
    ],
    [
      'components removed',
      changed((c) => {
        delete c.Badge;
        delete c.TableTr;
      }),
      { added: [], removed: ['Badge', 'TableTr'], changed: [] },
    ],
  ])('reports %s', (_label, next, expected) => {
    const diff = diffCatalogs(base, next);
    expect({ added: diff.added, removed: diff.removed, changed: diff.changed }).toEqual(expected);
  });

  it.each([
    [
      'an enum value removed and one added',
      button({
        props: {
          ...base.components.Button?.props,
          variant: prop(list('filled', 'light', 'subtle')),
        },
      }),
      [
        {
          kind: 'prop-type-changed',
          prop: 'variant',
          from: 'enum(filled|light|outline)',
          to: 'enum(filled|light|subtle)',
          valuesAdded: ['subtle'],
          valuesRemoved: ['outline'],
        },
      ],
    ],
    [
      'a kind change',
      button({
        props: { ...base.components.Button?.props, compact: prop({ kind: 'string' }) },
      }),
      [
        {
          kind: 'prop-type-changed',
          prop: 'compact',
          from: 'boolean',
          to: 'string',
          valuesAdded: [],
          valuesRemoved: [],
        },
      ],
    ],
    [
      'a ref resolved to a different list',
      button({
        props: { ...base.components.Button?.props, size: prop(list('sm', 'md', 'lg')) },
      }),
      [
        {
          kind: 'prop-type-changed',
          prop: 'size',
          from: 'enum(sm|md)',
          to: 'enum(sm|md|lg)',
          valuesAdded: ['lg'],
          valuesRemoved: [],
        },
      ],
    ],
    [
      'a prop added, one removed, one made required',
      button({
        props: {
          variant: prop(list('filled', 'light', 'outline'), true),
          size: prop({ kind: 'ref', name: 'Size' }),
          radius: prop({ kind: 'string' }, true),
        },
        slots: base.components.Button?.slots ?? {},
      }),
      [
        { kind: 'prop-added', prop: 'radius', type: 'string', required: true },
        { kind: 'prop-required-changed', prop: 'variant', required: true },
        { kind: 'prop-removed', prop: 'compact' },
      ],
    ],
    [
      'slots added, removed and changed',
      button({
        props: base.components.Button?.props ?? {},
        slots: {
          children: slot({ accepts: { components: ['Icon'] }, required: true }),
          icon: slot(),
        },
      }),
      [
        {
          kind: 'slot-changed',
          slot: 'children',
          detail: 'required: false → true; accepts: text → components [Icon]',
        },
        { kind: 'slot-added', slot: 'icon' },
      ],
    ],
  ])('reports %s', (_label, next, expected) => {
    const diff = diffCatalogs(
      base,
      changed((c) => {
        c.Button = next;
      }),
    );
    expect(diff.changed).toEqual([{ name: 'Button', changes: expected }]);
  });

  it('reports containment changes', () => {
    const diff = diffCatalogs(
      base,
      changed((c) => {
        c.TableTr = component('TableTr', { containment: { parents: ['Table', 'Tbody'] } });
        c.Table = component('Table', {
          slots: base.components.Table?.slots ?? {},
          containment: { children: ['TableTr'] },
        });
      }),
    );
    expect(diff.changed).toEqual([
      {
        name: 'Table',
        changes: [{ kind: 'containment-changed', field: 'children', from: 'any', to: '[TableTr]' }],
      },
      {
        name: 'TableTr',
        changes: [
          { kind: 'containment-changed', field: 'parents', from: '[Table]', to: '[Table, Tbody]' },
        ],
      },
    ]);
  });

  it('ignores descriptions and examples', () => {
    const next = changed((c) => {
      c.Badge = component('Badge', {
        description: 'new words',
        examples: [{ name: 'Default', props: {} }],
      });
    });
    expect(isEmptyDiff(diffCatalogs(base, next))).toBe(true);
  });
});

describe('formatCatalogDiff', () => {
  it('prints one line per change under the component', () => {
    const next = changed((c) => {
      delete c.Badge;
      c.Avatar = component('Avatar');
      c.Button = button({
        props: {
          variant: prop(list('filled', 'light', 'subtle')),
          size: prop({ kind: 'ref', name: 'Size' }),
        },
        slots: base.components.Button?.slots ?? {},
      });
    });
    expect(formatCatalogDiff(diffCatalogs(base, next))).toEqual([
      'Catalog changes: acme@1.0.0 → acme@2.0.0',
      '  + component Avatar',
      '  - component Badge',
      '  Button',
      '    ~ prop variant: values added subtle; removed outline',
      '    - prop compact',
    ]);
  });
});
