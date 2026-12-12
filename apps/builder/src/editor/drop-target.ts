import type { Catalog } from '@screen-builder/catalog';
import {
  type Command,
  type Container,
  findNode,
  isNode,
  type SlotItem,
  type Spec,
  type SpecNode,
} from '@screen-builder/spec';
import { addCommandAt, componentSlot, type DesignSystemParts, whyNotAt } from './new-node.ts';

/** What is being dragged: a component from the list (a new node), or a node already on the canvas. */
export type Dragged =
  | { readonly kind: 'new'; readonly component: string }
  | { readonly kind: 'move'; readonly nodeId: string };

/** A point in viewport coordinates. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A box in viewport coordinates. */
export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Whether siblings flow in a row (x) or a column (y). */
export type Axis = 'x' | 'y';

/** The measured boxes of what is on the canvas, from the DOM. The only input that isn't the spec. */
export interface DropGeometry {
  /** Every rendered node by id. */
  readonly nodes: ReadonlyMap<string, Rect>;
  /** Every layout region by name. */
  readonly regions: ReadonlyMap<string, Rect>;
  /**
   * How the siblings of each node flow, from its parent element's style. Only consulted when a container
   * has fewer than two nodes to tell from their boxes. A node without an entry counts as a column.
   */
  readonly flows?: ReadonlyMap<string, Axis>;
}

/** Where a drop would land, or why it can't. */
export type DropTarget =
  | {
      readonly valid: true;
      readonly container: Container;
      /** Position among the container's items before the drag (a move's own item still counted). */
      readonly index: number;
      /** The container's box, to highlight it. */
      readonly zone: Rect;
      /** The insertion line; absent when the container has no nodes to put it between. */
      readonly line?: Rect;
    }
  | { readonly valid: false; readonly reason: string; readonly zone: Rect };

/** Thickness of the insertion line. */
const LINE = 2;

/**
 * Where dropping at `point` would put the dragged item. The deepest component slot under the pointer is
 * tried first, then the ones around it, then the region, and the first where the item is allowed wins.
 * Inside a container the position comes from the pointer against each child's midpoint along the
 * container's flow (rows or columns). A node can't go into itself or its own descendants.
 *
 * Returns undefined when the pointer isn't over any region.
 */
export function dropTarget(
  spec: Spec,
  catalog: Catalog,
  dragged: Dragged,
  point: Point,
  geometry: DropGeometry,
): DropTarget | undefined {
  const component = draggedComponent(spec, dragged);
  if (component === undefined) return undefined;
  const own =
    dragged.kind === 'move' ? idsInside(findNode(spec, dragged.nodeId)?.node) : new Set<string>();

  const candidates = candidateContainers(spec, catalog, point, geometry);
  const innermost = candidates[0];
  if (!innermost) return undefined;

  let firstProblem: { reason: string; zone: Rect } | undefined;
  for (const { container, zone } of candidates) {
    if ('nodeId' in container && own.has(container.nodeId)) {
      firstProblem ??= { reason: `${component} can't go inside itself.`, zone };
      continue;
    }
    const reason = whyNotAt(spec, catalog, { container }, component);
    if (reason) {
      firstProblem ??= { reason, zone };
      continue;
    }
    const placed = positionIn(containerItems(spec, container), point, geometry);
    return { valid: true, container, zone, ...placed };
  }
  return {
    valid: false,
    reason: firstProblem?.reason ?? '',
    zone: firstProblem?.zone ?? innermost.zone,
  };
}

/**
 * The command a drop runs, or undefined when it changes nothing (a node dropped where it already is).
 * A new component is added like a click would add it, header cell included. A move is one `moveNode`.
 */
export function dropCommand(
  spec: Spec,
  designSystem: DesignSystemParts,
  dragged: Dragged,
  target: Extract<DropTarget, { valid: true }>,
): Command | undefined {
  const { container, index } = target;
  if (dragged.kind === 'new') {
    return addCommandAt(spec, designSystem, { container, index }, dragged.component);
  }
  const found = findNode(spec, dragged.nodeId);
  if (!found) return undefined;
  const to = movedIndex(found.container, found.index, container, index);
  if (sameContainer(found.container, container) && to === found.index) return undefined;
  return { type: 'moveNode', nodeId: dragged.nodeId, to: container, index: to };
}

/**
 * The index `moveNode` wants: it removes the node first, so a later spot in the same container shifts
 * one place up.
 */
export function movedIndex(
  from: Container,
  fromIndex: number,
  to: Container,
  index: number,
): number {
  return sameContainer(from, to) && fromIndex < index ? index - 1 : index;
}

/** The component name of what is dragged, or undefined for a node that no longer exists. */
export function draggedComponent(spec: Spec, dragged: Dragged): string | undefined {
  return dragged.kind === 'new'
    ? dragged.component
    : findNode(spec, dragged.nodeId)?.node.component;
}

function sameContainer(a: Container, b: Container): boolean {
  if ('region' in a) return 'region' in b && a.region === b.region;
  return 'nodeId' in b && a.nodeId === b.nodeId && a.slot === b.slot;
}

function containerItems(spec: Spec, container: Container): readonly SlotItem[] {
  if ('region' in container) return spec.regions[container.region] ?? [];
  return findNode(spec, container.nodeId)?.node.slots?.[container.slot] ?? [];
}

function idsInside(node: SpecNode | undefined): ReadonlySet<string> {
  const ids = new Set<string>();
  const visit = (current: SpecNode) => {
    if (current.id) ids.add(current.id);
    for (const items of Object.values(current.slots ?? {})) {
      for (const item of items) if (isNode(item)) visit(item);
    }
  };
  if (node) visit(node);
  return ids;
}

/**
 * The containers the pointer is over, innermost first: the component slots of the nodes under it, deepest
 * node first, then the region.
 */
function candidateContainers(
  spec: Spec,
  catalog: Catalog,
  point: Point,
  geometry: DropGeometry,
): { container: Container; zone: Rect }[] {
  const hits: { container: Container; zone: Rect; depth: number }[] = [];
  const visit = (items: readonly SlotItem[], depth: number) => {
    for (const item of items) {
      if (!isNode(item)) continue;
      const rect = item.id ? geometry.nodes.get(item.id) : undefined;
      const slot = componentSlot(catalog.components[item.component]?.slots ?? {});
      if (item.id && rect && slot && contains(rect, point)) {
        hits.push({ container: { nodeId: item.id, slot }, zone: rect, depth });
      }
      for (const children of Object.values(item.slots ?? {})) visit(children, depth + 1);
    }
  };
  const regionHits: { container: Container; zone: Rect }[] = [];
  for (const [name, items] of Object.entries(spec.regions)) {
    visit(items, 1);
    const rect = geometry.regions.get(name);
    if (rect && contains(rect, point)) regionHits.push({ container: { region: name }, zone: rect });
  }
  hits.sort((a, b) => b.depth - a.depth);
  return [...hits, ...regionHits];
}

/** The index in `items` for the pointer, and the insertion line, from the boxes of the nodes in it. */
function positionIn(
  items: readonly SlotItem[],
  point: Point,
  geometry: DropGeometry,
): { index: number; line?: Rect } {
  const children = items.flatMap((item, index) => {
    const rect = isNode(item) && item.id ? geometry.nodes.get(item.id) : undefined;
    return rect ? [{ index, id: isNode(item) ? (item.id ?? '') : '', rect }] : [];
  });
  const last = children[children.length - 1];
  if (!last) return { index: items.length };

  const axis = flowAxis(
    children.map((child) => child.rect),
    geometry.flows?.get(last.id),
  );
  const position = children.findIndex(({ rect }) => isBefore(rect, point, axis));
  const next = children[position];
  if (!next) return { index: last.index + 1, line: lineAfter(last.rect, axis) };
  return { index: next.index, line: lineBefore(next.rect, children[position - 1]?.rect, axis) };
}

/**
 * Whether children flow in a row (x) or a column (y). Two children say it: side by side means a row.
 * With fewer, the DOM's hint says it, and without one, a column.
 */
function flowAxis(rects: readonly Rect[], hint: Axis | undefined): Axis {
  const [first, second] = rects;
  if (first && second) return overlapsVertically(first, second) ? 'x' : 'y';
  return hint ?? 'y';
}

/** Whether the pointer is before a child: above its midpoint in a column, left of it in its row. */
function isBefore(rect: Rect, point: Point, axis: Axis): boolean {
  if (axis === 'y') return point.y < rect.top + rect.height / 2;
  // Wrapped rows: a child on a lower row than the pointer is after it, whatever its x.
  return (
    point.y < rect.top ||
    (point.y <= rect.top + rect.height && point.x < rect.left + rect.width / 2)
  );
}

function overlapsVertically(a: Rect, b: Rect): boolean {
  return a.top < b.top + b.height && b.top < a.top + a.height;
}

function lineBefore(next: Rect, previous: Rect | undefined, axis: Axis): Rect {
  if (axis === 'y') {
    const gapTop = previous ? previous.top + previous.height : undefined;
    const y =
      gapTop !== undefined && gapTop <= next.top ? (gapTop + next.top) / 2 : next.top - LINE;
    return { left: next.left, top: y - LINE / 2, width: next.width, height: LINE };
  }
  const gapLeft =
    previous && overlapsVertically(previous, next) ? previous.left + previous.width : undefined;
  const x =
    gapLeft !== undefined && gapLeft <= next.left ? (gapLeft + next.left) / 2 : next.left - LINE;
  return { left: x - LINE / 2, top: next.top, width: LINE, height: next.height };
}

function lineAfter(last: Rect, axis: Axis): Rect {
  return axis === 'y'
    ? { left: last.left, top: last.top + last.height, width: last.width, height: LINE }
    : { left: last.left + last.width, top: last.top, width: LINE, height: last.height };
}

function contains(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.left &&
    point.x <= rect.left + rect.width &&
    point.y >= rect.top &&
    point.y <= rect.top + rect.height
  );
}
