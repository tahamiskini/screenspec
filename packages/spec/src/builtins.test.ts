import { describe, expect, it } from 'vitest';
import { describeStack, stackSettings, withBuiltins } from './builtins.ts';
import type { SpecIssue } from './issues.ts';
import { placementAt } from './placement.ts';
import { fixtureCatalog, loginSpec } from './testing/fixture-catalog.ts';
import type { SlotItem, Spec } from './types.ts';
import { validate } from './validate.ts';

const stack = (
  children: SlotItem[],
  props?: Record<string, string | boolean>,
  id = 's',
): SlotItem => ({
  id,
  component: '@stack',
  ...(props ? { props } : {}),
  slots: { children },
});

function issuesFor(spec: Spec): Partial<SpecIssue>[] {
  return validate(spec, fixtureCatalog).map(({ path, code }) => ({ path, code }));
}

describe('@stack in validate', () => {
  it('is known without a catalog entry, with or without props', () => {
    expect(validate(loginSpec([stack(['Hi'])]), fixtureCatalog)).toEqual([]);
    expect(
      validate(
        loginSpec([stack([{ component: 'Button' }], { direction: 'row', gap: 'sm', wrap: true })]),
        fixtureCatalog,
      ),
    ).toEqual([]);
  });

  it.each<[string, Record<string, string | boolean>, string]>([
    ['a gap outside the scale', { gap: 'huge' }, 'gap'],
    ['a direction that is not column or row', { direction: 'diagonal' }, 'direction'],
    ['a wrap that is not a boolean', { wrap: 'yes' }, 'wrap'],
    ['a justify outside the list', { justify: 'around' }, 'justify'],
    ['a grow that is not a boolean', { grow: 'yes' }, 'grow'],
    ['an unknown prop', { padding: 'sm' }, 'padding'],
  ])('rejects %s', (_case, props, name) => {
    expect(issuesFor(loginSpec([stack([], props)]))).toEqual([
      {
        path: `regions.main[0].props.${name}`,
        code: name === 'padding' ? 'unknown_prop' : 'invalid_value',
      },
    ]);
  });

  it('rejects an unknown @ name and lists the built-ins', () => {
    const [issue] = validate(loginSpec([{ id: 'x', component: '@grid' }]), fixtureCatalog);
    expect(issue).toMatchObject({ code: 'unknown_component', allowed: ['@stack'] });
    expect(issue?.message).toContain('@stack');
  });

  it('rejects a catalog-style name that is unknown, naming the design system', () => {
    const [issue] = validate(loginSpec([{ id: 'x', component: 'Stack' }]), fixtureCatalog);
    expect(issue?.message).toContain('mantine');
  });

  it('does not let a stack into a slot that lists the components it accepts', () => {
    const table: SlotItem = {
      component: 'Table',
      slots: { children: [stack([{ component: 'TableTr', props: { label: 'a' } }])] },
    };
    expect(issuesFor(loginSpec([table]))).toEqual([
      { path: 'regions.main[0].slots.children[0]', code: 'invalid_child' },
    ]);
  });

  it('applies the parent slot rules to what is inside nested stacks', () => {
    // Button is fine in a card, in a stack in a card, and in a stack in a stack in a card
    const card = (children: SlotItem[]): SlotItem => ({ component: 'Card', slots: { children } });
    expect(
      validate(
        loginSpec([card([stack([stack([{ component: 'Button' }], undefined, 's2')])])]),
        fixtureCatalog,
      ),
    ).toEqual([]);
    // TableTr must be directly in a Table: not in a card, even through a stack
    expect(
      issuesFor(loginSpec([card([stack([{ component: 'TableTr', props: { label: 'a' } }])])])).map(
        (issue) => issue.code,
      ),
    ).toEqual(['invalid_parent']);
  });

  it('judges text in a stack by the slot the stack sits in', () => {
    const inTitle: Spec = loginSpec([
      { component: 'Title', slots: { children: [stack(['text'])] } },
    ]);
    // Title only holds text, so the stack itself can't go there
    expect(issuesFor(inTitle).map((issue) => issue.code)).toEqual(['invalid_child']);
  });

  it('also accepts a stack in a region with text in it', () => {
    expect(validate(loginSpec([stack(['plain text'])]), fixtureCatalog)).toEqual([]);
  });

  it('checks ids are unique across stacks too', () => {
    expect(issuesFor(loginSpec([stack([], undefined, 'a'), stack([], undefined, 'a')]))).toEqual([
      { path: 'regions.main[1].id', code: 'duplicate_id' },
    ]);
  });
});

describe('stackSettings and describeStack', () => {
  it('fills defaults and resolves the gap to px', () => {
    expect(stackSettings()).toEqual({
      direction: 'column',
      gap: 16,
      align: 'stretch',
      wrap: false,
      justify: 'start',
      grow: false,
    });
    expect(
      stackSettings({
        direction: 'row',
        gap: 'xl',
        align: 'end',
        wrap: true,
        justify: 'between',
        grow: true,
      }),
    ).toEqual({
      direction: 'row',
      gap: 32,
      align: 'end',
      wrap: true,
      justify: 'between',
      grow: true,
    });
    expect(stackSettings({ justify: 'around' }).justify).toBe('start');
  });

  it.each<[Record<string, string | boolean>, string]>([
    [{}, 'a vertical stack, 16px gap'],
    [{ gap: 'none' }, 'a vertical stack, 0px gap'],
    [
      { direction: 'row', gap: 'sm', align: 'center' },
      'a horizontal stack, 8px gap, items at the center',
    ],
    [{ direction: 'row', wrap: true }, 'a horizontal stack, 16px gap, wraps'],
    [{ direction: 'column', wrap: true }, 'a vertical stack, 16px gap'],
    [
      { direction: 'row', grow: true, justify: 'between' },
      'a horizontal stack, 16px gap, children share the space, spread to the edges',
    ],
    [{ justify: 'center' }, 'a vertical stack, 16px gap, packed at the center'],
    [{ justify: 'end', grow: false }, 'a vertical stack, 16px gap, packed at the end'],
  ])('describes %j', (props, text) => {
    expect(describeStack(props)).toBe(text);
  });
});

describe('placementAt', () => {
  it('goes through stacks to the real parent or region', () => {
    const spec = loginSpec([
      {
        id: 'c',
        component: 'Card',
        slots: { children: [stack([stack([], undefined, 't')], undefined, 's')] },
      },
      stack([], undefined, 'r'),
    ]);
    expect(placementAt(spec, { nodeId: 't', slot: 'children' })).toEqual({
      parent: 'Card',
      slot: 'children',
    });
    expect(placementAt(spec, { nodeId: 'r', slot: 'children' })).toEqual({ region: 'main' });
    expect(placementAt(spec, { nodeId: 'missing', slot: 'children' })).toBeUndefined();
  });
});

describe('withBuiltins', () => {
  it('adds @stack in the Layout category and keeps the catalog components', () => {
    const catalog = withBuiltins(fixtureCatalog);
    expect(catalog.components['@stack']?.category).toBe('Layout');
    expect(catalog.components.Button).toBe(fixtureCatalog.components.Button);
  });
});
