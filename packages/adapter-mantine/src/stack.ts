import {
  growChildStyle,
  type StackElement,
  type StackEmitter,
  type StackSettings,
} from '@screen-builder/catalog';

const ALIGN = {
  stretch: 'stretch',
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
} as const;

const JUSTIFY = { center: 'center', end: 'flex-end', between: 'space-between' } as const;

const core = (name: string) => ({ from: '@mantine/core', name });

/**
 * A stack as Mantine writes it: `Stack` for a column and `Group` for a row, with the gap as a number of
 * pixels, because Mantine's own `xs`–`xl` sizes are other sizes. A `Group` centres its items and wraps
 * by default, so both are written out. `Group` has `grow`; `Stack` doesn't, so a growing column wraps
 * each child in a `div` that takes an equal share of the height.
 */
export const mantineStack: StackEmitter = ({
  direction,
  gap,
  align,
  wrap,
  justify,
  grow,
}: StackSettings): StackElement => {
  const justified = justify === 'start' ? [] : [`justify="${JUSTIFY[justify]}"`];
  if (direction === 'column') {
    return {
      tag: 'Stack',
      attributes: [
        `gap={${gap}}`,
        ...(align === 'stretch' ? [] : [`align="${ALIGN[align]}"`]),
        ...justified,
      ],
      imports: [core('Stack')],
      ...(grow ? { childStyle: growChildStyle(direction) } : {}),
    };
  }
  return {
    tag: 'Group',
    attributes: [
      `gap={${gap}}`,
      `align="${ALIGN[align]}"`,
      ...justified,
      `wrap="${wrap ? 'wrap' : 'nowrap'}"`,
      ...(grow ? ['grow'] : []),
    ],
    imports: [core('Group')],
  };
};
