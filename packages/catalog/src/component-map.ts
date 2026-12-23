import type { InlineSetting } from './inline.ts';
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
  /**
   * How the TSX export writes the built-in `@stack` in this design system's own idiom (Mantine's `Stack`
   * and `Group`, a Tailwind `div`). Without it the export writes a `div` with an inline style.
   */
  readonly stack?: StackEmitter;
}

/** A stack's settings with the gap resolved to pixels, as the TSX export hands them to a {@link StackEmitter}. */
export interface StackSettings {
  readonly direction: 'column' | 'row';
  /** In px: 0, 4, 8, 16, 24 or 32. */
  readonly gap: number;
  readonly align: 'stretch' | 'start' | 'center' | 'end';
  /** Only meaningful for rows. */
  readonly wrap: boolean;
  /** Where children sit along the main axis. */
  readonly justify: 'start' | 'center' | 'end' | 'between';
  /** Whether every child takes an equal share of the main axis. */
  readonly grow: boolean;
}

/** The JSX a stack is written as: a tag, its attributes and the imports it needs. */
export interface StackElement {
  /** `Stack`, `Group` or `div`. */
  readonly tag: string;
  /** Attributes in JSX syntax, e.g. `gap={16}` or `className="flex flex-col gap-4"`. */
  readonly attributes: readonly string[];
  /** What the tag needs imported, e.g. `Stack` from `@mantine/core`. Empty for a `div`. */
  readonly imports?: readonly ImportRef[];
  /**
   * When set, each child is wrapped in a `div` with this style, written as the body of a style object, e.g.
   * `flex: '1 1 0', minWidth: 0`. For a stack whose component can't make its children share the space.
   */
  readonly childStyle?: string;
}

/** Writes a stack as this design system would, at the exact pixel gap. */
export type StackEmitter = (settings: StackSettings) => StackElement;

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
   * Whether the component flows inline (like a button) rather than taking a full row: always, or unless a
   * boolean prop is on (a `fullWidth` button takes the row). A function can decide from all of the node's
   * props, but the catalog can't hold one, so the CLI and the MCP server don't see it.
   */
  readonly inline?: InlineSetting;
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
  /**
   * `'default'` for `import Avatar from 'kite-ui/avatar'`, where `name` is the local name. Absent means a
   * named import, `import { Avatar } from 'kite-ui'`.
   */
  readonly kind?: 'named' | 'default';
}
