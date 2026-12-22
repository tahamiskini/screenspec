import type {
  ImportSpec,
  SpacingFile,
  StackElement,
  StackEmitter,
  StackSettings,
} from '@screen-builder/catalog';
import { refText, toImportRef } from './import-ref.ts';

const ALIGN_ITEMS = {
  stretch: 'stretch',
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
} as const;

const JUSTIFY_CONTENT = { center: 'center', end: 'flex-end', between: 'space-between' } as const;

/**
 * Writes the built-in `@stack` as the design system's own spacing component, or returns undefined for
 * `flex`, so the TSX export writes its default `div` with an inline style. The gap is in px as the
 * component's `gap` prop (divided by `gapUnit` when the library counts in theme units), and the direction is a prop when the component has one. Alignment, justification
 * and wrapping that differ from the defaults go in a `style` attribute; a growing stack wraps each child in
 * a `div` that takes an equal share.
 */
export function stackEmitter(spacing: SpacingFile, packageName = ''): StackEmitter | undefined {
  if (spacing.kind === 'flex') return undefined;
  const ref = toImportRef(spacing.import as ImportSpec, packageName);
  const { direction: directionProp } = spacing;
  return ({ direction, gap, align, wrap, justify, grow }: StackSettings): StackElement => {
    const style = [
      ...(!directionProp && direction === 'row' ? ["flexDirection: 'row'"] : []),
      ...(align === 'stretch' ? [] : [`alignItems: '${ALIGN_ITEMS[align]}'`]),
      ...(justify === 'start' ? [] : [`justifyContent: '${JUSTIFY_CONTENT[justify]}'`]),
      ...(wrap && direction === 'row' ? ["flexWrap: 'wrap'"] : []),
    ];
    return {
      tag: refText(ref),
      attributes: [
        `${spacing.gap}={${spacing.gapUnit ? gap / spacing.gapUnit : gap}}`,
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
