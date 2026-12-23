import type { InlineRule } from '@screen-builder/catalog';

/** Components that keep their own width. The canvas and the catalog both read this. */
export const INLINE: Readonly<Record<string, InlineRule>> = {
  Button: { unless: 'fullWidth' },
  Badge: true,
};
