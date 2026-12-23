import type { StackElement, StackEmitter, StackSettings } from './component-map.ts';
import type { StackTemplate } from './ir.ts';

const ALIGN_ITEMS = {
  stretch: 'stretch',
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
} as const;

const JUSTIFY_CONTENT = { center: 'center', end: 'flex-end', between: 'space-between' } as const;

/**
 * Writes the built-in `@stack` as the spacing component a {@link StackTemplate} describes. The gap is in px
 * as the component's `gap` prop (divided by `gapUnit` when the library counts in theme units), and the
 * direction is a prop when the component has one. Alignment, justification and wrapping that differ from the
 * defaults go in a `style` attribute; a growing stack wraps each child in a `div` that takes an equal share.
 */
export function templateStack(template: StackTemplate): StackEmitter {
  const { import: ref, direction: directionProp } = template;
  return ({ direction, gap, align, wrap, justify, grow }: StackSettings): StackElement => {
    const style = [
      ...(!directionProp && direction === 'row' ? ["flexDirection: 'row'"] : []),
      ...(align === 'stretch' ? [] : [`alignItems: '${ALIGN_ITEMS[align]}'`]),
      ...(justify === 'start' ? [] : [`justifyContent: '${JUSTIFY_CONTENT[justify]}'`]),
      ...(wrap && direction === 'row' ? ["flexWrap: 'wrap'"] : []),
    ];
    return {
      tag: ref.member ? `${ref.name}.${ref.member}` : ref.name,
      attributes: [
        `${template.gap}={${template.gapUnit ? gap / template.gapUnit : gap}}`,
        ...(directionProp
          ? [
              `${directionProp.prop}="${direction === 'row' ? directionProp.row : directionProp.column}"`,
            ]
          : []),
        ...(style.length > 0 ? [`style={{ ${style.join(', ')} }}`] : []),
      ],
      imports: [ref],
      ...(grow
        ? { childStyle: `flex: '1 1 0', ${direction === 'row' ? 'minWidth' : 'minHeight'}: 0` }
        : {}),
    };
  };
}
