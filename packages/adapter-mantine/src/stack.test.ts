import type { StackSettings } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { mantineStack } from './stack.ts';

const settings = (over: Partial<StackSettings>): StackSettings => ({
  direction: 'column',
  gap: 16,
  align: 'stretch',
  wrap: false,
  justify: 'start',
  grow: false,
  ...over,
});

describe('mantineStack', () => {
  it.each<[string, Partial<StackSettings>, string, string[]]>([
    ['a column', {}, 'Stack', ['gap={16}']],
    ['a column with no gap', { gap: 0 }, 'Stack', ['gap={0}']],
    [
      'a column aligned to the start',
      { align: 'start', gap: 8 },
      'Stack',
      ['gap={8}', 'align="flex-start"'],
    ],
    ['a column aligned to the end', { align: 'end' }, 'Stack', ['gap={16}', 'align="flex-end"']],
    ['a column ignores wrap', { wrap: true }, 'Stack', ['gap={16}']],
    [
      'a row, which Mantine centres and wraps unless told',
      { direction: 'row' },
      'Group',
      ['gap={16}', 'align="stretch"', 'wrap="nowrap"'],
    ],
    [
      'a wrapping centred row',
      { direction: 'row', gap: 24, align: 'center', wrap: true },
      'Group',
      ['gap={24}', 'align="center"', 'wrap="wrap"'],
    ],
    [
      'a column justified between',
      { justify: 'between' },
      'Stack',
      ['gap={16}', 'justify="space-between"'],
    ],
    [
      'a column justified to the end',
      { justify: 'end' },
      'Stack',
      ['gap={16}', 'justify="flex-end"'],
    ],
    [
      'a row justified to the centre',
      { direction: 'row', justify: 'center' },
      'Group',
      ['gap={16}', 'align="stretch"', 'justify="center"', 'wrap="nowrap"'],
    ],
    [
      'a growing row, which is Group grow',
      { direction: 'row', grow: true, justify: 'between' },
      'Group',
      ['gap={16}', 'align="stretch"', 'justify="space-between"', 'wrap="nowrap"', 'grow'],
    ],
  ])('writes %s', (_case, over, tag, attributes) => {
    const element = mantineStack(settings(over));
    expect(element.tag).toBe(tag);
    expect(element.attributes).toEqual(attributes);
    expect(element.imports).toEqual([{ from: '@mantine/core', name: tag }]);
    expect(element.childStyle).toBeUndefined();
  });

  it('has no grow on Stack, so a growing column wraps each child in a div that shares the height', () => {
    expect(mantineStack(settings({ grow: true }))).toEqual({
      tag: 'Stack',
      attributes: ['gap={16}'],
      imports: [{ from: '@mantine/core', name: 'Stack' }],
      childStyle:
        "flex: '1 1 0', minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)'",
    });
  });
});
