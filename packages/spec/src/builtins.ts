import type { Catalog, ComponentDef, PropDef, StackSettings } from '@screen-builder/catalog';
import type { PropValue } from './types.ts';

/** The name of the built-in stack. Names starting with `@` are reserved for built-ins, so they can't clash with a design system's own. */
export const STACK = '@stack';

/** The gap sizes a stack can have, in px. The same in every design system. */
export const STACK_GAPS = { none: 0, xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

/** A name from {@link STACK_GAPS}. */
export type StackGap = keyof typeof STACK_GAPS;

const enumProp = (values: readonly string[], fallback: string, description: string): PropDef => ({
  type: { kind: 'enum', values, open: false },
  required: false,
  description,
  default: { value: fallback },
  origin: { declaredIn: 'StackProps', inherited: false },
});

/**
 * The built-in stack, as data the validator, the builder, the exports and the MCP server all read. It
 * belongs to no design system and holds anything the component around it accepts.
 */
export const STACK_DEF: ComponentDef = {
  name: STACK,
  category: 'Layout',
  description:
    'Spaces its children evenly in a column or a row, in every design system. Use it to put room between components, e.g. a Label above an Input.',
  props: {
    direction: enumProp(
      ['column', 'row'],
      'column',
      'Column stacks top to bottom, row side by side.',
    ),
    gap: enumProp(
      Object.keys(STACK_GAPS),
      'md',
      `Space between children: ${Object.entries(STACK_GAPS)
        .map(([name, px]) => `${name} ${px}px`)
        .join(', ')}.`,
    ),
    align: enumProp(
      ['stretch', 'start', 'center', 'end'],
      'stretch',
      'How children line up across the stack: full width (or height) or at the start, centre or end.',
    ),
    wrap: {
      type: { kind: 'boolean' },
      required: false,
      description: 'Whether children wrap onto a new line when they run out of room. Rows only.',
      default: { value: false },
      origin: { declaredIn: 'StackProps', inherited: false },
    },
    justify: enumProp(
      ['start', 'center', 'end', 'between'],
      'start',
      'Where children sit along the stack: packed at the start, centre or end, or spread to the edges with the space between them.',
    ),
    grow: {
      type: { kind: 'boolean' },
      required: false,
      description:
        'Whether every child takes an equal share of the stack (its width in a row, its height in a column).',
      default: { value: false },
      origin: { declaredIn: 'StackProps', inherited: false },
    },
  },
  slots: {
    children: {
      required: false,
      multiple: true,
      accepts: 'any',
      description: 'Anything the component around the stack accepts.',
    },
  },
  examples: [],
  origin: { file: '@screen-builder/spec', symbol: STACK },
};

/** Every built-in component by name. */
export const BUILTIN_COMPONENTS: Readonly<Record<string, ComponentDef>> = { [STACK]: STACK_DEF };

/** Whether a component name is in the namespace reserved for built-ins (known or not). */
export function isBuiltinName(name: string): boolean {
  return name.startsWith('@');
}

/** The definition of a component: a built-in, or else the catalog's. */
export function componentDef(catalog: Catalog, name: string): ComponentDef | undefined {
  return BUILTIN_COMPONENTS[name] ?? catalog.components[name];
}

/** The catalog with the built-in components added, for readers (the builder, the MCP server) that list components. */
export function withBuiltins(catalog: Catalog): Catalog {
  return { ...catalog, components: { ...catalog.components, ...BUILTIN_COMPONENTS } };
}

/** A stack's settings with defaults filled in and the gap in px. Values that aren't valid fall back to the default. */
export function stackSettings(props: Readonly<Record<string, PropValue>> = {}): StackSettings {
  const pick = <T extends string>(
    value: PropValue | undefined,
    allowed: readonly T[],
    fallback: T,
  ) => allowed.find((candidate) => candidate === value) ?? fallback;
  const gap = pick(props.gap, Object.keys(STACK_GAPS) as StackGap[], 'md');
  return {
    direction: pick(props.direction, ['column', 'row'], 'column'),
    gap: STACK_GAPS[gap],
    align: pick(props.align, ['stretch', 'start', 'center', 'end'], 'stretch'),
    wrap: props.wrap === true,
    justify: pick(props.justify, ['start', 'center', 'end', 'between'], 'start'),
    grow: props.grow === true,
  };
}

const JUSTIFY_WORDS = {
  center: 'packed at the center',
  end: 'packed at the end',
  between: 'spread to the edges',
} as const;

/** A stack in words, e.g. "a vertical stack, 16px gap" or "a horizontal stack, 8px gap, items at the center, children share the space, spread to the edges". */
export function describeStack(props: Readonly<Record<string, PropValue>> = {}): string {
  const { direction, gap, align, wrap, justify, grow } = stackSettings(props);
  return [
    `a ${direction === 'column' ? 'vertical' : 'horizontal'} stack`,
    `${gap}px gap`,
    ...(align === 'stretch' ? [] : [`items at the ${align}`]),
    ...(grow ? ['children share the space'] : []),
    ...(justify === 'start' ? [] : [JUSTIFY_WORDS[justify]]),
    ...(wrap && direction === 'row' ? ['wraps'] : []),
  ].join(', ');
}

/** What to call a component in the builder: `@stack` is "Stack", every other name is as it is. */
export function componentLabel(name: string): string {
  return name.startsWith('@') ? `${name.charAt(1).toUpperCase()}${name.slice(2)}` : name;
}
