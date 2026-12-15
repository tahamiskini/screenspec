import { type Catalog, err, ok, type Result } from '@screen-builder/catalog';
import { componentDef } from './builtins.ts';
import { applyCommand, type Command } from './commands.ts';
import { LAYOUTS } from './layouts.ts';
import { type Container, findNode } from './tree.ts';
import { isNode, type SlotItem, type Spec, type SpecNode } from './types.ts';

/**
 * Applies a command like `applyCommand`, but a command that can't be applied is an error with a message
 * instead of silently changing nothing: an unknown node id, region, layout or slot, an index out of range,
 * a node moved into itself, or an id that is already taken. With a `catalog`, slots are checked against
 * the component's definition. The builder keeps using `applyCommand`, which stays forgiving.
 */
export function applyCommandChecked(
  spec: Spec,
  command: Command,
  catalog?: Catalog,
): Result<Spec, string> {
  if (command.type === 'batch') {
    let current = spec;
    for (const [index, inner] of command.commands.entries()) {
      const applied = applyCommandChecked(current, inner, catalog);
      if (!applied.ok) {
        return err(`step ${index} of the batch (${inner.type}): ${applied.error}`);
      }
      current = applied.value;
    }
    return ok(current);
  }
  const problem = problemWith(spec, command, catalog);
  return problem === undefined ? ok(applyCommand(spec, command)) : err(problem);
}

function problemWith(spec: Spec, command: Command, catalog?: Catalog): string | undefined {
  switch (command.type) {
    case 'addNode':
      return (
        checkContainer(spec, command.container, catalog) ??
        checkInsertIndex(spec, command.container, command.index) ??
        takenId(spec, command.node)
      );
    case 'moveNode': {
      const found = findNode(spec, command.nodeId);
      if (!found) return noNode(command.nodeId);
      return (
        checkContainer(spec, command.to, catalog) ??
        (isInside(found.node, command.to)
          ? `Node "${command.nodeId}" can't be moved into itself.`
          : undefined) ??
        checkInsertIndex(withoutNode(spec, command.nodeId), command.to, command.index)
      );
    }
    case 'removeNode':
      return findNode(spec, command.nodeId) ? undefined : noNode(command.nodeId);
    case 'shiftNode':
      return findNode(spec, command.nodeId)
        ? Number.isInteger(command.delta)
          ? undefined
          : 'delta must be a whole number.'
        : noNode(command.nodeId);
    case 'setProp':
      return findNode(spec, command.nodeId) ? undefined : noNode(command.nodeId);
    case 'setSlotText':
    case 'addSlotText':
      return checkSlot(spec, command.nodeId, command.slot, catalog);
    case 'setSlotItemText':
    case 'removeSlotItem': {
      const problem = checkSlot(spec, command.nodeId, command.slot, catalog);
      if (problem) return problem;
      const items = findNode(spec, command.nodeId)?.node.slots?.[command.slot] ?? [];
      if (!Number.isInteger(command.index) || command.index < 0 || command.index >= items.length) {
        return `Slot "${command.slot}" of "${command.nodeId}" has ${items.length} item${items.length === 1 ? '' : 's'}, so there is no index ${command.index}.`;
      }
      return command.type === 'setSlotItemText' && typeof items[command.index] !== 'string'
        ? `Item ${command.index} of slot "${command.slot}" is a component, not text.`
        : undefined;
    }
    case 'setLayout':
      return LAYOUTS[command.layout]
        ? undefined
        : `There is no layout "${command.layout}". Layouts: ${Object.keys(LAYOUTS).join(', ')}.`;
    case 'setName':
      return undefined;
    case 'batch':
      return undefined;
  }
}

function noNode(id: string): string {
  return `There is no node with id "${id}".`;
}

/** A container problem: an unknown region or node, or (with a catalog) a slot the component lacks. */
function checkContainer(spec: Spec, container: Container, catalog?: Catalog): string | undefined {
  if ('region' in container) {
    return container.region in spec.regions
      ? undefined
      : `There is no region "${container.region}". Regions of layout ${spec.layout}: ${Object.keys(spec.regions).join(', ')}.`;
  }
  return checkSlot(spec, container.nodeId, container.slot, catalog);
}

function checkSlot(
  spec: Spec,
  nodeId: string,
  slot: string,
  catalog?: Catalog,
): string | undefined {
  const found = findNode(spec, nodeId);
  if (!found) return noNode(nodeId);
  const def = catalog && componentDef(catalog, found.node.component);
  if (def && !(slot in def.slots)) {
    return `${found.node.component} has no slot "${slot}". Its slots: ${Object.keys(def.slots).join(', ') || 'none'}.`;
  }
  return undefined;
}

function checkInsertIndex(spec: Spec, container: Container, index?: number): string | undefined {
  if (index === undefined) return undefined;
  const length =
    'region' in container
      ? (spec.regions[container.region]?.length ?? 0)
      : (findNode(spec, container.nodeId)?.node.slots?.[container.slot]?.length ?? 0);
  return Number.isInteger(index) && index >= 0 && index <= length
    ? undefined
    : `Index ${index} is out of range: the container holds ${length} item${length === 1 ? '' : 's'}, so use 0 to ${length}.`;
}

/** An error when the node, or a node inside it, uses an id that is already in the spec. */
function takenId(spec: Spec, node: SpecNode): string | undefined {
  if (node.id !== undefined && findNode(spec, node.id)) {
    return `The id "${node.id}" is already used by another node.`;
  }
  const seen = new Set<string>();
  const visit = (current: SpecNode): string | undefined => {
    if (current.id !== undefined) {
      if (seen.has(current.id) || (current !== node && findNode(spec, current.id))) {
        return `The id "${current.id}" is used more than once.`;
      }
      seen.add(current.id);
    }
    for (const items of Object.values(current.slots ?? {})) {
      for (const item of items) {
        const problem = isNode(item) ? visit(item) : undefined;
        if (problem) return problem;
      }
    }
    return undefined;
  };
  return visit(node);
}

function isInside(node: SpecNode, container: Container): boolean {
  if ('region' in container) return false;
  const contains = (current: SpecNode): boolean =>
    current.id === container.nodeId ||
    Object.values(current.slots ?? {}).some((items: readonly SlotItem[]) =>
      items.some((item) => isNode(item) && contains(item)),
    );
  return contains(node);
}

function withoutNode(spec: Spec, id: string): Spec {
  return applyCommand(spec, { type: 'removeNode', nodeId: id });
}
