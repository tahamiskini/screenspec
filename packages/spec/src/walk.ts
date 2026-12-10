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
}

export interface SpecVisitor {
  node?(node: SpecNode, ctx: WalkContext): void;
  text?(text: string, ctx: WalkContext): void;
}

/** Visits every text and node in reading order: regions, then each node's slots depth first. */
export function walkSpec(spec: Spec, visitor: SpecVisitor): void {
  for (const [region, items] of Object.entries(spec.regions)) {
    walkItems(items, `regions.${region}`, null, region, visitor);
  }
}

function walkItems(
  items: readonly SlotItem[],
  basePath: string,
  parent: SpecNode | null,
  container: string,
  visitor: SpecVisitor,
): void {
  items.forEach((item, index) => {
    const ctx = { path: `${basePath}[${index}]`, parent, container, index };
    if (!isNode(item)) {
      visitor.text?.(item, ctx);
      return;
    }
    visitor.node?.(item, ctx);
    for (const [slot, children] of Object.entries(item.slots ?? {})) {
      walkItems(children, `${ctx.path}.slots.${slot}`, item, slot, visitor);
    }
  });
}
