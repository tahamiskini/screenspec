import type { PropValue, SpecIssue } from '@screen-builder/spec';

/** A piece of code the parser could not read as data, e.g. `{rows.map(...)}` as a child. */
export interface UnknownItem {
  /** The source text, for the report. */
  readonly unknown: string;
}

/** What a node's slot holds: text, a component, or something the parser could not read. */
export type ParsedItem = string | ParsedNode | UnknownItem;

/** A component found in the agent's code, shaped like a `SpecNode` plus what could not be read. */
export interface ParsedNode {
  /** The catalog name, `@stack`, or the tag as written for a design-system import the catalog lacks. */
  readonly component: string;
  /** Props with a literal value. For `@stack`, only the values that differ from the stack defaults. */
  readonly props: Readonly<Record<string, PropValue>>;
  readonly slots: Readonly<Record<string, readonly ParsedItem[]>>;
  /** Names of props whose value is not a literal (a variable, a call): they can't be compared. */
  readonly unknownProps: readonly string[];
  /**
   * For `@stack` only: the gap in px when it is a number the stack's gap sizes don't have (Mantine's
   * `gap="sm"` is 12px, a stack's `sm` is 8px). The spec can't hold it, so only the scorer reads it.
   */
  readonly gapPx?: number;
}

/** The screen component's JSX read back into regions of items, like a spec's `regions`. */
export interface ParsedScreen {
  /**
   * Items by region name, from elements with `gridArea` or a `header`, `main`, `aside` or `footer` tag.
   * The key `''` holds items outside any region element.
   */
  readonly regions: Readonly<Record<string, readonly ParsedItem[]>>;
}

/** A problem that stops the parser from reading the file at all. */
export interface ParseIssue {
  readonly code: 'no_screen_component';
  readonly message: string;
}

/** What {@link parseScreenTsx} returns: the tree, and problems as values. */
export interface ParseResult {
  readonly screen: ParsedScreen;
  readonly issues: readonly ParseIssue[];
}

/** Whether `typecheck` and `build` passed for a run. The gate itself is applied by the runner. */
export interface BuildOutcome {
  readonly typecheck: boolean;
  readonly build: boolean;
}

/**
 * What a design system has beyond the curated catalog, so the scorer can tell a valid use of it from a
 * mistake. Built from `raw.json` (every prop of each curated component, style props included) plus the
 * names the design system's package exports.
 */
export interface DesignSystemNames {
  /** Every component the design system has, in the catalog or not. */
  readonly components: ReadonlySet<string>;
  /** The names of all props of a component, by component. Only components with a `raw.json` entry. */
  readonly props: Readonly<Record<string, ReadonlySet<string>>>;
}

/** The four scores of one run, each 0 to 100, with the differences behind them. */
export interface RunScore {
  /** `'not-run'` until the runner supplies the outcome of the build. */
  readonly builds: BuildOutcome | 'not-run';
  readonly components: number;
  readonly props: number;
  readonly invalidProps: number;
  readonly spacing: number;
  /**
   * How many components and props the code used that exist in the design system but not in the curated
   * catalog (`Paper`, `mb`). Informational: they are not mistakes, so they cost nothing in `invalidProps`.
   */
  readonly offCatalog: number;
  /** One line per difference, in screen order, for the report. */
  readonly differences: readonly string[];
  /** What the validator said about the extracted spec, without the off-catalog uses. */
  readonly issues: readonly SpecIssue[];
}

/** True for an item the parser could not read. */
export function isUnknownItem(item: ParsedItem): item is UnknownItem {
  return typeof item === 'object' && 'unknown' in item;
}

/** True for a component node. */
export function isParsedNode(item: ParsedItem): item is ParsedNode {
  return typeof item === 'object' && 'component' in item;
}
