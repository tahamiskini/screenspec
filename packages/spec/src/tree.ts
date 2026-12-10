import { isNode, type SlotItem, type Spec, type SpecNode } from './types.ts';

/** Where items live: a layout region, or a slot of a node. */
export type Container =
  | { readonly region: string }
  | { readonly nodeId: string; readonly slot: string };

export interface FoundNode {
  readonly node: SpecNode;
  readonly container: Container;
  readonly index: number;
}

/** Finds a node by id. */
export function findNode(spec: Spec, id: string): FoundNode | undefined {
  for (const [region, items] of Object.entries(spec.regions)) {
    const found = findIn(items, id, { region });
    if (found) {
      return found;
    }
  }
  return undefined;
}

function findIn(
  items: readonly SlotItem[],
  id: string,
  container: Container,
): FoundNode | undefined {
  for (const [index, item] of items.entries()) {
    if (!isNode(item)) {
      continue;
    }
    if (item.id === id) {
      return { node: item, container, index };
    }
    for (const [slot, children] of Object.entries(item.slots ?? {})) {
      const found = item.id ? findIn(children, id, { nodeId: item.id, slot }) : undefined;
      if (found) {
        return found;
      }
    }
  }
  return undefined;
}

/**
 * Replaces the node with the given id. Only the nodes on the path to it are copied; every other object,
 * and the spec itself when nothing changes, keeps its identity.
 */
export function updateNode(spec: Spec, id: string, update: (node: SpecNode) => SpecNode): Spec {
  return mapRegions(spec, (items) => updateIn(items, id, update));
}

/** Changes the items of a container. Returns the same spec when the container doesn't exist. */
export function updateContainer(
  spec: Spec,
  container: Container,
  update: (items: readonly SlotItem[]) => readonly SlotItem[],
): Spec {
  if ('region' in container) {
    const items = spec.regions[container.region] ?? [];
    const next = update(items);
    return next === items
      ? spec
      : { ...spec, regions: { ...spec.regions, [container.region]: next } };
  }
  return updateNode(spec, container.nodeId, (node) => {
    const items = node.slots?.[container.slot] ?? [];
    const next = update(items);
    return next === items ? node : { ...node, slots: { ...node.slots, [container.slot]: next } };
  });
}

/** Inserts an item into a container at an index (default: the end). */
export function insertItem(spec: Spec, container: Container, item: SlotItem, index?: number): Spec {
  return updateContainer(spec, container, (items) => {
    const at = index === undefined ? items.length : clamp(index, 0, items.length);
    return [...items.slice(0, at), item, ...items.slice(at)];
  });
}

/** Removes a node, with everything inside it. */
export function removeNode(spec: Spec, id: string): Spec {
  const found = findNode(spec, id);
  if (!found) {
    return spec;
  }
  return updateContainer(spec, found.container, (items) =>
    items.filter((_item, index) => index !== found.index),
  );
}

/** Moves a node up (-1) or down (+1) among its siblings. */
export function shiftNode(spec: Spec, id: string, delta: number): Spec {
  const found = findNode(spec, id);
  if (!found) {
    return spec;
  }
  return updateContainer(spec, found.container, (items) => {
    const to = clamp(found.index + delta, 0, items.length - 1);
    if (to === found.index) {
      return items;
    }
    const without = items.filter((_item, index) => index !== found.index);
    return [...without.slice(0, to), found.node, ...without.slice(to)];
  });
}

/** Moves a node to another container. A node can't be moved into itself. */
export function moveNode(spec: Spec, id: string, to: Container, index?: number): Spec {
  const found = findNode(spec, id);
  if (!found || ('nodeId' in to && containsId(found.node, to.nodeId))) {
    return spec;
  }
  return insertItem(removeNode(spec, id), to, found.node, index);
}

/** The next free id: one more than the highest "n<number>" id in the spec. */
export function nextNodeId(spec: Spec): string {
  let highest = 0;
  const visit = (items: readonly SlotItem[]) => {
    for (const item of items) {
      if (!isNode(item)) {
        continue;
      }
      const number = Number(item.id?.match(/^n(\d+)$/)?.[1] ?? 0);
      highest = Math.max(highest, number);
      Object.values(item.slots ?? {}).forEach(visit);
    }
  };
  Object.values(spec.regions).forEach(visit);
  return `n${highest + 1}`;
}

function containsId(node: SpecNode, id: string): boolean {
  return (
    node.id === id ||
    Object.values(node.slots ?? {}).some((items) =>
      items.some((item) => isNode(item) && containsId(item, id)),
    )
  );
}

function mapRegions(spec: Spec, update: (items: readonly SlotItem[]) => readonly SlotItem[]): Spec {
  let changed = false;
  const regions: Record<string, readonly SlotItem[]> = {};
  for (const [name, items] of Object.entries(spec.regions)) {
    const next = update(items);
    changed ||= next !== items;
    regions[name] = next;
  }
  return changed ? { ...spec, regions } : spec;
}

function updateIn(
  items: readonly SlotItem[],
  id: string,
  update: (node: SpecNode) => SpecNode,
): readonly SlotItem[] {
  let changed = false;
  const next = items.map((item) => {
    if (!isNode(item)) {
      return item;
    }
    const updated = item.id === id ? update(item) : updateSlots(item, id, update);
    changed ||= updated !== item;
    return updated;
  });
  return changed ? next : items;
}

function updateSlots(node: SpecNode, id: string, update: (node: SpecNode) => SpecNode): SpecNode {
  if (!node.slots) {
    return node;
  }
  let changed = false;
  const slots: Record<string, readonly SlotItem[]> = {};
  for (const [name, items] of Object.entries(node.slots)) {
    const next = updateIn(items, id, update);
    changed ||= next !== items;
    slots[name] = next;
  }
  return changed ? { ...node, slots } : node;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
