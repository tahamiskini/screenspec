import type { PropValue } from '@screen-builder/spec';
import { STACK_GAPS } from '@screen-builder/spec';

/** A setting the parser could not turn into one of the stack's values. */
export const UNKNOWN = Symbol('unknown');

type Maybe<T> = T | typeof UNKNOWN;

/** A stack as the code writes it, with CSS values already turned into the stack's words. */
export interface RawStack {
  readonly direction: Maybe<'column' | 'row'>;
  /** In px. */
  readonly gap: Maybe<number>;
  readonly align: Maybe<'stretch' | 'start' | 'center' | 'end'>;
  readonly justify: Maybe<'start' | 'center' | 'end' | 'between'>;
  readonly wrap: Maybe<boolean>;
  readonly grow: boolean;
}

/** What an attribute or style entry holds: a literal, or code the parser can't read. */
export type Reading =
  | { readonly known: true; readonly value: PropValue }
  | { readonly known: false };

/** Attributes by name. A name that isn't there is absent, not unknown. */
export type Readings = ReadonlyMap<string, Reading>;

/**
 * How one design system writes a stack as a component of its own. Mantine has `Stack` and `Group`; a design
 * system without entries here writes stacks as flex `div`s, which every design system understands.
 */
export interface StackComponents {
  readonly module: string;
  /** The component name and the direction it stands for (the direction it has when `directionProp` is not written). */
  readonly tags: Readonly<Record<string, 'column' | 'row'>>;
  /** For a component that takes its direction as a prop (MUI's `Stack direction="row"`): the prop name. */
  readonly directionProp?: string;
  /** The prop that takes the gap. Default `gap`. */
  readonly gapProp?: string;
  /** What the gap is when it is not written, in px. Default 16 (Mantine's `md`). */
  readonly defaultGap?: number;
  /** Pixels in one unit of a numeric gap (MUI's spacing counts theme units of 8px). Default 1. */
  readonly gapUnit?: number;
  /** What the component does when a setting is not written. */
  readonly defaults: Readonly<
    Record<'column' | 'row', { align: RawStack['align']; wrap: boolean }>
  >;
  /** Mantine's size names in px. */
  readonly sizes: Readonly<Record<string, number>>;
}

/** The design systems whose stacks are components, by the component map's `designSystem`. */
export const STACK_COMPONENTS: Readonly<Record<string, StackComponents>> = {
  mantine: {
    module: '@mantine/core',
    tags: { Stack: 'column', Group: 'row' },
    defaults: {
      column: { align: 'stretch', wrap: false },
      row: { align: 'center', wrap: true },
    },
    sizes: { xs: 10, sm: 12, md: 16, lg: 20, xl: 32 },
  },
  // MUI's Stack: a column unless `direction="row"`, no gap unless `spacing`, which counts 8px theme units
  mui: {
    module: '@mui/material',
    tags: { Stack: 'column' },
    directionProp: 'direction',
    gapProp: 'spacing',
    defaultGap: 0,
    gapUnit: 8,
    defaults: {
      column: { align: 'stretch', wrap: false },
      row: { align: 'stretch', wrap: false },
    },
    sizes: {},
  },
};

const ALIGN: Readonly<Record<string, NonNullable<Extract<RawStack['align'], string>>>> = {
  stretch: 'stretch',
  normal: 'stretch',
  start: 'start',
  'flex-start': 'start',
  center: 'center',
  end: 'end',
  'flex-end': 'end',
};

const JUSTIFY: Readonly<Record<string, NonNullable<Extract<RawStack['justify'], string>>>> = {
  normal: 'start',
  start: 'start',
  'flex-start': 'start',
  center: 'center',
  end: 'end',
  'flex-end': 'end',
  'space-between': 'between',
};

/** A flex or grid wrapper that gives each child an equal share: `flex: '1 1 0'`. */
export function isGrowStyle(style: Readings): boolean {
  const flex = style.get('flex');
  if (!flex?.known) return false;
  return (
    flex.value === 1 || (typeof flex.value === 'string' && /^1(?: 1 0(?:%|px)?)?$/.test(flex.value))
  );
}

function mapped<T>(
  reading: Reading | undefined,
  table: Readonly<Record<string, T>>,
  fallback: T,
): Maybe<T> {
  if (!reading) return fallback;
  if (reading.known && typeof reading.value === 'string') return table[reading.value] ?? UNKNOWN;
  return UNKNOWN;
}

function pixels(
  reading: Reading | undefined,
  fallback: number,
  sizes: Readonly<Record<string, number>> = {},
  unit = 1,
): Maybe<number> {
  if (!reading) return fallback;
  if (!reading.known) return UNKNOWN;
  const { value } = reading;
  if (typeof value === 'number') return value * unit;
  if (typeof value !== 'string') return UNKNOWN;
  const size = sizes[value];
  if (size !== undefined) return size;
  const match = /^(\d+(?:\.\d+)?)px$/.exec(value);
  return match ? Number(match[1]) : UNKNOWN;
}

/**
 * A `Stack` or `Group`-like component, from its attributes. A component that takes its direction as a prop
 * (MUI's `Stack`) is a flex box whose alignment, justification and wrapping are CSS, written as props
 * (`alignItems="center"`) or in `style`, which is where the design system's stack emitter puts them.
 */
export function readStackComponent(
  components: StackComponents,
  tag: string,
  attributes: Readings,
  style?: Readings,
): RawStack | undefined {
  const tagDirection = components.tags[tag];
  if (!tagDirection) return undefined;
  const gap = pixels(
    attributes.get(components.gapProp ?? 'gap'),
    components.defaultGap ?? 16,
    components.sizes,
    components.gapUnit,
  );
  if (components.directionProp) {
    const css = (name: string) => attributes.get(name) ?? style?.get(name);
    const direction = mapped<'column' | 'row'>(
      attributes.get(components.directionProp),
      { row: 'row', column: 'column' },
      tagDirection,
    );
    return {
      direction,
      gap,
      align: mapped(css('alignItems'), ALIGN, 'stretch'),
      justify: mapped(css('justifyContent'), JUSTIFY, 'start'),
      wrap:
        direction === 'row' ? mapped(css('flexWrap'), { wrap: true, nowrap: false }, false) : false,
      grow: false,
    };
  }
  const defaults = components.defaults[tagDirection];
  const wrap = attributes.get('wrap');
  const grow = attributes.get('grow');
  return {
    direction: tagDirection,
    gap,
    align: mapped(attributes.get('align'), ALIGN, defaults.align),
    justify: mapped(attributes.get('justify'), JUSTIFY, 'start'),
    wrap:
      tagDirection === 'column'
        ? false
        : mapped(wrap, { wrap: true, nowrap: false }, defaults.wrap),
    grow: grow?.known === true && grow.value !== false,
  };
}

const TAILWIND_ALIGN: Readonly<Record<string, NonNullable<Extract<RawStack['align'], string>>>> = {
  'items-start': 'start',
  'items-center': 'center',
  'items-end': 'end',
  'items-stretch': 'stretch',
};

const TAILWIND_JUSTIFY: Readonly<
  Record<string, NonNullable<Extract<RawStack['justify'], string>>>
> = {
  'justify-start': 'start',
  'justify-center': 'center',
  'justify-end': 'end',
  'justify-between': 'between',
};

/**
 * A `div` that is a flex box, from its inline style or its Tailwind classes, or undefined when it isn't one.
 * The style wins when it has `display: flex`.
 */
export function readFlexBox(
  style: Readings | undefined,
  className: string | undefined,
): RawStack | undefined {
  const display = style?.get('display');
  if (
    style &&
    display?.known &&
    typeof display.value === 'string' &&
    display.value.endsWith('flex')
  ) {
    return readFlexStyle(style);
  }
  return className === undefined ? undefined : readFlexClasses(className);
}

function readFlexStyle(style: Readings): RawStack {
  const direction = style.get('flexDirection');
  return {
    direction: mapped(direction, { row: 'row', column: 'column' }, 'row'),
    gap: pixels(style.get('gap'), 0),
    align: mapped(style.get('alignItems'), ALIGN, 'stretch'),
    justify: mapped(style.get('justifyContent'), JUSTIFY, 'start'),
    wrap: mapped(style.get('flexWrap'), { wrap: true, nowrap: false }, false),
    grow: false,
  };
}

function readFlexClasses(className: string): RawStack | undefined {
  const names = className.split(/\s+/).filter(Boolean);
  const has = (name: string) => names.includes(name);
  const spaced = names.find((name) => /^space-[xy]-/.test(name));
  if (!has('flex') && !has('inline-flex') && !spaced) return undefined;

  const reversed = has('flex-col-reverse') || has('flex-row-reverse');
  const direction: RawStack['direction'] = reversed
    ? UNKNOWN
    : has('flex-col') || spaced?.startsWith('space-y') === true
      ? 'column'
      : 'row';
  const gapName = names.find((name) => /^(?:gap|space-[xy])-/.test(name));
  const align = names.find((name) => name.startsWith('items-'));
  const justify = names.find((name) => name.startsWith('justify-'));
  return {
    direction,
    gap: gapName ? tailwindGap(gapName) : 0,
    align: align ? (TAILWIND_ALIGN[align] ?? UNKNOWN) : 'stretch',
    justify: justify ? (TAILWIND_JUSTIFY[justify] ?? UNKNOWN) : 'start',
    wrap: has('flex-wrap'),
    grow: has('*:flex-1') || has('*:grow'),
  };
}

function tailwindGap(name: string): Maybe<number> {
  const scale = /^(?:gap|space-[xy])-(\d+(?:\.\d+)?)$/.exec(name);
  if (scale) return Number(scale[1]) * 4;
  const arbitrary = /^(?:gap|space-[xy])-\[(\d+)px\]$/.exec(name);
  return arbitrary ? Number(arbitrary[1]) : UNKNOWN;
}

/** The `@stack` props and unknown names for a stack: only values that differ from the stack's defaults. */
export function stackProps(raw: RawStack): {
  props: Record<string, PropValue>;
  unknownProps: string[];
  gapPx?: number;
} {
  const props: Record<string, PropValue> = {};
  const unknownProps: string[] = [];
  const set = (name: string, value: Maybe<PropValue>, fallback: PropValue) => {
    if (value === UNKNOWN) unknownProps.push(name);
    else if (value !== fallback) props[name] = value;
  };
  set('direction', raw.direction, 'column');
  const named = raw.gap === UNKNOWN ? UNKNOWN : gapName(raw.gap);
  // A gap in px that has no name (`gap="sm"` in Mantine is 12) is kept as a number, not as an unknown.
  const gapPx = raw.gap !== UNKNOWN && named === UNKNOWN ? raw.gap : undefined;
  set('gap', gapPx === undefined ? named : 'md', 'md');
  set('align', raw.align, 'stretch');
  set('justify', raw.justify, 'start');
  set('wrap', raw.direction === 'row' ? raw.wrap : false, false);
  set('grow', raw.grow, false);
  return { props, unknownProps, ...(gapPx === undefined ? {} : { gapPx }) };
}

function gapName(px: number): string | typeof UNKNOWN {
  return Object.entries(STACK_GAPS).find(([, value]) => value === px)?.[0] ?? UNKNOWN;
}
