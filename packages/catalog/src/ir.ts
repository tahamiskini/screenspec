import type { ImportRef } from './component-map.ts';

/**
 * Version of the catalog IR format. Bumped on any change to these types that readers must know about.
 * 2: `ComponentDef.module`, an optional per-component import module.
 * 3: `ComponentDef.importKind`, so a component can be a default import.
 * `Catalog.stack` and `ComponentDef.inline` came without a bump: a reader without them still writes valid code.
 */
export const IR_VERSION = 3;

/** A plain JSON value that a prop can hold as a default or an example. */
export type Literal = string | number | boolean | null;

/** Identifies one version of one design system. */
export interface DesignSystemId {
  /** Short name, e.g. "mantine". */
  readonly name: string;
  /** Package version, or a style name plus content hash when there is no semver. */
  readonly version: string;
  /** Where it was read from, e.g. "npm:@mantine/core". */
  readonly source: string;
}

/** Everything known about one design system: its components and shared types. */
export interface Catalog {
  readonly irVersion: typeof IR_VERSION;
  readonly designSystem: DesignSystemId;
  readonly components: Readonly<Record<string, ComponentDef>>;
  /**
   * How the TSX export writes the built-in `@stack` as this design system's own component. Absent means as a
   * `div` with an inline style, or in a way only the design system's adapter knows.
   */
  readonly stack?: StackTemplate;
  /** Named types used by several props (e.g. a size scale), referenced with `{ kind: 'ref' }`. */
  readonly types: Readonly<Record<string, TypeNode>>;
}

/**
 * When a component keeps its own width, like a button: always, or unless the named boolean prop is on
 * (`fullWidth`).
 */
export type InlineRule = true | { readonly unless: string };

/** A spacing component as data: its import, its gap prop and, when it has one, its direction prop. */
export interface StackTemplate {
  readonly import: ImportRef;
  readonly gap: string;
  /** Pixels in one unit of the gap prop. Absent means the prop takes pixels. */
  readonly gapUnit?: number;
  readonly direction?: { readonly prop: string; readonly row: string; readonly column: string };
}

/** One component, or one part of a compound component (e.g. "TableThead"). */
export interface ComponentDef {
  readonly name: string;
  /** Group shown in the builder, e.g. "Inputs" from the Storybook title "Inputs/Button". */
  readonly category?: string;
  readonly description?: string;
  /**
   * The module this component is imported from, when that isn't the design system's `source`, e.g.
   * `@/components/ui/button` for a design system with one module per component. Absent means `source`.
   */
  readonly module?: string;
  /** `'default'` when the component is the module's default export. Absent means a named import. */
  readonly importKind?: 'default';
  /** When it keeps its own width rather than taking the row. Absent means it takes the row. */
  readonly inline?: InlineRule;
  /** Plain data settings. Anything renderable is a slot instead. */
  readonly props: Readonly<Record<string, PropDef>>;
  /** Places that hold text or other components, e.g. "children", "leftSection". */
  readonly slots: Readonly<Record<string, SlotDef>>;
  /** Where this component may appear, and what may appear inside it. */
  readonly containment?: Containment;
  /** Realistic settings, usually from Storybook stories. */
  readonly examples: readonly Example[];
  readonly origin: ComponentOrigin;
}

export interface Containment {
  /** Components this one may be placed directly inside. Absent means anywhere. */
  readonly parents?: readonly string[];
  /** Components that may be placed directly inside this one. Absent means any. */
  readonly children?: readonly string[];
}

export interface ComponentOrigin {
  /** Source file the props were read from, relative to the package root. */
  readonly file: string;
  /** Exported symbol, e.g. "Button" or "Table.Thead". */
  readonly symbol: string;
  /** Storybook story id the component was discovered from. */
  readonly story?: string;
}

export interface PropDef {
  readonly type: TypeNode;
  readonly required: boolean;
  readonly description?: string;
  readonly default?: PropDefault;
  readonly origin: PropOrigin;
}

/** A default that is a plain value (`'sm'`), or one computed at runtime (`theme.primaryColor`). */
export type PropDefault = { readonly value: Literal } | { readonly expression: string };

export interface PropOrigin {
  /** Interface or type the prop was declared in, e.g. "ButtonProps". */
  readonly declaredIn: string;
  /** True when declared in a base type rather than the component's own props type. */
  readonly inherited: boolean;
}

export interface SlotDef {
  readonly description?: string;
  readonly required: boolean;
  /** Whether the slot holds a list of items or a single one. */
  readonly multiple: boolean;
  /** What the slot accepts: anything, text only, or specific components. */
  readonly accepts: SlotAccepts;
}

export type SlotAccepts = 'any' | 'text' | { readonly components: readonly string[] };

/** A named set of example settings for a component. */
export interface Example {
  readonly name: string;
  readonly props: Readonly<Record<string, Literal>>;
  /** Text content per slot. Nested components are not supported in examples yet. */
  readonly slots?: Readonly<Record<string, readonly string[]>>;
}

/** Why a type could not be described and was kept as `opaque`. */
export type OpaqueReason = 'callback' | 'too-large' | 'generic' | 'template-literal' | 'unknown';

/** The type of a prop, independent of TypeScript and of any design system. */
export type TypeNode =
  | { readonly kind: 'string' }
  | { readonly kind: 'number' }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'null' }
  | { readonly kind: 'literal'; readonly value: string | number | boolean }
  /** A list of allowed values. `open` means other values are accepted too (`'sm' | (string & {})`). */
  | { readonly kind: 'enum'; readonly values: readonly (string | number)[]; readonly open: boolean }
  | { readonly kind: 'array'; readonly items: TypeNode }
  | {
      readonly kind: 'object';
      readonly props: Readonly<Record<string, ObjectField>>;
      /** Whether keys other than `props` are rejected. */
      readonly closed: boolean;
    }
  | { readonly kind: 'record'; readonly values: TypeNode }
  | { readonly kind: 'union'; readonly members: readonly TypeNode[] }
  /** Renderable content. Normalization turns `node` props into slots. */
  | { readonly kind: 'node' }
  /** A reference to `Catalog.types[name]`. */
  | { readonly kind: 'ref'; readonly name: string }
  /** A type that can't be described as data, kept with its TypeScript text. */
  | { readonly kind: 'opaque'; readonly reason: OpaqueReason; readonly tsType: string };

export interface ObjectField {
  readonly type: TypeNode;
  readonly required: boolean;
}

export type TypeKind = TypeNode['kind'];

/** The `TypeNode` variant with the given kind. */
export type TypeNodeOf<K extends TypeKind> = Extract<TypeNode, { kind: K }>;
