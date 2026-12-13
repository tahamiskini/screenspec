import type { Catalog, ComponentMap, ComponentMapEntry } from '@screen-builder/catalog';
import { STACK, stackSettings, withBuiltins } from '@screen-builder/spec';
import type { ElementType, ReactNode } from 'react';

const JUSTIFY_CONTENT = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
} as const;

const ALIGN_ITEMS = {
  stretch: 'stretch',
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
} as const;

/**
 * The built-in `@stack` on the canvas and in the live view: a flex `div` with the pixel gap from the
 * spec's scale, the same in every design system. The stack settings are the node's props.
 */
export function StackBox({
  children,
  ...props
}: { children?: ReactNode } & Readonly<Record<string, unknown>>) {
  const { direction, gap, align, wrap, justify, grow } = stackSettings(
    props as Parameters<typeof stackSettings>[0],
  );
  return (
    <div
      className="stack"
      data-align={align}
      data-direction={direction}
      data-grow={grow || undefined}
      style={{
        display: 'flex',
        flexDirection: direction,
        gap,
        alignItems: ALIGN_ITEMS[align],
        justifyContent: JUSTIFY_CONTENT[justify],
        flexWrap: wrap && direction === 'row' ? 'wrap' : 'nowrap',
      }}
    >
      {children}
    </div>
  );
}

/** What a design system's component map says about `@stack`. The import is unused: the TSX export writes stacks itself. */
const stackEntry: ComponentMapEntry<ElementType> = {
  render: StackBox,
  import: { from: '@screen-builder/spec', name: STACK },
  preview: false,
  // Explicit, so the props panel shows the chips selected (an unset prop shows none)
  starter: {
    props: { direction: 'column', gap: 'md', align: 'stretch', justify: 'start' },
  },
};

/**
 * A design system as the builder uses it: its catalog and component map plus the built-in components
 * (`@stack`), so the component list, the canvas, the props panel and drag and drop treat them like any other.
 */
export function withBuiltinParts(design: {
  readonly catalog: Catalog;
  readonly componentMap: ComponentMap<ElementType>;
}): { catalog: Catalog; componentMap: ComponentMap<ElementType> } {
  return {
    catalog: withBuiltins(design.catalog),
    componentMap: {
      ...design.componentMap,
      components: { ...design.componentMap.components, [STACK]: stackEntry },
    },
  };
}
