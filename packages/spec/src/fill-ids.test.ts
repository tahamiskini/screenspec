import { describe, expect, it } from 'vitest';
import type { Command } from './commands.ts';
import { fillNodeIds } from './fill-ids.ts';
import { loginSpec } from './testing/fixture-catalog.ts';

describe('fillNodeIds', () => {
  it('gives nodes without an id the next free n<number>, nested children included', () => {
    const commands: Command[] = [
      {
        type: 'addNode',
        container: { region: 'main' },
        node: {
          component: 'Card',
          slots: {
            children: ['text', { component: 'Button' }, { id: 'keep', component: 'Button' }],
          },
        },
      },
      { type: 'addNode', container: { region: 'main' }, node: { component: 'Button' } },
    ];
    const { commands: filled, createdIds } = fillNodeIds(loginSpec(), commands);
    expect(createdIds).toEqual(['n5', 'n6', 'n7']);
    expect(filled[0]).toMatchObject({
      node: { id: 'n5', slots: { children: ['text', { id: 'n6' }, { id: 'keep' }] } },
    });
    expect(filled[1]).toMatchObject({ node: { id: 'n7' } });
  });

  it('never reuses an id written in the commands, also inside a batch', () => {
    const commands: Command[] = [
      {
        type: 'batch',
        commands: [
          {
            type: 'addNode',
            container: { region: 'main' },
            node: { id: 'n5', component: 'Button' },
          },
          { type: 'addNode', container: { region: 'main' }, node: { component: 'Button' } },
        ],
      },
    ];
    expect(fillNodeIds(loginSpec(), commands).createdIds).toEqual(['n6']);
  });

  it('leaves other commands and the spec alone', () => {
    const commands: Command[] = [{ type: 'removeNode', nodeId: 'n3' }];
    expect(fillNodeIds(loginSpec(), commands)).toEqual({ commands, createdIds: [] });
  });
});
