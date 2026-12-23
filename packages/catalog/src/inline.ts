import type { InlineRule } from './ir.ts';

/** `inline` of a component map entry: the catalog's rule, or a function for what data can't say. */
export type InlineSetting =
  | boolean
  | InlineRule
  | ((props: Readonly<Record<string, unknown>>) => boolean);

/**
 * Whether a node flows inline (a button) rather than taking the row, from its component's setting and its
 * props. The canvas and the TSX export share it, so a component keeps its own width in both.
 */
export function isInline(
  inline: InlineSetting | undefined,
  props: Readonly<Record<string, unknown>> = {},
): boolean {
  if (typeof inline === 'function') return inline(props);
  if (typeof inline === 'object') return props[inline.unless] !== true;
  return inline ?? false;
}
