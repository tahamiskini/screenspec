import { describe, expect, it } from 'vitest';
import { curate } from './curate.ts';
import type { Curation, ResolvedCuration } from './curation.ts';
import type { ComponentDef, PropDef, TypeNode } from './ir.ts';
import { normalize } from './normalize.ts';

function prop(type: TypeNode, declaredIn = 'ButtonProps', inherited = false): PropDef {
  return { type, required: false, origin: { declaredIn, inherited } };
}

const openVariant: TypeNode = { kind: 'enum', values: ['filled', 'light'], open: true };

const button: ComponentDef = {
  name: 'Button',
  props: {
    children: prop({ kind: 'node' }),
    leftSection: prop({ kind: 'union', members: [{ kind: 'node' }, { kind: 'string' }] }),
    variant: prop(openVariant, 'StylesApiProps', true),
    radius: prop({
      kind: 'union',
      members: [{ kind: 'enum', values: ['sm', 'md'], open: true }, { kind: 'number' }],
    }),
    loading: prop({ kind: 'boolean' }),
    m: prop({ kind: 'string' }, 'MantineStyleProps', true),
    'data-disabled': prop({ kind: 'boolean' }),
  },
  slots: {},
  examples: [],
  origin: { file: 'Button.d.ts', symbol: 'Button' },
};

const base = {
  components: ['Button'],
  props: {
    dropInheritedFrom: ['MantineStyleProps'],
    keepInherited: ['variant'],
    dropMatching: [/^data-/],
  },
  overrides: {},
} satisfies Curation;

describe('normalize', () => {
  it('moves renderable props into slots and keeps the rest as props', () => {
    const result = normalize(button);
    expect(Object.keys(result.slots)).toEqual(['children', 'leftSection']);
    expect(result.slots.children).toEqual({ required: false, multiple: true, accepts: 'any' });
    expect(result.slots.leftSection?.multiple).toBe(false);
    expect(result.props).not.toHaveProperty('children');
  });
});

describe('curate', () => {
  it('drops inherited and matching props, keeps allowed inherited ones, and counts drops', () => {
    const { components, report } = curate([normalize(button)], base);
    expect(Object.keys(components[0]?.props ?? {}).sort()).toEqual([
      'loading',
      'radius',
      'variant',
    ]);
    expect(report.unused).toEqual([]);
    expect(report.dropped).toEqual({
      'inherited from MantineStyleProps': 1,
      'matching /^data-/': 1,
    });
  });

  it('drops slots whose names match a dropMatching pattern', () => {
    const withInternal: ComponentDef = {
      ...button,
      props: { ...button.props, __inner: prop({ kind: 'node' }) },
    };
    const curation: ResolvedCuration = {
      ...base,
      props: { ...base.props, dropMatching: [/^data-/, /^__/] },
    };
    const [result] = curate([normalize(withInternal)], curation).components;
    expect(Object.keys(result?.slots ?? {})).toEqual(['children', 'leftSection']);
  });

  it('closes open enums, also inside unions', () => {
    const curation: ResolvedCuration = {
      ...base,
      overrides: { Button: { closeEnums: ['variant', 'radius'] } },
    };
    const [result] = curate([normalize(button)], curation).components;
    expect(result?.props.variant?.type).toEqual({ ...openVariant, open: false });
    expect(result?.props.radius?.type).toEqual({
      kind: 'union',
      members: [{ kind: 'enum', values: ['sm', 'md'], open: false }, { kind: 'number' }],
    });
  });

  it('changes, adds and drops slots, and sets containment', () => {
    const curation: ResolvedCuration = {
      ...base,
      overrides: {
        Button: {
          slots: { children: { accepts: 'text' } },
          addSlots: { rightSection: { required: false, multiple: false, accepts: 'any' } },
          dropProps: ['leftSection'],
          containment: { parents: ['Card'] },
        },
      },
    };
    const [result] = curate([normalize(button)], curation).components;
    expect(result?.slots).toEqual({
      children: { required: false, multiple: true, accepts: 'text' },
      rightSection: { required: false, multiple: false, accepts: 'any' },
    });
    expect(result?.containment).toEqual({ parents: ['Card'] });
  });

  it.each<[string, Partial<ResolvedCuration>, string]>([
    ['a missing component', { components: ['Button', 'Badge'] }, 'components.Badge'],
    [
      'an override for a component not in the list',
      { overrides: { Badge: {} } },
      'overrides.Badge',
    ],
    [
      'a closeEnums entry on a prop that is not an open list',
      { overrides: { Button: { closeEnums: ['loading'] } } },
      'overrides.Button.closeEnums.loading',
    ],
    [
      'a renamed prop in closeEnums',
      { overrides: { Button: { closeEnums: ['appearance'] } } },
      'overrides.Button.closeEnums.appearance',
    ],
    [
      'a slot change for a slot that does not exist',
      { overrides: { Button: { slots: { icon: { required: true } } } } },
      'overrides.Button.slots.icon',
    ],
    [
      'an inherited source that declares nothing',
      { props: { ...base.props, dropInheritedFrom: ['MantineStyleProps', 'BoxProps'] } },
      'props.dropInheritedFrom.BoxProps',
    ],
    [
      'a keepInherited name that is never inherited',
      { props: { ...base.props, keepInherited: ['variant', 'size'] } },
      'props.keepInherited.size',
    ],
    [
      'a pattern that matches nothing',
      { props: { ...base.props, dropMatching: [/^data-/, /^__/] } },
      'props.dropMatching./^__/',
    ],
  ])('reports %s as unused', (_case, change, path) => {
    const { report } = curate([normalize(button)], { ...base, ...change });
    expect(report.unused.map((rule) => rule.path)).toEqual([path]);
  });
});
