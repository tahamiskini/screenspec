import type { Catalog, PropDef, TypeNode } from '@screen-builder/catalog';
import type { SlotItem, Spec } from '../types.ts';

function prop(type: TypeNode, required = false): PropDef {
  return { type, required, origin: { declaredIn: 'Props', inherited: false } };
}

const origin = (symbol: string) => ({ file: 'fixture.d.ts', symbol });

/** A small catalog shaped like Mantine's, for tests. */
export const fixtureCatalog: Catalog = {
  irVersion: 1,
  designSystem: { name: 'mantine', version: '9.9.0', source: 'test' },
  types: {},
  components: {
    Card: {
      name: 'Card',
      props: { padding: prop({ kind: 'enum', values: ['sm', 'md', 'lg'], open: false }) },
      slots: { children: { required: false, multiple: true, accepts: 'any' } },
      examples: [],
      origin: origin('Card'),
    },
    Title: {
      name: 'Title',
      props: { order: prop({ kind: 'enum', values: [1, 2, 3], open: false }) },
      slots: { children: { required: false, multiple: true, accepts: 'text' } },
      examples: [],
      origin: origin('Title'),
    },
    Button: {
      name: 'Button',
      props: {
        variant: prop({ kind: 'enum', values: ['filled', 'light', 'outline'], open: false }),
        color: prop({ kind: 'enum', values: ['blue', 'red'], open: true }),
        fullWidth: prop({ kind: 'boolean' }),
        gradient: prop({
          kind: 'object',
          props: {
            from: { type: { kind: 'string' }, required: true },
            to: { type: { kind: 'string' }, required: true },
          },
          closed: true,
        }),
        onClick: prop({ kind: 'opaque', reason: 'callback', tsType: '() => void' }),
      },
      slots: {
        children: { required: false, multiple: true, accepts: 'text' },
        leftSection: { required: false, multiple: false, accepts: 'any' },
      },
      examples: [],
      origin: origin('Button'),
    },
    Table: {
      name: 'Table',
      props: {},
      slots: { children: { required: true, multiple: true, accepts: { components: ['TableTr'] } } },
      examples: [],
      origin: origin('Table'),
    },
    TableTr: {
      name: 'TableTr',
      props: { label: prop({ kind: 'string' }, true) },
      slots: {},
      containment: { parents: ['Table'] },
      examples: [],
      origin: origin('Table.Tr'),
    },
  },
};

/** A valid login spec against `fixtureCatalog`. */
export function loginSpec(main: readonly SlotItem[] = defaultMain): Spec {
  return {
    specVersion: 1,
    designSystem: { name: 'mantine', version: '9.9.0' },
    name: 'Login',
    layout: 'single-column',
    regions: {
      header: [
        { id: 'n1', component: 'Title', props: { order: 2 }, slots: { children: ['Welcome'] } },
      ],
      main,
    },
  };
}

const defaultMain: readonly SlotItem[] = [
  {
    id: 'n2',
    component: 'Card',
    props: { padding: 'lg' },
    slots: {
      children: [
        {
          id: 'n3',
          component: 'Button',
          props: { variant: 'filled' },
          slots: { children: ['Continue'] },
        },
        {
          id: 'n4',
          component: 'Button',
          props: { variant: 'light' },
          slots: { children: ['Cancel'] },
        },
      ],
    },
  },
];

/** Every shape the exports handle: props of each kind, named slots, nested nodes, an empty region. */
export const mixedSpec: Spec = {
  ...loginSpec(),
  name: 'Mixed',
  layout: 'sidebar',
  regions: {
    main: [
      {
        id: 'n1',
        component: 'Card',
        slots: {
          children: [
            'Intro text',
            {
              id: 'n2',
              component: 'Button',
              props: {
                fullWidth: true,
                color: 'red',
                gradient: { from: 'blue', to: 'cyan' },
              },
              slots: {
                leftSection: [{ id: 'n3', component: 'Title', slots: { children: ['Icon'] } }],
                children: ['Save', 'now'],
              },
            },
            {
              id: 'n4',
              component: 'Table',
              slots: {
                children: [{ id: 'n5', component: 'TableTr', props: { label: 'Row "1"' } }],
              },
            },
          ],
        },
      },
    ],
    header: [{ id: 'n6', component: 'Title', props: { order: 1 }, slots: { children: ['Mixed'] } }],
  },
};

/** Imports for `fixtureCatalog`, shaped like a component map: "Table.Tr" is `Table` with member `Tr`. */
export const fixtureImports = Object.fromEntries(
  Object.values(fixtureCatalog.components).map((component) => {
    const [name = component.name, member] = component.origin.symbol.split('.');
    return [
      component.name,
      { import: { from: '@mantine/core', name, ...(member ? { member } : {}) } },
    ];
  }),
);
