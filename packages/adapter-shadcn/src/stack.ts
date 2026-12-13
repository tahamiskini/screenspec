import type { StackElement, StackEmitter, StackSettings } from '@screen-builder/catalog';

/** Tailwind's gap utilities for 0, 4, 8, 16, 24 and 32px. */
const GAP: Readonly<Record<number, string>> = {
  0: 'gap-0',
  4: 'gap-1',
  8: 'gap-2',
  16: 'gap-4',
  24: 'gap-6',
  32: 'gap-8',
};

const ALIGN = {
  stretch: undefined,
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
} as const;

const JUSTIFY = {
  start: undefined,
  center: 'justify-center',
  end: 'justify-end',
  between: 'justify-between',
} as const;

/** A stack as shadcn/ui writes layout: a `div` with Tailwind flex utilities, at the exact pixel gap. */
export const shadcnStack: StackEmitter = ({
  direction,
  gap,
  align,
  wrap,
  justify,
  grow,
}: StackSettings): StackElement => {
  const classes = [
    'flex',
    direction === 'column' ? 'flex-col' : 'flex-row',
    GAP[gap],
    ALIGN[align],
    JUSTIFY[justify],
    direction === 'row' && wrap ? 'flex-wrap' : undefined,
    grow ? (direction === 'row' ? '*:flex-1 *:min-w-0' : '*:flex-1 *:min-h-0') : undefined,
  ].filter((name) => name !== undefined);
  return { tag: 'div', attributes: [`className="${classes.join(' ')}"`] };
};
