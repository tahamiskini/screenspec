import type { Catalog, SlotDef } from '@screen-builder/catalog';
import {
  type Container,
  findNode,
  LAYOUTS,
  nextNodeId,
  type Spec,
  type SpecNode,
} from '@screen-builder/spec';
import type { Selection } from './editor-store.ts';

/** Where a clicked component goes, and at which index. */
export interface InsertTarget {
  readonly container: Container;
  readonly index?: number;
}

/**
 * Click-to-add placement:
 * - a selected node with a slot for components: inside it, at the end
 * - any other selected node: right after it
 * - a selected region: at its end
 * - nothing selected: the end of the layout's main region (its last one)
 */
export function insertTarget(spec: Spec, catalog: Catalog, selection: Selection): InsertTarget {
  if (selection?.kind === 'region') {
    return { container: { region: selection.name } };
  }
  if (selection?.kind === 'node') {
    const found = findNode(spec, selection.id);
    if (found) {
      const slot = componentSlot(catalog.components[found.node.component]?.slots ?? {});
      if (slot) {
        return { container: { nodeId: selection.id, slot } };
      }
      return { container: found.container, index: found.index + 1 };
    }
  }
  const regions = LAYOUTS[spec.layout]?.regions ?? Object.keys(spec.regions);
  const main = regions.includes('main') ? 'main' : (regions[regions.length - 1] ?? 'main');
  return { container: { region: main } };
}

/** A new node for a component, with a starting text so it is visible on the canvas. */
export function newNode(spec: Spec, catalog: Catalog, component: string): SpecNode {
  const slots = catalog.components[component]?.slots ?? {};
  const children = slots.children;
  return {
    id: nextNodeId(spec),
    component,
    ...(children && children.accepts === 'text' ? { slots: { children: [component] } } : {}),
  };
}

/** The slot that holds components, preferring `children`. */
function componentSlot(slots: Readonly<Record<string, SlotDef>>): string | undefined {
  const accepts = ([, slot]: [string, SlotDef]) => slot.accepts !== 'text' && slot.multiple;
  const entries = Object.entries(slots).filter(accepts);
  return entries.find(([name]) => name === 'children')?.[0] ?? entries[0]?.[0];
}
