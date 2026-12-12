import type { Literal } from './ir.ts';

/**
 * How to render and import each catalog component of one design system. `Render` is the UI library's
 * component type (React's `ElementType` for Mantine), so this package stays free of React.
 */
export interface ComponentMap<Render> {
  readonly designSystem: string;
  /**
   * Wraps the canvas and the live view. It is rendered with `children`, `frameDocument` (the document the
   * screen is shown in, which its root element and floating content such as dropdowns must use) and `env`
   * (`'test'` in jsdom tests, where floating content renders in place; otherwise `'default'`).
   */
  readonly provider?: Render;
  readonly components: Readonly<Record<string, ComponentMapEntry<Render>>>;
}

export interface ComponentMapEntry<Render> {
  /** Used by the canvas and the live view. */
  readonly render: Render;
  /** Used by the TSX export. */
  readonly import: ImportRef;
  /**
   * How the builder shows the component in its list: props and text for a small live sample. `false` for
   * parts that only render inside their parent, like a table row.
   */
  readonly preview?:
    | { readonly props?: Readonly<Record<string, unknown>>; readonly text?: string }
    | false;
  /**
   * Whether the component flows inline (like a button) rather than taking a full row. A function decides
   * from the node's props, e.g. a button that is `fullWidth` takes the row.
   */
  readonly inline?: boolean | ((props: Readonly<Record<string, unknown>>) => boolean);
  /**
   * The header counterpart of a body cell (`TableTh` for `TableTd`). Adding this component to a row that
   * then has more cells than the header row also adds a header cell, in the same undo step. Removing a
   * cell never removes a header cell.
   */
  readonly headerCell?: string;
  /** What a newly added node starts with, e.g. a table's head and body. The builder adds the ids. */
  readonly starter?: StarterContent;
  /**
   * Rendered without the builder's wrapper element, because its parent only allows certain elements
   * inside it (table rows and cells).
   */
  readonly bare?: boolean;
}

/** Props and slot content for a new node. */
export interface StarterContent {
  readonly props?: Readonly<Record<string, Literal>>;
  readonly slots?: Readonly<Record<string, readonly StarterItem[]>>;
}

/** Text, or a nested component with its own starting content. */
export type StarterItem = string | ({ readonly component: string } & StarterContent);

/** `{ from: '@mantine/core', name: 'Table', member: 'Thead' }` means `Table.Thead`. */
export interface ImportRef {
  readonly from: string;
  readonly name: string;
  readonly member?: string;
}
