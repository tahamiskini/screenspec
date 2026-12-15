import type { Command } from './commands.ts';
import { isNode, type SlotItem, type Spec, type SpecNode } from './types.ts';

/** The commands with every node an `addNode` adds (nested children too) given an id, and the ids it made. */
export interface FilledIds {
  readonly commands: readonly Command[];
  /** The fresh ids, in the order they were handed out. */
  readonly createdIds: readonly string[];
}

/**
 * Gives a fresh id, `n<number>` above every number in use, to each node in the `addNode` commands that has
 * none. Ids already in the spec or written in the commands are never reused.
 */
export function fillNodeIds(spec: Spec, commands: readonly Command[]): FilledIds {
  const used = new Set<string>();
  const collect = (item: SlotItem) => {
    if (!isNode(item)) return;
    if (item.id !== undefined) used.add(item.id);
    for (const items of Object.values(item.slots ?? {})) items.forEach(collect);
  };
  const collectCommand = (command: Command) => {
    if (command.type === 'addNode') collect(command.node);
    if (command.type === 'batch') command.commands.forEach(collectCommand);
  };
  for (const items of Object.values(spec.regions)) items.forEach(collect);
  commands.forEach(collectCommand);

  let counter = 0;
  for (const id of used) counter = Math.max(counter, Number(/^n(\d+)$/.exec(id)?.[1] ?? 0));
  const createdIds: string[] = [];
  const fresh = (): string => {
    let id: string;
    do {
      counter += 1;
      id = `n${counter}`;
    } while (used.has(id));
    used.add(id);
    createdIds.push(id);
    return id;
  };

  const fillNode = (node: SpecNode): SpecNode => {
    const id = node.id ?? fresh();
    if (!node.slots) return { ...node, id };
    const slots: Record<string, readonly SlotItem[]> = {};
    for (const [slot, items] of Object.entries(node.slots)) {
      slots[slot] = items.map((item) => (isNode(item) ? fillNode(item) : item));
    }
    return { ...node, id, slots };
  };
  const fillCommand = (command: Command): Command => {
    if (command.type === 'addNode') return { ...command, node: fillNode(command.node) };
    if (command.type === 'batch')
      return { ...command, commands: command.commands.map(fillCommand) };
    return command;
  };
  return { commands: commands.map(fillCommand), createdIds };
}
