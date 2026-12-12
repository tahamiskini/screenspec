import type { Catalog, PropDef, TypeNode } from '@screen-builder/catalog';
import type { Spec } from '../types.ts';

function prop(type: TypeNode, required = false): PropDef {
  return { type, required, origin: { declaredIn: 'Props', inherited: false } };
}

const origin = (symbol: string) => ({ file: 'acme.d.ts', symbol });

/**
 * A tiny second design system for tests, with a different component set from `fixtureCatalog`. `Chip` has
 * its own import module (`@acme/ui/chip`); the others come from the catalog's source, `@acme/ui`.
 */
export const acmeCatalog: Catalog = {
  irVersion: 2,
  designSystem: { name: 'acme', version: '1.0.0', source: 'npm:@acme/ui' },
  types: {},
  components: {
    Panel: {
      name: 'Panel',
      category: 'Layout',
      description: 'A framed box.',
      props: { tone: prop({ kind: 'enum', values: ['plain', 'accent'], open: false }) },
      slots: { children: { required: false, multiple: true, accepts: 'any' } },
      examples: [],
      origin: origin('Panel'),
    },
    Heading: {
      name: 'Heading',
      category: 'Text',
      props: { level: prop({ kind: 'enum', values: [1, 2, 3], open: false }) },
      slots: { children: { required: true, multiple: true, accepts: 'text' } },
      examples: [],
      origin: origin('Heading'),
    },
    Chip: {
      name: 'Chip',
      category: 'Text',
      module: '@acme/ui/chip',
      props: {
        kind: prop({ kind: 'enum', values: ['info', 'warning'], open: false }),
        label: prop({ kind: 'string' }, true),
      },
      slots: {},
      examples: [],
      origin: origin('Chip'),
    },
  },
};

/** A valid spec against `acmeCatalog`. */
export const acmeSpec: Spec = {
  specVersion: 1,
  designSystem: { name: 'acme', version: '1.0.0' },
  name: 'Acme home',
  layout: 'single-column',
  regions: {
    header: [
      { id: 'n1', component: 'Heading', props: { level: 1 }, slots: { children: ['Acme'] } },
    ],
    main: [
      {
        id: 'n2',
        component: 'Panel',
        props: { tone: 'accent' },
        slots: {
          children: [{ id: 'n3', component: 'Chip', props: { label: 'New', kind: 'info' } }],
        },
      },
    ],
  },
};
