import { applyCommand, findNode, type Spec, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { catalog, emptySpec } from '../catalog.ts';
import type { Selection } from './editor-store.ts';
import { insertTarget, newNode, whyNotHere } from './new-node.ts';

/** Adds a component where a click would, and returns the new spec and the node's id. */
function add(spec: Spec, component: string, selection: Selection = null) {
  const node = newNode(spec, catalog, component);
  const next = applyCommand(spec, {
    type: 'addNode',
    node,
    ...insertTarget(spec, catalog, selection, component),
  });
  return { spec: next, id: node.id ?? '' };
}

const select = (id: string): Selection => ({ kind: 'node', id });

describe('newNode', () => {
  it('starts a table with a head row and a body row, with ids in reading order', () => {
    const { spec, id } = add(emptySpec(), 'Table');
    expect(id).toBe('n1');
    expect(validate(spec, catalog)).toEqual([]);
    const table = findNode(spec, id)?.node;
    expect(
      table?.slots?.children?.map((item) => typeof item !== 'string' && item.component),
    ).toEqual(['TableThead', 'TableTbody']);
    expect(findNode(spec, 'n2')?.node.component).toBe('TableThead');
    expect(findNode(spec, 'n4')?.node).toMatchObject({
      component: 'TableTh',
      slots: { children: ['Column'] },
    });
  });

  it('starts other components from their first example', () => {
    expect(newNode(emptySpec(), catalog, 'TextInput')).toMatchObject({
      props: { placeholder: 'you@example.com' },
      slots: { label: ['Email'] },
    });
  });
});

describe('insertTarget and whyNotHere', () => {
  const table = add(emptySpec(), 'Table').spec;
  // n1 Table › n2 Thead › n3 Tr › n4, n5 Th; n6 Tbody › n7 Tr › n8, n9 Td

  it('adds a cell after a selected cell, and other components inside it', () => {
    expect(insertTarget(table, catalog, select('n8'), 'TableTd')).toEqual({
      container: { nodeId: 'n7', slot: 'children' },
      index: 1,
    });
    expect(insertTarget(table, catalog, select('n8'), 'Badge')).toEqual({
      container: { nodeId: 'n8', slot: 'children' },
    });
  });

  it('adds a row inside a selected body, and after a selected row', () => {
    expect(insertTarget(table, catalog, select('n6'), 'TableTr').container).toEqual({
      nodeId: 'n6',
      slot: 'children',
    });
    expect(insertTarget(table, catalog, select('n7'), 'TableTr')).toEqual({
      container: { nodeId: 'n6', slot: 'children' },
      index: 1,
    });
  });

  it.each([
    [
      'a row in a region',
      'TableTr',
      null,
      'TableTr must be placed directly inside TableThead or TableTbody.',
    ],
    [
      'a button directly in a row',
      'Button',
      select('n7'),
      "TableTr.children can't contain Button.",
    ],
    [
      'a card section outside a card',
      'CardSection',
      null,
      'CardSection must be placed directly inside Card.',
    ],
  ] as const)('explains why %s does not fit', (_case, component, selection, reason) => {
    expect(whyNotHere(table, catalog, selection, component)).toBe(reason);
  });

  it('finds no problem where a component fits', () => {
    expect(whyNotHere(table, catalog, select('n8'), 'Badge')).toBeUndefined();
    expect(whyNotHere(table, catalog, null, 'Card')).toBeUndefined();
  });
});
