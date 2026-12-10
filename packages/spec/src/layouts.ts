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
}

export const LAYOUTS: Readonly<Record<string, Layout>> = {
  'single-column': {
    id: 'single-column',
    label: 'Single column',
    regions: ['header', 'main'],
    areas: '"header" "main"',
    columns: 'minmax(0, 1fr)',
  },
  sidebar: {
    id: 'sidebar',
    label: 'Sidebar',
    regions: ['header', 'sidebar', 'main'],
    areas: '"header header" "sidebar main"',
    columns: '240px minmax(0, 1fr)',
  },
  'two-column': {
    id: 'two-column',
    label: 'Two columns',
    regions: ['header', 'left', 'right'],
    areas: '"header header" "left right"',
    columns: 'minmax(0, 1fr) minmax(0, 1fr)',
  },
};
