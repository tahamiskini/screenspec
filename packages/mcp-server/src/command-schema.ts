import type { Command, PropValue, SlotItem, SpecNode } from '@screen-builder/spec';
import { z } from 'zod';

const propValue: z.ZodType<PropValue> = z.json();

const slotItem: z.ZodType<SlotItem> = z.lazy(() => z.union([z.string(), specNode]));

const specNode: z.ZodType<SpecNode> = z.lazy(() =>
  z.strictObject({
    id: z
      .string()
      .optional()
      .describe('Leave out to get a fresh id; the result lists the ones made'),
    component: z.string().describe('A component name from the screen\'s catalog, e.g. "Button"'),
    props: z.record(z.string(), propValue).optional(),
    slots: z
      .record(z.string(), z.array(slotItem))
      .optional()
      .describe('Slot name to text and child nodes'),
  }),
);

const container = z.union([
  z.strictObject({ region: z.string().describe('A region of the screen\'s layout, e.g. "main"') }),
  z.strictObject({ nodeId: z.string(), slot: z.string() }),
]);

const nodeId = z.string().describe('The id of a node in the screen (get_screen shows them)');
const slot = z.string().describe('A slot name, e.g. "children"');
const index = z.number().int().describe('A position, counting from 0');

/**
 * One edit, parsed from an agent's input. Mirrors the `Command` type of the `spec` package; `batch` nests
 * other commands. The cast is for `setProp`, whose `value` the type requires but may be undefined (a
 * missing `value` removes the prop).
 */
export const commandSchema = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('addNode'),
      container,
      node: specNode,
      index: index.optional().describe('Where in the container; the end when left out'),
    }),
    z.strictObject({ type: z.literal('removeNode'), nodeId }),
    z.strictObject({
      type: z.literal('shiftNode'),
      nodeId,
      delta: z.number().int().describe('-1 moves it up among its siblings, +1 down'),
    }),
    z.strictObject({
      type: z.literal('moveNode'),
      nodeId,
      to: container,
      index: index.optional(),
    }),
    z.strictObject({
      type: z.literal('setProp'),
      nodeId,
      prop: z.string(),
      value: propValue.optional().describe('Leave out to remove the prop'),
    }),
    z.strictObject({ type: z.literal('setSlotText'), nodeId, slot, text: z.string() }),
    z.strictObject({ type: z.literal('addSlotText'), nodeId, slot, text: z.string() }),
    z.strictObject({ type: z.literal('setSlotItemText'), nodeId, slot, index, text: z.string() }),
    z.strictObject({ type: z.literal('removeSlotItem'), nodeId, slot, index }),
    z.strictObject({ type: z.literal('batch'), commands: z.array(commandSchema) }),
    z.strictObject({ type: z.literal('setLayout'), layout: z.string() }),
    z.strictObject({ type: z.literal('setName'), name: z.string() }),
  ]),
) as z.ZodType<Command, unknown>;
