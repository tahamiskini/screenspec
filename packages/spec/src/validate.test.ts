import { describe, expect, it } from 'vitest';
import type { SpecIssue } from './issues.ts';
import { fixtureCatalog, loginSpec } from './testing/fixture-catalog.ts';
import type { SlotItem, Spec } from './types.ts';
import { validate } from './validate.ts';

function issuesFor(spec: unknown): Partial<SpecIssue>[] {
  return validate(spec, fixtureCatalog).map(({ path, code, suggestion }) => ({
    path,
    code,
    ...(suggestion ? { suggestion } : {}),
  }));
}

function withButton(props: Record<string, unknown>, slots?: Record<string, SlotItem[]>): Spec {
  return loginSpec([
    { id: 'b', component: 'Button', props, ...(slots ? { slots } : {}) } as SlotItem,
  ]);
}

describe('validate', () => {
  it('accepts a valid spec', () => {
    expect(validate(loginSpec(), fixtureCatalog)).toEqual([]);
  });

  it('accepts nodes without ids (agents may omit them)', () => {
    expect(validate(loginSpec([{ component: 'Button' }]), fixtureCatalog)).toEqual([]);
  });

  it.each<[string, unknown, Partial<SpecIssue>[]]>([
    ['a non-object', 'login', [{ path: '', code: 'invalid_shape' }]],
    [
      'a node without a component',
      loginSpec([{ props: {} } as unknown as SlotItem]),
      [{ path: 'regions.main[0].component', code: 'invalid_shape' }],
    ],
    [
      'a node with content at the top level',
      loginSpec([{ component: 'Button', children: ['Go'] } as unknown as SlotItem]),
      [{ path: 'regions.main[0].children', code: 'invalid_shape' }],
    ],
  ])('rejects the shape of %s', (_case, spec, expected) => {
    expect(issuesFor(spec)).toEqual(expected);
  });

  it.each<[string, Spec, Partial<SpecIssue>[]]>([
    [
      'another design system version',
      { ...loginSpec(), designSystem: { name: 'mantine', version: '8.0.0' } },
      [{ path: 'designSystem', code: 'catalog_mismatch' }],
    ],
    [
      'a misspelled layout',
      { ...loginSpec(), layout: 'single-colum' },
      [{ path: 'layout', code: 'unknown_layout', suggestion: 'did you mean "single-column"?' }],
    ],
    [
      'a region the layout lacks',
      { ...loginSpec(), regions: { ...loginSpec().regions, sidebar: [] } },
      [{ path: 'regions.sidebar', code: 'unknown_region' }],
    ],
    [
      'a duplicate id',
      loginSpec([{ id: 'n1', component: 'Button' }]),
      [{ path: 'regions.main[0].id', code: 'duplicate_id' }],
    ],
    [
      'a misspelled component',
      loginSpec([{ component: 'Buton' }]),
      [
        {
          path: 'regions.main[0].component',
          code: 'unknown_component',
          suggestion: 'did you mean "Button"?',
        },
      ],
    ],
    [
      'a misspelled prop',
      withButton({ varient: 'filled' }),
      [
        {
          path: 'regions.main[0].props.varient',
          code: 'unknown_prop',
          suggestion: 'did you mean "variant"?',
        },
      ],
    ],
    [
      'a value outside a closed list',
      withButton({ variant: 'filed' }),
      [
        {
          path: 'regions.main[0].props.variant',
          code: 'invalid_value',
          suggestion: 'did you mean "filled"?',
        },
      ],
    ],
    [
      'a value of the wrong type',
      withButton({ fullWidth: 'yes' }),
      [{ path: 'regions.main[0].props.fullWidth', code: 'invalid_value' }],
    ],
    [
      'an object with a missing field',
      withButton({ gradient: { from: 'blue' } }),
      [{ path: 'regions.main[0].props.gradient', code: 'invalid_value' }],
    ],
    [
      'a callback set in a spec',
      withButton({ onClick: 'submit()' }),
      [{ path: 'regions.main[0].props.onClick', code: 'opaque_prop' }],
    ],
    [
      'content passed as a prop',
      withButton({ leftSection: 'icon' }),
      [{ path: 'regions.main[0].props.leftSection', code: 'unknown_prop' }],
    ],
    [
      'a setting passed as a slot',
      withButton({}, { variant: ['filled'] }),
      [{ path: 'regions.main[0].slots.variant', code: 'unknown_slot' }],
    ],
    [
      'two items in a single-item slot',
      withButton({}, { leftSection: ['a', 'b'] }),
      [{ path: 'regions.main[0].slots.leftSection', code: 'slot_not_multiple' }],
    ],
    [
      'a component in a text-only slot',
      withButton({}, { children: [{ component: 'Button' }] }),
      [{ path: 'regions.main[0].slots.children[0]', code: 'invalid_child' }],
    ],
    [
      'a component a slot does not accept',
      loginSpec([{ component: 'Table', slots: { children: [{ component: 'Button' }] } }]),
      [{ path: 'regions.main[0].slots.children[0]', code: 'invalid_child' }],
    ],
    [
      'text in a components-only slot',
      loginSpec([{ component: 'Table', slots: { children: ['hello'] } }]),
      [{ path: 'regions.main[0].slots.children[0]', code: 'text_not_allowed' }],
    ],
    [
      'a missing required slot',
      loginSpec([{ component: 'Table' }]),
      [{ path: 'regions.main[0].slots.children', code: 'missing_required_slot' }],
    ],
    [
      'a part outside its parent, without its required prop',
      loginSpec([{ component: 'TableTr' }]),
      [
        { path: 'regions.main[0]', code: 'invalid_parent' },
        { path: 'regions.main[0].props.label', code: 'missing_required_prop' },
      ],
    ],
  ])('reports %s', (_case, spec, expected) => {
    expect(issuesFor(spec)).toEqual(expected);
  });

  it('accepts any string for an open list', () => {
    expect(validate(withButton({ color: '#ff00aa' }), fixtureCatalog)).toEqual([]);
  });

  it('returns every problem at once, with node ids, allowed values and the value it got', () => {
    const issues = validate(
      loginSpec([{ id: 'x', component: 'Button', props: { variant: 'neon', size: 'lg' } }]),
      fixtureCatalog,
    );
    expect(issues).toHaveLength(2);
    expect(issues[0]).toEqual({
      path: 'regions.main[0].props.variant',
      nodeId: 'x',
      code: 'invalid_value',
      message: 'Button.variant must be one of: "filled", "light", "outline".',
      got: 'neon',
      allowed: ['filled', 'light', 'outline'],
    });
  });
});
