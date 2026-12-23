import type { SpacingFile, StackSettings } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { stackEmitter } from './stack.ts';

const settings = (over: Partial<StackSettings> = {}): StackSettings => ({
  direction: 'column',
  gap: 16,
  align: 'stretch',
  wrap: false,
  justify: 'start',
  grow: false,
  ...over,
});

const stack: SpacingFile = {
  kind: 'component',
  import: { name: 'Stack' },
  gap: 'gap',
  direction: { prop: 'direction', row: 'horizontal', column: 'vertical' },
};

describe('stackEmitter', () => {
  it('is undefined for flex, so the export writes its default div', () => {
    expect(stackEmitter({ kind: 'flex' })).toBeUndefined();
  });

  it.each<[string, SpacingFile, Partial<StackSettings>, string, string[]]>([
    ['a column', stack, {}, 'Stack', ['gap={16}', 'direction="vertical"']],
    [
      'a row with no gap',
      stack,
      { direction: 'row', gap: 0 },
      'Stack',
      ['gap={0}', 'direction="horizontal"'],
    ],
    [
      'a centred column',
      stack,
      { align: 'center', gap: 8 },
      'Stack',
      ['gap={8}', 'direction="vertical"', "style={{ alignItems: 'center' }}"],
    ],
    [
      'a row spread between, aligned to the start',
      stack,
      { direction: 'row', align: 'start', justify: 'between' },
      'Stack',
      [
        'gap={16}',
        'direction="horizontal"',
        "style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}",
      ],
    ],
    [
      'a wrapping row',
      stack,
      { direction: 'row', wrap: true },
      'Stack',
      ['gap={16}', 'direction="horizontal"', "style={{ flexWrap: 'wrap' }}"],
    ],
    [
      'wrap on a column is ignored',
      stack,
      { wrap: true },
      'Stack',
      ['gap={16}', 'direction="vertical"'],
    ],
    [
      'a column justified to the end',
      stack,
      { justify: 'end' },
      'Stack',
      ['gap={16}', 'direction="vertical"', "style={{ justifyContent: 'flex-end' }}"],
    ],
    [
      'a component without a direction prop is a column, and a row says so in its style',
      { kind: 'component', import: { name: 'Stack' }, gap: 'space' },
      { direction: 'row', gap: 24 },
      'Stack',
      ['space={24}', "style={{ flexDirection: 'row' }}"],
    ],
    [
      'a member of an export',
      { kind: 'component', import: { name: 'Layout', member: 'Stack' }, gap: 'gap' },
      {},
      'Layout.Stack',
      ['gap={16}'],
    ],
    [
      'a gap in theme units (MUI counts spacing in 8px steps)',
      {
        ...stack,
        gap: 'spacing',
        gapUnit: 8,
        direction: { prop: 'direction', row: 'row', column: 'column' },
      },
      { direction: 'row', gap: 16 },
      'Stack',
      ['spacing={2}', 'direction="row"'],
    ],
    [
      'a gap smaller than a theme unit',
      { ...stack, gap: 'spacing', gapUnit: 8 },
      { gap: 4 },
      'Stack',
      ['spacing={0.5}', 'direction="vertical"'],
    ],
  ])('writes %s', (_label, spacing, over, tag, attributes) => {
    const element = stackEmitter(spacing, 'kite-ui')?.(settings(over));
    expect(element?.tag).toBe(tag);
    expect(element?.attributes).toEqual(attributes);
    expect(element?.childStyle).toBeUndefined();
  });

  it('imports the component from its module, or the package', () => {
    expect(stackEmitter(stack, 'kite-ui')?.(settings())?.imports).toEqual([
      { from: 'kite-ui', name: 'Stack' },
    ]);
    const own: SpacingFile = {
      kind: 'component',
      import: { from: 'kite-ui/stack', name: 'Stack', kind: 'default' },
      gap: 'gap',
    };
    expect(stackEmitter(own, 'kite-ui')?.(settings())?.imports).toEqual([
      { from: 'kite-ui/stack', name: 'Stack', kind: 'default' },
    ]);
  });

  it.each([
    [
      'a growing row',
      'row',
      "flex: '1 1 0', minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)'",
    ],
    [
      'a growing column',
      'column',
      "flex: '1 1 0', minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)'",
    ],
  ] as const)('wraps the children of %s', (_label, direction, childStyle) => {
    expect(stackEmitter(stack)?.(settings({ direction, grow: true }))?.childStyle).toBe(childStyle);
  });
});
