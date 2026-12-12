import { describe, expect, it } from 'vitest';
import { applyCommand, createSpec } from './commands.ts';
import { loginSpec } from './testing/fixture-catalog.ts';
import { findNode, nextNodeId } from './tree.ts';
import type { SpecNode } from './types.ts';

const card = (spec = loginSpec()) => findNode(spec, 'n2')?.node as SpecNode;
const childIds = (node: SpecNode) =>
  (node.slots?.children ?? []).map((item) => (typeof item === 'string' ? item : item.id));

describe('applyCommand', () => {
  it('sets and removes a prop', () => {
    const set = applyCommand(loginSpec(), {
      type: 'setProp',
      nodeId: 'n3',
      prop: 'variant',
      value: 'outline',
    });
    expect(findNode(set, 'n3')?.node.props).toEqual({ variant: 'outline' });
    const removed = applyCommand(set, {
      type: 'setProp',
      nodeId: 'n3',
      prop: 'variant',
      value: undefined,
    });
    expect(findNode(removed, 'n3')?.node.props).toEqual({});
  });

  it('copies only the path to the changed node (structural sharing)', () => {
    const before = loginSpec();
    const after = applyCommand(before, {
      type: 'setProp',
      nodeId: 'n3',
      prop: 'variant',
      value: 'outline',
    });
    expect(after).not.toBe(before);
    expect(after.regions.header).toBe(before.regions.header);
    expect(card(after)).not.toBe(card(before));
    expect(findNode(after, 'n4')?.node).toBe(findNode(before, 'n4')?.node);
  });

  it('returns the same spec when nothing changes', () => {
    const spec = loginSpec();
    expect(applyCommand(spec, { type: 'setProp', nodeId: 'missing', prop: 'x', value: 1 })).toBe(
      spec,
    );
    expect(applyCommand(spec, { type: 'shiftNode', nodeId: 'n3', delta: -1 })).toBe(spec);
    expect(applyCommand(spec, { type: 'setLayout', layout: 'single-column' })).toBe(spec);
  });

  it('adds a node to a slot and to a region', () => {
    const node = { id: 'n5', component: 'Button' };
    const inSlot = applyCommand(loginSpec(), {
      type: 'addNode',
      container: { nodeId: 'n2', slot: 'children' },
      node,
      index: 1,
    });
    expect(childIds(card(inSlot))).toEqual(['n3', 'n5', 'n4']);
    const inRegion = applyCommand(loginSpec(), {
      type: 'addNode',
      container: { region: 'main' },
      node,
    });
    expect(inRegion.regions.main?.map((item) => (item as SpecNode).id)).toEqual(['n2', 'n5']);
  });

  it('removes a node with everything inside it', () => {
    const spec = applyCommand(loginSpec(), { type: 'removeNode', nodeId: 'n2' });
    expect(spec.regions.main).toEqual([]);
    expect(findNode(spec, 'n3')).toBeUndefined();
  });

  it('shifts a node among its siblings', () => {
    const spec = applyCommand(loginSpec(), { type: 'shiftNode', nodeId: 'n3', delta: 1 });
    expect(childIds(card(spec))).toEqual(['n4', 'n3']);
  });

  it('moves a node to another container, but never into itself', () => {
    const moved = applyCommand(loginSpec(), {
      type: 'moveNode',
      nodeId: 'n3',
      to: { region: 'header' },
    });
    expect(moved.regions.header?.map((item) => (item as SpecNode).id)).toEqual(['n1', 'n3']);
    const spec = loginSpec();
    expect(
      applyCommand(spec, {
        type: 'moveNode',
        nodeId: 'n2',
        to: { nodeId: 'n3', slot: 'leftSection' },
      }),
    ).toBe(spec);
  });

  it('sets slot text, and empties the slot for empty text', () => {
    const spec = applyCommand(loginSpec(), {
      type: 'setSlotText',
      nodeId: 'n3',
      slot: 'children',
      text: 'Sign in',
    });
    expect(findNode(spec, 'n3')?.node.slots?.children).toEqual(['Sign in']);
    const empty = applyCommand(spec, {
      type: 'setSlotText',
      nodeId: 'n3',
      slot: 'children',
      text: '',
    });
    expect(findNode(empty, 'n3')?.node.slots?.children).toEqual([]);
  });

  it("adds, edits and removes one text item among a slot's other items", () => {
    const added = applyCommand(loginSpec(), {
      type: 'addSlotText',
      nodeId: 'n2',
      slot: 'children',
      text: 'Hello',
    });
    const items = () => card(added).slots?.children ?? [];
    expect(items().at(-1)).toBe('Hello');
    expect(items().length).toBe((card().slots?.children ?? []).length + 1);
    const index = items().length - 1;

    const edited = applyCommand(added, {
      type: 'setSlotItemText',
      nodeId: 'n2',
      slot: 'children',
      index,
      text: 'Hi',
    });
    expect(card(edited).slots?.children?.[index]).toBe('Hi');
    // The other items keep their identity.
    expect(findNode(edited, 'n3')?.node).toBe(findNode(added, 'n3')?.node);

    const removed = applyCommand(edited, {
      type: 'removeSlotItem',
      nodeId: 'n2',
      slot: 'children',
      index,
    });
    expect(card(removed).slots?.children).toEqual(card().slots?.children);
  });

  it('ignores item commands that point at a component or past the end', () => {
    const spec = loginSpec();
    const at = (index: number) => ({ nodeId: 'n2', slot: 'children', index });
    expect(applyCommand(spec, { type: 'setSlotItemText', ...at(0), text: 'x' })).toBe(spec);
    expect(applyCommand(spec, { type: 'setSlotItemText', ...at(99), text: 'x' })).toBe(spec);
    expect(applyCommand(spec, { type: 'removeSlotItem', ...at(99) })).toBe(spec);
  });

  it('switches layout, keeping shared regions and moving the rest to the last region', () => {
    const spec = applyCommand(loginSpec(), { type: 'setLayout', layout: 'two-column' });
    expect(Object.keys(spec.regions)).toEqual(['header', 'left', 'right']);
    expect(spec.regions.header).toEqual(loginSpec().regions.header);
    expect(spec.regions.right?.map((item) => (item as SpecNode).id)).toEqual(['n2']);
  });
});

describe('setName', () => {
  it('renames the screen, and changes nothing for the same name', () => {
    const spec = loginSpec();
    expect(applyCommand(spec, { type: 'setName', name: 'Sign in' }).name).toBe('Sign in');
    expect(applyCommand(spec, { type: 'setName', name: 'Login' })).toBe(spec);
  });
});

describe('createSpec and nextNodeId', () => {
  it('creates an empty screen with the layout regions', () => {
    expect(createSpec({ name: 'mantine', version: '9.9.0' }, 'Login', 'sidebar').regions).toEqual({
      header: [],
      sidebar: [],
      main: [],
    });
  });

  it('gives the next counter id', () => {
    expect(nextNodeId(loginSpec())).toBe('n5');
    expect(nextNodeId(createSpec({ name: 'mantine', version: '9.9.0' }, 'Empty'))).toBe('n1');
  });
});
