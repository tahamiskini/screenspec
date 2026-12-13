import type { StackSettings } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { shadcnStack } from './stack.ts';

const settings = (over: Partial<StackSettings>): StackSettings => ({
  direction: 'column',
  gap: 16,
  align: 'stretch',
  wrap: false,
  justify: 'start',
  grow: false,
  ...over,
});

describe('shadcnStack', () => {
  it.each<[Partial<StackSettings>, string]>([
    [{}, 'flex flex-col gap-4'],
    [{ gap: 0 }, 'flex flex-col gap-0'],
    [{ gap: 4 }, 'flex flex-col gap-1'],
    [{ gap: 8 }, 'flex flex-col gap-2'],
    [{ gap: 24 }, 'flex flex-col gap-6'],
    [{ gap: 32 }, 'flex flex-col gap-8'],
    [{ direction: 'row' }, 'flex flex-row gap-4'],
    [
      { direction: 'row', align: 'center', wrap: true },
      'flex flex-row gap-4 items-center flex-wrap',
    ],
    [{ align: 'start' }, 'flex flex-col gap-4 items-start'],
    [{ align: 'end' }, 'flex flex-col gap-4 items-end'],
    [{ wrap: true }, 'flex flex-col gap-4'],
    [{ justify: 'center' }, 'flex flex-col gap-4 justify-center'],
    [{ justify: 'end' }, 'flex flex-col gap-4 justify-end'],
    [
      { direction: 'row', justify: 'between', grow: true },
      'flex flex-row gap-4 justify-between *:flex-1 *:min-w-0',
    ],
    [{ grow: true }, 'flex flex-col gap-4 *:flex-1 *:min-h-0'],
  ])('writes %j', (over, classes) => {
    expect(shadcnStack(settings(over))).toEqual({
      tag: 'div',
      attributes: [`className="${classes}"`],
    });
  });
});
