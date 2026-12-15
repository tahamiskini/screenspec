import { describe, expect, it } from 'vitest';
import { applyCommandChecked } from './apply-checked.ts';
import { applyCommand, type Command } from './commands.ts';
import { fixtureCatalog, loginSpec } from './testing/fixture-catalog.ts';
import { findNode } from './tree.ts';

const spec = loginSpec();

describe('applyCommandChecked', () => {
  it('applies like applyCommand when the command can apply', () => {
    const command: Command = { type: 'setProp', nodeId: 'n3', prop: 'variant', value: 'outline' };
    expect(applyCommandChecked(spec, command, fixtureCatalog)).toEqual({
      ok: true,
      value: applyCommand(spec, command),
    });
  });

  it.each<[string, Command, RegExp]>([
    [
      'setProp on an unknown node',
      { type: 'setProp', nodeId: 'zz', prop: 'a', value: 1 },
      /no node with id "zz"/,
    ],
    ['removeNode of an unknown node', { type: 'removeNode', nodeId: 'zz' }, /no node with id "zz"/],
    ['shiftNode of an unknown node', { type: 'shiftNode', nodeId: 'zz', delta: 1 }, /no node/],
    [
      'moveNode of an unknown node',
      { type: 'moveNode', nodeId: 'zz', to: { region: 'main' } },
      /no node/,
    ],
    [
      'moveNode to an unknown region',
      { type: 'moveNode', nodeId: 'n3', to: { region: 'nope' } },
      /no region "nope"/,
    ],
    [
      'moveNode into itself',
      { type: 'moveNode', nodeId: 'n2', to: { nodeId: 'n3', slot: 'children' } },
      /into itself/,
    ],
    [
      'addNode to an unknown region',
      { type: 'addNode', container: { region: 'nope' }, node: { component: 'Button' } },
      /no region "nope"/,
    ],
    [
      'addNode to an unknown node',
      {
        type: 'addNode',
        container: { nodeId: 'zz', slot: 'children' },
        node: { component: 'Button' },
      },
      /no node with id "zz"/,
    ],
    [
      'addNode to a slot the component lacks',
      { type: 'addNode', container: { nodeId: 'n2', slot: 'nope' }, node: { component: 'Button' } },
      /no slot "nope"/,
    ],
    [
      'addNode with a bad index',
      { type: 'addNode', container: { region: 'main' }, node: { component: 'Button' }, index: 5 },
      /Index 5 is out of range/,
    ],
    [
      'addNode with a negative index',
      { type: 'addNode', container: { region: 'main' }, node: { component: 'Button' }, index: -1 },
      /out of range/,
    ],
    [
      'addNode with a taken id',
      { type: 'addNode', container: { region: 'main' }, node: { id: 'n3', component: 'Button' } },
      /already used/,
    ],
    [
      'setSlotText on a slot the component lacks',
      { type: 'setSlotText', nodeId: 'n3', slot: 'nope', text: 'x' },
      /no slot "nope"/,
    ],
    [
      'setSlotItemText out of range',
      { type: 'setSlotItemText', nodeId: 'n3', slot: 'children', index: 4, text: 'x' },
      /no index 4/,
    ],
    [
      'removeSlotItem out of range',
      { type: 'removeSlotItem', nodeId: 'n3', slot: 'children', index: 4 },
      /no index 4/,
    ],
    ['setLayout to an unknown layout', { type: 'setLayout', layout: 'nope' }, /no layout "nope"/],
  ])('refuses %s', (_case, command, message) => {
    const applied = applyCommandChecked(spec, command, fixtureCatalog);
    expect(applied.ok ? undefined : applied.error).toMatch(message);
  });

  it('skips the slot check without a catalog', () => {
    const applied = applyCommandChecked(spec, {
      type: 'setSlotText',
      nodeId: 'n3',
      slot: 'whatever',
      text: 'x',
    });
    expect(applied.ok).toBe(true);
  });

  it('checks each step of a batch against the spec the earlier steps made', () => {
    const add: Command = {
      type: 'addNode',
      container: { region: 'main' },
      node: { id: 'n9', component: 'Button' },
    };
    const setText: Command = { type: 'setSlotText', nodeId: 'n9', slot: 'children', text: 'Hi' };
    const good = applyCommandChecked(
      spec,
      { type: 'batch', commands: [add, setText] },
      fixtureCatalog,
    );
    expect(good.ok && findNode(good.value, 'n9')?.node.slots).toEqual({ children: ['Hi'] });

    const bad = applyCommandChecked(
      spec,
      { type: 'batch', commands: [setText, add] },
      fixtureCatalog,
    );
    expect(bad.ok ? undefined : bad.error).toMatch(
      /step 0 of the batch \(setSlotText\): There is no node/,
    );
  });
});
