/**
 * How to render and import each catalog component of one design system. `Render` is the UI library's
 * component type (React's `ElementType` for Mantine), so this package stays free of React.
 */
export interface ComponentMap<Render> {
  readonly designSystem: string;
  /** Wraps the canvas and the live view, e.g. `MantineProvider`. */
  readonly provider?: Render;
  readonly components: Readonly<Record<string, ComponentMapEntry<Render>>>;
}

export interface ComponentMapEntry<Render> {
  /** Used by the canvas and the live view. */
  readonly render: Render;
  /** Used by the TSX export. */
  readonly import: ImportRef;
  /** How the builder shows the component in its list: props and text for a small live sample. */
  readonly preview?: { readonly props?: Readonly<Record<string, unknown>>; readonly text?: string };
  /** Whether the component flows inline (like a button) rather than taking a full row. */
  readonly inline?: boolean;
}

/** `{ from: '@mantine/core', name: 'Table', member: 'Thead' }` means `Table.Thead`. */
export interface ImportRef {
  readonly from: string;
  readonly name: string;
  readonly member?: string;
}
