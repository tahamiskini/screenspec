import type { Literal } from '@screen-builder/catalog';

/** Version of the screen spec format. */
export const SPEC_VERSION = 1;

/** A JSON value a prop can hold, e.g. `'filled'` or `{ from: 'blue', to: 'cyan' }`. */
export type PropValue = Literal | readonly PropValue[] | { readonly [key: string]: PropValue };

/** One screen: a layout whose regions hold text and component nodes. */
export interface Spec {
  readonly specVersion: typeof SPEC_VERSION;
  /** The catalog this spec was written against. */
  readonly designSystem: { readonly name: string; readonly version: string };
  readonly name: string;
  /** A layout id from `LAYOUTS`, e.g. "single-column". */
  readonly layout: string;
  readonly regions: Readonly<Record<string, readonly SlotItem[]>>;
}

/** One component placed on the screen. */
export interface SpecNode {
  /** Required in saved screens, optional in specs an agent sends for validation. */
  readonly id?: string;
  readonly component: string;
  readonly props?: Readonly<Record<string, PropValue>>;
  readonly slots?: Readonly<Record<string, readonly SlotItem[]>>;
}

/** Text, or a component node. */
export type SlotItem = string | SpecNode;

export function isNode(item: SlotItem): item is SpecNode {
  return typeof item !== 'string';
}
