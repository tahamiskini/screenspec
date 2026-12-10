import type { Containment, SlotDef } from './ir.ts';

/** Reviewed decisions about one design system, applied after extraction. */
export interface Curation {
  /** Components in the catalog, in display order. */
  readonly components: readonly string[];
  readonly props: PropRules;
  readonly overrides: Readonly<Record<string, ComponentOverride>>;
}

export interface PropRules {
  /** Inherited props declared in these types are dropped, e.g. "MantineStyleProps". */
  readonly dropInheritedFrom: readonly string[];
  /** Inherited props kept even when their declaring type is dropped, e.g. "variant". */
  readonly keepInherited: readonly string[];
  /** Props whose names match are dropped, e.g. /^data-/. */
  readonly dropMatching: readonly RegExp[];
}

export interface ComponentOverride {
  /** Open lists (`'a' | (string & {})`) that should only accept the listed values. */
  readonly closeEnums?: readonly string[];
  /** Props to drop from this component only. */
  readonly dropProps?: readonly string[];
  /** Changes to existing slots. */
  readonly slots?: Readonly<Record<string, Partial<SlotDef>>>;
  /** Slots the types don't declare, e.g. `children` on polymorphic components. */
  readonly addSlots?: Readonly<Record<string, SlotDef>>;
  readonly containment?: Containment;
  readonly description?: string;
}

/** Identity helper that gives curation files type checking and editor completion. */
export function defineCuration(curation: Curation): Curation {
  return curation;
}
