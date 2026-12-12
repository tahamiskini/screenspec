import type { StackElement, StackEmitter, StackSettings } from '@screen-builder/catalog';

const ALIGN = {
  stretch: 'stretch',
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
} as const;

const core = (name: string) => ({ from: '@mantine/core', name });

/**
 * A stack as Mantine writes it: `Stack` for a column and `Group` for a row, with the gap as a number of
 * pixels, because Mantine's own `xs`–`xl` sizes are other sizes. A `Group` centres its items and wraps
 * by default, so both are written out.
 */
export const mantineStack: StackEmitter = ({
  direction,
  gap,
  align,
  wrap,
}: StackSettings): StackElement => {
  if (direction === 'column') {
    return {
      tag: 'Stack',
      attributes: [`gap={${gap}}`, ...(align === 'stretch' ? [] : [`align="${ALIGN[align]}"`])],
      imports: [core('Stack')],
    };
  }
  return {
    tag: 'Group',
    attributes: [`gap={${gap}}`, `align="${ALIGN[align]}"`, `wrap="${wrap ? 'wrap' : 'nowrap'}"`],
    imports: [core('Group')],
  };
};
