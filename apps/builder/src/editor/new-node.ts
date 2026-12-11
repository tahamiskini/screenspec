import type { Catalog, SlotDef, StarterContent } from '@screen-builder/catalog';
import {
  type Container,
  findNode,
  LAYOUTS,
  nextNodeId,
  type Placement,
  placementProblems,
  type SlotItem,
  type Spec,
  type SpecNode,
} from '@screen-builder/spec';
import { componentMap } from '../catalog.ts';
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
 *
 * Given a component, a selected node's inside and after are tried in that order, and the first place
 * the component fits wins: with a table cell selected, a cell goes after it and a badge inside it.
 */
export function insertTarget(
  spec: Spec,
  catalog: Catalog,
  selection: Selection,
  component?: string,
): InsertTarget {
  const candidates = targetsFor(spec, catalog, selection);
  if (component === undefined) return candidates[0] ?? mainRegion(spec);
  return (
    candidates.find((target) => problemAt(spec, catalog, target, component) === undefined) ??
    candidates[0] ??
    mainRegion(spec)
  );
}

/**
 * Why a component can't be added where a click would put it, or undefined when it fits. The builder
 * disables components that don't fit, with this as the reason.
 */
export function whyNotHere(
  spec: Spec,
  catalog: Catalog,
  selection: Selection,
  component: string,
): string | undefined {
  return problemAt(spec, catalog, insertTarget(spec, catalog, selection, component), component);
}

function targetsFor(spec: Spec, catalog: Catalog, selection: Selection): InsertTarget[] {
  if (selection?.kind === 'region') {
    return [{ container: { region: selection.name } }];
  }
  if (selection?.kind === 'node') {
    const found = findNode(spec, selection.id);
    if (found) {
      const after = { container: found.container, index: found.index + 1 };
      const slot = componentSlot(catalog.components[found.node.component]?.slots ?? {});
      return slot ? [{ container: { nodeId: selection.id, slot } }, after] : [after];
    }
  }
  return [mainRegion(spec)];
}

function mainRegion(spec: Spec): InsertTarget {
  const regions = LAYOUTS[spec.layout]?.regions ?? Object.keys(spec.regions);
  const main = regions.includes('main') ? 'main' : (regions[regions.length - 1] ?? 'main');
  return { container: { region: main } };
}

function problemAt(
  spec: Spec,
  catalog: Catalog,
  target: InsertTarget,
  component: string,
): string | undefined {
  const def = catalog.components[component];
  if (!def) return undefined;
  const { container } = target;
  let placement: Placement = { region: 'region' in container ? container.region : '' };
  if ('nodeId' in container) {
    const parent = findNode(spec, container.nodeId)?.node.component;
    if (!parent) return undefined;
    placement = { parent, slot: container.slot };
  }
  return placementProblems(catalog, def, placement)[0]?.message;
}

/**
 * A new node for a component, so it is visible on the canvas. It starts from the component's first
 * example (from Storybook), plus the component map's starter content (e.g. a table's head and body), or
 * else from its name as text.
 */
export function newNode(spec: Spec, catalog: Catalog, component: string): SpecNode {
  const def = catalog.components[component];
  let next = Number(nextNodeId(spec).slice(1));
  const id = () => `n${next++}`;

  const example = def?.examples[0];
  const starter = componentMap.components[component]?.starter;
  if (example || starter) {
    const rootId = id();
    const props = { ...example?.props, ...starter?.props };
    const slots = { ...example?.slots, ...starterSlots(starter, id) };
    return {
      id: rootId,
      component,
      ...(Object.keys(props).length > 0 ? { props } : {}),
      ...(Object.keys(slots).length > 0 ? { slots } : {}),
    };
  }
  const children = def?.slots.children;
  return {
    id: id(),
    component,
    ...(children && children.accepts === 'text' ? { slots: { children: [component] } } : {}),
  };
}

function starterSlots(
  content: StarterContent | undefined,
  id: () => string,
): Record<string, SlotItem[]> {
  const slots: Record<string, SlotItem[]> = {};
  for (const [name, items] of Object.entries(content?.slots ?? {})) {
    slots[name] = items.map((item) => {
      if (typeof item === 'string') return item;
      const node: SpecNode = { id: id(), component: item.component };
      const nested = starterSlots(item, id);
      return {
        ...node,
        ...(item.props ? { props: item.props } : {}),
        ...(Object.keys(nested).length > 0 ? { slots: nested } : {}),
      };
    });
  }
  return slots;
}

/** The slot that holds components, preferring `children`. */
function componentSlot(slots: Readonly<Record<string, SlotDef>>): string | undefined {
  const accepts = ([, slot]: [string, SlotDef]) => slot.accepts !== 'text' && slot.multiple;
  const entries = Object.entries(slots).filter(accepts);
  return entries.find(([name]) => name === 'children')?.[0] ?? entries[0]?.[0];
}
