import { applyCommand, findNode, type Spec, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { catalog, emptySpec, mantine } from '../testing/mantine.ts';
import type { Selection } from './editor-store.ts';
import { addCommand, insertTarget, newNode, whyNotAt, whyNotHere } from './new-node.ts';

/** Adds a component where a click would, and returns the new spec and the node's id. */
function add(spec: Spec, component: string, selection: Selection = null) {
  const node = newNode(spec, mantine, component);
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
    expect(newNode(emptySpec(), mantine, 'TextInput')).toMatchObject({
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

describe('addCommand', () => {
  // n1 Table › n2 Thead › n3 Tr › n4, n5 Th; n6 Tbody › n7 Tr › n8, n9 Td
  const table = add(emptySpec(), 'Table').spec;
  const widths = (spec: Spec, row: string) =>
    (findNode(spec, row)?.node.slots?.children ?? []).length;

  const cases: {
    name: string;
    selection: Selection;
    component: string;
    bodyRow: number;
    head: number;
  }[] = [
    {
      name: 'a cell that widens its row adds a header cell',
      selection: select('n9'),
      component: 'TableTd',
      bodyRow: 3,
      head: 3,
    },
    {
      name: 'a header cell adds nothing',
      selection: select('n5'),
      component: 'TableTh',
      bodyRow: 2,
      head: 3,
    },
    {
      name: 'a cell in a new row of equal width adds nothing',
      selection: select('n6'),
      component: 'TableTr',
      bodyRow: 2,
      head: 2,
    },
  ];

  it.each(cases)('$name', ({ selection, component, bodyRow, head }) => {
    const command = addCommand(table, mantine, selection, component);
    const next = applyCommand(table, command);
    expect(widths(next, 'n7')).toBe(component === 'TableTh' ? 2 : bodyRow);
    expect(widths(next, 'n3')).toBe(head);
    expect(validate(next, catalog)).toEqual([]);
  });

  it('adds the header cell at the same column as a cell inserted in the middle', () => {
    const ids = (spec: Spec, row: string) =>
      (findNode(spec, row)?.node.slots?.children ?? []).map((item) =>
        typeof item === 'string' ? item : item.id,
      );
    const next = applyCommand(table, addCommand(table, mantine, select('n8'), 'TableTd'));
    expect(ids(next, 'n7')).toEqual(['n8', 'n10', 'n9']);
    expect(ids(next, 'n3')).toEqual(['n4', 'n11', 'n5']);
  });

  it('does not add a header cell while the row still fits the header', () => {
    const wide = applyCommand(table, addCommand(table, mantine, select('n9'), 'TableTd'));
    // Remove the new body cell: the header stays, and adding again fills it, not a fourth column
    const trimmed = applyCommand(wide, { type: 'removeNode', nodeId: 'n10' });
    expect(widths(trimmed, 'n3')).toBe(3);
    const again = applyCommand(trimmed, addCommand(trimmed, mantine, select('n9'), 'TableTd'));
    expect(widths(again, 'n3')).toBe(3);
  });

  it('is a single addNode for components without a header counterpart', () => {
    expect(addCommand(table, mantine, null, 'Button').type).toBe('addNode');
  });
});

describe('@stack', () => {
  /** Like `add`, with the catalog that has `@stack`. */
  const addStacked = (spec: Spec, component: string, selection: Selection = null) => {
    const node = newNode(spec, mantine, component);
    const target = insertTarget(spec, mantine.catalog, selection, component);
    return { spec: applyCommand(spec, { type: 'addNode', node, ...target }), id: node.id ?? '' };
  };
  const stacked = () => {
    const first = addStacked(emptySpec(), 'Card');
    const second = addStacked(first.spec, '@stack', select(first.id));
    return { ...second, card: first.id };
  };

  it('is added like a component, with its props visible, and is valid', () => {
    const { spec, id } = addStacked(emptySpec(), '@stack');
    expect(findNode(spec, id)?.node).toMatchObject({
      component: '@stack',
      props: { direction: 'column', gap: 'md', align: 'stretch' },
    });
    expect(validate(spec, mantine.catalog)).toEqual([]);
  });

  it('takes what is added next when it is selected, instead of the next one going after it', () => {
    const { spec, id } = stacked();
    const button = addStacked(spec, 'Button', select(id));
    expect(findNode(button.spec, button.id)?.container).toEqual({ nodeId: id, slot: 'children' });
    expect(validate(button.spec, mantine.catalog)).toEqual([]);
  });

  it('is judged by the component around it: a table row does not fit in a stack in a card', () => {
    const { spec, id } = stacked();
    expect(whyNotHere(spec, mantine.catalog, select(id), 'TableTr')).toMatch(
      /TableTr must be placed directly inside/,
    );
    expect(whyNotHere(spec, mantine.catalog, select(id), 'Button')).toBeUndefined();
  });

  it('does not fit where the slot lists what it accepts, such as a table', () => {
    const table = add(emptySpec(), 'Table').spec;
    expect(
      whyNotAt(table, mantine.catalog, { container: { nodeId: 'n1', slot: 'children' } }, '@stack'),
    ).toMatch(/Table\.children can't contain @stack/);
  });
});
