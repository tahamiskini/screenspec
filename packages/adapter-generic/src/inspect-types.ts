import type { ComponentDef, Literal } from '@screen-builder/catalog';

/** What kind of value a library exports, as far as the inspector can tell. */
export type ExportKind = 'component' | 'function' | 'value';

/** One value exported by a library: a component, or a hook, helper or constant. */
export interface InspectedExport {
  /** The export name. For a default export, the name the declaration has (or the file's name). */
  readonly name: string;
  /** The module specifier it is imported from: the package name, or `package/subpath`. */
  readonly module: string;
  /** `default` when it is the module's default export. */
  readonly kind: 'named' | 'default';
  readonly valueKind: ExportKind;
  /** Whether the props type could be read. Always false for something that isn't a component. */
  readonly propsRead: boolean;
  /** Why the props could not be read. */
  readonly propsReason?: string;
  /** Every prop of the component with nothing dropped. Present when `propsRead`. */
  readonly def?: ComponentDef;
  /** Static members that are components too (`Section` of `Card.Section`), for parts. */
  readonly statics: readonly string[];
  /** Story argument values per prop, from a Storybook, when one was given. */
  readonly storyArgs?: Readonly<Record<string, readonly Literal[]>>;
}

/** A guess at the export that sets up the theme. */
export interface ProviderCandidate {
  readonly name: string;
  /** `component` wraps children; `function` returns a theme object (`createXTheme`); `value` is one. */
  readonly kind: 'component' | 'function' | 'value';
  /** Lower is likelier. */
  readonly rank: number;
  /** Why it was suggested. */
  readonly reason: string;
}

/** The module an export comes from, kept next to a candidate so the wizard can write its import. */
export interface LocatedProviderCandidate extends ProviderCandidate {
  readonly module: string;
  readonly importKind: 'named' | 'default';
  /** Props the provider can't do without, `children` aside. Absent when there are none. */
  readonly needs?: readonly ProviderNeed[];
}

/** A required prop of a provider. */
export interface ProviderNeed {
  readonly name: string;
  /** Whether a plain value (text, number, on or off) will do. Otherwise it takes code, in a `frame.tsx`. */
  readonly plain: boolean;
}

/** What `inspectLibrary` found in a library folder. */
export interface LibraryInspection {
  readonly packageName: string;
  readonly version: string;
  /** The package's version with a hash of its type files, which the catalog is pinned to. */
  readonly catalogVersion: string;
  /** Every value export of every entry point, components first. */
  readonly exports: readonly InspectedExport[];
  readonly providers: readonly LocatedProviderCandidate[];
  /** Module specifiers of CSS files the package ships, e.g. `kite-ui/styles.css`. */
  readonly cssFiles: readonly string[];
  /** Entry points that could not be read (a wildcard export, a file that is missing), with why. */
  /** Things that make the inspection unreliable as a whole, e.g. React's types not found next to the library. */
  readonly problems: readonly string[];
  readonly skippedEntries: readonly { readonly entry: string; readonly reason: string }[];
}
