/** A predefined page shell with named regions, rendered with CSS grid. */
export interface Layout {
  readonly id: string;
  readonly label: string;
  /** Region names in reading order. */
  readonly regions: readonly string[];
  /** CSS `grid-template-areas`, using the region names. */
  readonly areas: string;
  /** CSS `grid-template-columns`. */
  readonly columns: string;
  /** Space between the items of a region, in px. The canvas, the live view and the TSX export all use it. */
  readonly gap: number;
  /** Padding inside each region, in px. */
  readonly padding: number;
}

export const LAYOUTS: Readonly<Record<string, Layout>> = {
  'single-column': {
    id: 'single-column',
    label: 'Single column',
    regions: ['header', 'main'],
    areas: '"header" "main"',
    columns: 'minmax(0, 1fr)',
    gap: 12,
    padding: 16,
  },
  sidebar: {
    id: 'sidebar',
    label: 'Sidebar',
    regions: ['header', 'sidebar', 'main'],
    areas: '"header header" "sidebar main"',
    columns: '240px minmax(0, 1fr)',
    gap: 12,
    padding: 16,
  },
  'two-column': {
    id: 'two-column',
    label: 'Two columns',
    regions: ['header', 'left', 'right'],
    areas: '"header header" "left right"',
    columns: 'minmax(0, 1fr) minmax(0, 1fr)',
    gap: 12,
    padding: 16,
  },
};

/** What a region uses when its layout is unknown (the validator rejects such a spec, but it still renders). */
const FALLBACK_SPACING = { gap: 12, padding: 16 } as const;

/** The gap between items and the padding of the regions of a layout, in px. */
export function regionSpacing(layoutId: string): Pick<Layout, 'gap' | 'padding'> {
  return LAYOUTS[layoutId] ?? FALLBACK_SPACING;
}
