import { STACK } from './builtins.ts';
import type { Placement } from './placement.ts';
import { isNode, type SlotItem, type Spec, type SpecNode } from './types.ts';

/** Where an item sits in the tree. */
export interface WalkContext {
  /** Path from the spec root, e.g. "regions.main[0].slots.children[1]". */
  readonly path: string;
  /** The node that holds this item, or null for an item directly in a region. */
  readonly parent: SpecNode | null;
  /** Region name for items in a region, slot name for items in a node. */
  readonly container: string;
  readonly index: number;
  /**
   * Where the item goes as far as containment is concerned: the region, or the nearest parent that isn't a
   * built-in `@stack` and its slot. The children of a stack are placed as the stack itself is.
   */
  readonly placement: Placement;
}

export interface SpecVisitor {
  node?(node: SpecNode, ctx: WalkContext): void;
  text?(text: string, ctx: WalkContext): void;
}

/** Visits every text and node in reading order: regions, then each node's slots depth first. */
export function walkSpec(spec: Spec, visitor: SpecVisitor): void {
  for (const [region, items] of Object.entries(spec.regions)) {
    walkItems(items, `regions.${region}`, null, region, { region }, visitor);
  }
}

function walkItems(
  items: readonly SlotItem[],
  basePath: string,
  parent: SpecNode | null,
  container: string,
  placement: Placement,
  visitor: SpecVisitor,
): void {
  items.forEach((item, index) => {
    const ctx = { path: `${basePath}[${index}]`, parent, container, index, placement };
    if (!isNode(item)) {
      visitor.text?.(item, ctx);
      return;
    }
    visitor.node?.(item, ctx);
    for (const [slot, children] of Object.entries(item.slots ?? {})) {
      const inside = item.component === STACK ? placement : { parent: item.component, slot };
      walkItems(children, `${ctx.path}.slots.${slot}`, item, slot, inside, visitor);
    }
  });
}
