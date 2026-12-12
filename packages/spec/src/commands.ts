import { LAYOUTS } from './layouts.ts';
import { type Container, insertItem, moveNode, removeNode, shiftNode, updateNode } from './tree.ts';
import type { PropValue, SlotItem, Spec, SpecNode } from './types.ts';

/** Every edit the builder (and later the CLI or MCP) can make to a spec. */
export type Command =
  | {
      readonly type: 'addNode';
      readonly container: Container;
      readonly node: SpecNode;
      readonly index?: number;
    }
  | { readonly type: 'removeNode'; readonly nodeId: string }
  | { readonly type: 'shiftNode'; readonly nodeId: string; readonly delta: number }
  | {
      readonly type: 'moveNode';
      readonly nodeId: string;
      readonly to: Container;
      readonly index?: number;
    }
  /** `value: undefined` removes the prop. */
  | {
      readonly type: 'setProp';
      readonly nodeId: string;
      readonly prop: string;
      readonly value: PropValue | undefined;
    }
  /** Replaces a slot's content with one text item, or empties it when `text` is empty. */
  | {
      readonly type: 'setSlotText';
      readonly nodeId: string;
      readonly slot: string;
      readonly text: string;
    }
  /** Appends one text item to a slot, after whatever it holds. */
  | {
      readonly type: 'addSlotText';
      readonly nodeId: string;
      readonly slot: string;
      readonly text: string;
    }
  /** Replaces the text item at `index` of a slot, leaving the slot's other items alone. */
  | {
      readonly type: 'setSlotItemText';
      readonly nodeId: string;
      readonly slot: string;
      readonly index: number;
      readonly text: string;
    }
  /** Removes the item at `index` of a slot. */
  | {
      readonly type: 'removeSlotItem';
      readonly nodeId: string;
      readonly slot: string;
      readonly index: number;
    }
  /** Several commands applied in order as one change, so one undo reverts them all. */
  | { readonly type: 'batch'; readonly commands: readonly Command[] }
  | { readonly type: 'setLayout'; readonly layout: string }
  /** The screen's title, e.g. "Login". */
  | { readonly type: 'setName'; readonly name: string };

type CommandHandlers = {
  readonly [K in Command['type']]: (spec: Spec, command: Extract<Command, { type: K }>) => Spec;
};

const HANDLERS: CommandHandlers = {
  addNode: (spec, { container, node, index }) => insertItem(spec, container, node, index),
  removeNode: (spec, { nodeId }) => removeNode(spec, nodeId),
  shiftNode: (spec, { nodeId, delta }) => shiftNode(spec, nodeId, delta),
  moveNode: (spec, { nodeId, to, index }) => moveNode(spec, nodeId, to, index),
  setProp: (spec, { nodeId, prop, value }) =>
    updateNode(spec, nodeId, (node) => {
      const { [prop]: _old, ...rest } = node.props ?? {};
      return { ...node, props: value === undefined ? rest : { ...rest, [prop]: value } };
    }),
  setSlotText: (spec, { nodeId, slot, text }) =>
    updateNode(spec, nodeId, (node) => {
      const items: readonly SlotItem[] = text === '' ? [] : [text];
      return { ...node, slots: { ...node.slots, [slot]: items } };
    }),
  addSlotText: (spec, { nodeId, slot, text }) =>
    updateNode(spec, nodeId, (node) => ({
      ...node,
      slots: { ...node.slots, [slot]: [...(node.slots?.[slot] ?? []), text] },
    })),
  setSlotItemText: (spec, { nodeId, slot, index, text }) =>
    updateNode(spec, nodeId, (node) => {
      const items = node.slots?.[slot] ?? [];
      if (typeof items[index] !== 'string' || items[index] === text) {
        return node;
      }
      return { ...node, slots: { ...node.slots, [slot]: items.with(index, text) } };
    }),
  removeSlotItem: (spec, { nodeId, slot, index }) =>
    updateNode(spec, nodeId, (node) => {
      const items = node.slots?.[slot] ?? [];
      if (index < 0 || index >= items.length) {
        return node;
      }
      return { ...node, slots: { ...node.slots, [slot]: items.filter((_, i) => i !== index) } };
    }),
  batch: (spec, { commands }) => commands.reduce(applyCommand, spec),
  setLayout: setLayout,
  setName: (spec, { name }) => (spec.name === name ? spec : { ...spec, name }),
};

/** Applies one command. Returns the same spec object when the command changes nothing. */
export function applyCommand(spec: Spec, command: Command): Spec {
  const handler = HANDLERS[command.type] as (spec: Spec, command: Command) => Spec;
  return handler(spec, command);
}

/**
 * Switches layout. Items in regions the new layout also has stay there; the rest move to the end of its
 * last region, so nothing is lost.
 */
function setLayout(spec: Spec, { layout }: { layout: string }): Spec {
  const target = LAYOUTS[layout];
  if (!target || spec.layout === layout) {
    return spec;
  }
  const fallback = target.regions[target.regions.length - 1] ?? 'main';
  const regions: Record<string, readonly SlotItem[]> = Object.fromEntries(
    target.regions.map((region) => [region, spec.regions[region] ?? []]),
  );
  for (const [region, items] of Object.entries(spec.regions)) {
    if (!target.regions.includes(region)) {
      regions[fallback] = [...(regions[fallback] ?? []), ...items];
    }
  }
  return { ...spec, layout, regions };
}

/** A new, empty screen. */
export function createSpec(
  designSystem: Spec['designSystem'],
  name: string,
  layout = 'single-column',
): Spec {
  const regions = LAYOUTS[layout]?.regions ?? ['main'];
  return {
    specVersion: 1,
    designSystem,
    name,
    layout,
    regions: Object.fromEntries(regions.map((region) => [region, []])),
  };
}
