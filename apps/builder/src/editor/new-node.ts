import type { Catalog, SlotDef, StarterContent } from '@screen-builder/catalog';
import {
  applyCommand,
  type Command,
  type Container,
  type FoundNode,
  findNode,
  isNode,
  LAYOUTS,
  nextNodeId,
  type Placement,
  placementProblems,
  type SlotItem,
  type Spec,
  type SpecNode,
} from '@screen-builder/spec';
import type { LoadedDesignSystem } from '../design-system-source.ts';
import type { Selection } from './editor-store.ts';

/** The parts of a design system that adding a component needs: what is allowed, and what to start from. */
export type DesignSystemParts = Pick<LoadedDesignSystem, 'catalog' | 'componentMap'>;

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
    candidates.find((target) => whyNotAt(spec, catalog, target, component) === undefined) ??
    candidates[0] ??
    mainRegion(spec)
  );
}

/**
 * The command a click on "Add <component>" runs: {@link addCommandAt} where the selection says.
 */
export function addCommand(
  spec: Spec,
  designSystem: DesignSystemParts,
  selection: Selection,
  component: string,
): Command {
  const target = insertTarget(spec, designSystem.catalog, selection, component);
  return addCommandAt(spec, designSystem, target, component);
}

/**
 * The command that adds a component at an explicit place (a click's target, or where it was dropped).
 * Usually one `addNode`. When the component has a header counterpart in the component map (a body cell)
 * and the add makes its row wider than the header row, a header cell is added too, as a `batch` so one
 * undo reverts both. The first command is the one the user asked for, so that node ends up selected.
 */
export function addCommandAt(
  spec: Spec,
  designSystem: DesignSystemParts,
  target: InsertTarget,
  component: string,
): Command {
  const node = newNode(spec, designSystem, component);
  const add: Command = { type: 'addNode', node, ...target };
  const header = designSystem.componentMap.components[component]?.headerCell;
  if (header === undefined) return add;
  const withCell = applyCommand(spec, add);
  const extra = headerCellFor(withCell, designSystem, node.id, header);
  return extra ? { type: 'batch', commands: [add, extra] } : add;
}

/** An `addNode` for a header cell at the new cell's column, when the row of `cellId` outgrew it. */
function headerCellFor(
  spec: Spec,
  designSystem: DesignSystemParts,
  cellId: string | undefined,
  header: string,
): Command | undefined {
  const cell = cellId === undefined ? undefined : findNode(spec, cellId);
  if (!cell || !('nodeId' in cell.container)) return undefined;
  const { nodeId: rowId, slot } = cell.container;
  const row = findNode(spec, rowId);
  if (!row) return undefined;
  const headerRow = findHeaderRow(spec, row, header);
  if (!headerRow || headerRow.node.id === rowId) return undefined;
  const headerSlot = headerRow.slot;
  const width = (node: SpecNode, name: string) => (node.slots?.[name] ?? []).filter(isNode).length;
  if (width(row.node, slot) <= width(headerRow.node, headerSlot)) return undefined;
  // Same position among the row's cells, so columns stay aligned; clamped to the header row's length.
  const position = (row.node.slots?.[slot] ?? []).slice(0, cell.index).filter(isNode).length;
  const headerItems = headerRow.node.slots?.[headerSlot] ?? [];
  const nodeIndexes = headerItems.flatMap((item, i) => (isNode(item) ? [i] : []));
  return {
    type: 'addNode',
    container: { nodeId: headerRow.node.id ?? '', slot: headerSlot },
    node: newNode(spec, designSystem, header),
    index: nodeIndexes[position] ?? headerItems.length,
  };
}

/**
 * The row holding the first `header` cell inside the nearest ancestor of `row` that has one (the table),
 * with the slot those cells are in.
 */
function findHeaderRow(
  spec: Spec,
  row: FoundNode,
  header: string,
): { readonly node: SpecNode; readonly slot: string } | undefined {
  let current: FoundNode | undefined = row;
  while (current) {
    const found = firstParentOf(current.node, header);
    if (found) return found;
    current = 'nodeId' in current.container ? findNode(spec, current.container.nodeId) : undefined;
  }
  return undefined;
}

function firstParentOf(
  node: SpecNode,
  component: string,
): { readonly node: SpecNode; readonly slot: string } | undefined {
  for (const [slot, items] of Object.entries(node.slots ?? {})) {
    for (const item of items) {
      if (!isNode(item)) continue;
      if (item.component === component) return { node, slot };
      const deeper = firstParentOf(item, component);
      if (deeper) return deeper;
    }
  }
  return undefined;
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
  return whyNotAt(spec, catalog, insertTarget(spec, catalog, selection, component), component);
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

/** Why a component can't go at an explicit place, or undefined when it fits. */
export function whyNotAt(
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
export function newNode(
  spec: Spec,
  { catalog, componentMap }: DesignSystemParts,
  component: string,
): SpecNode {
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
export function componentSlot(slots: Readonly<Record<string, SlotDef>>): string | undefined {
  const accepts = ([, slot]: [string, SlotDef]) => slot.accepts !== 'text' && slot.multiple;
  const entries = Object.entries(slots).filter(accepts);
  return entries.find(([name]) => name === 'children')?.[0] ?? entries[0]?.[0];
}
