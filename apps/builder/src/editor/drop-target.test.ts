import { applyCommand, findNode, type Spec, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { catalog, emptySpec, mantine } from '../testing/mantine.ts';
import {
  type Dragged,
  type DropGeometry,
  type DropTarget,
  dropCommand,
  dropTarget,
  movedIndex,
  type Rect,
} from './drop-target.ts';
import { createEditorStore } from './editor-store.ts';
import { newNode } from './new-node.ts';

const rect = (left: number, top: number, width: number, height: number): Rect => ({
  left,
  top,
  width,
  height,
});

/** main: Card n1 (Button n2, Button n3 below it), Text n4. header is empty. */
function column(): { spec: Spec; geometry: DropGeometry } {
  const button = (id: string) => ({ id, component: 'Button', slots: { children: ['Go'] } });
  const spec: Spec = {
    ...emptySpec(),
    regions: {
      main: [
        { id: 'n1', component: 'Card', slots: { children: [button('n2'), button('n3')] } },
        { id: 'n4', component: 'Text', slots: { children: ['Hello'] } },
      ],
      header: [],
    },
  };
  return {
    spec,
    geometry: {
      regions: new Map([
        ['main', rect(0, 0, 400, 400)],
        ['header', rect(420, 0, 100, 400)],
      ]),
      nodes: new Map([
        ['n1', rect(10, 40, 380, 200)],
        ['n2', rect(20, 60, 100, 30)],
        ['n3', rect(20, 110, 100, 30)],
        ['n4', rect(10, 260, 380, 20)],
      ]),
    },
  };
}

const newButton: Dragged = { kind: 'new', component: 'Button' };

/** Compact view of a target: where it lands. */
function landing(target: DropTarget | undefined) {
  if (!target) return undefined;
  if (!target.valid) return { invalid: target.reason };
  const { container, index } = target;
  return 'region' in container
    ? { region: container.region, index }
    : { node: container.nodeId, slot: container.slot, index };
}

describe('dropTarget in a column', () => {
  const { spec, geometry } = column();
  const cases: [string, Dragged, { x: number; y: number }, unknown][] = [
    [
      'upper half of the first button',
      newButton,
      { x: 30, y: 65 },
      { node: 'n1', slot: 'children', index: 0 },
    ],
    [
      'lower half of the first button',
      newButton,
      { x: 30, y: 80 },
      { node: 'n1', slot: 'children', index: 1 },
    ],
    [
      'lower half of the last button',
      newButton,
      { x: 30, y: 135 },
      { node: 'n1', slot: 'children', index: 2 },
    ],
    [
      'card padding below its children',
      newButton,
      { x: 200, y: 200 },
      { node: 'n1', slot: 'children', index: 2 },
    ],
    ['upper half of the text', newButton, { x: 50, y: 262 }, { region: 'main', index: 1 }],
    ['lower half of the text', newButton, { x: 50, y: 278 }, { region: 'main', index: 2 }],
    ['the gap above the card', newButton, { x: 50, y: 20 }, { region: 'main', index: 0 }],
    ['an empty region', newButton, { x: 450, y: 100 }, { region: 'header', index: 0 }],
    ['outside every region', newButton, { x: 700, y: 100 }, undefined],
    [
      'a card over its own button (can not go inside itself)',
      { kind: 'move', nodeId: 'n1' },
      { x: 30, y: 65 },
      { region: 'main', index: 0 },
    ],
    [
      'a button over a sibling button',
      { kind: 'move', nodeId: 'n3' },
      { x: 30, y: 65 },
      { node: 'n1', slot: 'children', index: 0 },
    ],
    [
      'a table row over a card: no row fits in a card or a region',
      { kind: 'new', component: 'TableTr' },
      { x: 30, y: 65 },
      { invalid: 'TableTr must be placed directly inside TableThead or TableTbody.' },
    ],
    [
      'a card over text: text is no container, so beside it',
      { kind: 'new', component: 'Card' },
      { x: 50, y: 265 },
      { region: 'main', index: 1 },
    ],
  ];
  it.each(cases)('%s', (_name, dragged, point, expected) => {
    expect(landing(dropTarget(spec, catalog, dragged, point, geometry))).toEqual(expected);
  });

  it('puts the line between the neighbours, and none in an empty container', () => {
    const between = dropTarget(spec, catalog, newButton, { x: 30, y: 115 }, geometry);
    expect(between?.valid && between.line).toEqual(rect(20, 99, 100, 2));
    const empty = dropTarget(spec, catalog, newButton, { x: 450, y: 100 }, geometry);
    expect(empty?.valid && empty.line).toBeUndefined();
    expect(empty?.zone).toEqual(rect(420, 0, 100, 400));
  });
});

describe('dropTarget in a row', () => {
  const button = (id: string) => ({ id, component: 'Button', slots: { children: ['Go'] } });
  const spec: Spec = {
    ...emptySpec(),
    regions: {
      main: [{ id: 'n1', component: 'Card', slots: { children: [button('n2'), button('n3')] } }],
    },
  };
  const geometry: DropGeometry = {
    regions: new Map([['main', rect(0, 0, 400, 100)]]),
    nodes: new Map([
      ['n1', rect(10, 10, 380, 60)],
      ['n2', rect(20, 20, 100, 30)],
      ['n3', rect(140, 20, 100, 30)],
    ]),
  };
  const cases: [string, { x: number; y: number }, number][] = [
    ['left half of the first', { x: 40, y: 80 - 50 }, 0],
    ['right half of the first', { x: 100, y: 35 }, 1],
    ['left half of the second', { x: 150, y: 35 }, 1],
    ['right half of the second', { x: 230, y: 35 }, 2],
    ['past the end of the row', { x: 300, y: 35 }, 2],
  ];
  it.each(cases)('%s', (_name, point, index) => {
    expect(landing(dropTarget(spec, catalog, newButton, point, geometry))).toEqual({
      node: 'n1',
      slot: 'children',
      index,
    });
  });

  it('puts a vertical line in the gap between two side by side', () => {
    const target = dropTarget(spec, catalog, newButton, { x: 150, y: 35 }, geometry);
    expect(target?.valid && target.line).toEqual(rect(129, 20, 2, 30));
  });
});

describe('dropTarget with a single node', () => {
  const spec: Spec = {
    ...emptySpec(),
    regions: {
      main: [
        {
          id: 'n1',
          component: 'Card',
          slots: { children: [{ id: 'n2', component: 'Button', slots: { children: ['Go'] } }] },
        },
      ],
    },
  };
  const nodes = new Map([
    ['n1', rect(10, 10, 380, 60)],
    ['n2', rect(20, 20, 100, 30)],
  ]);
  const regions = new Map([['main', rect(0, 0, 400, 100)]]);
  const point = { x: 30, y: 45 };

  it.each([
    ['a column when the DOM says nothing', undefined, 1],
    ['a column when the DOM says so', 'y' as const, 1],
    ['a row when the DOM says so', 'x' as const, 0],
  ])('treats it as %s', (_name, flow, index) => {
    const flows = flow ? new Map([['n2', flow]]) : undefined;
    const target = dropTarget(spec, catalog, newButton, point, { nodes, regions, flows });
    expect(landing(target)).toEqual({ node: 'n1', slot: 'children', index });
  });
});

describe('dropTarget in a table', () => {
  // n1 Table › n2 Thead › n3 Tr › n4, n5 Th; n6 Tbody › n7 Tr › n8, n9 Td
  const spec = applyCommand(emptySpec(), {
    type: 'addNode',
    container: { region: 'main' },
    node: newNode(emptySpec(), mantine, 'Table'),
  });
  const geometry: DropGeometry = {
    regions: new Map([['main', rect(0, 0, 400, 300)]]),
    nodes: new Map([
      ['n1', rect(10, 10, 380, 100)],
      ['n2', rect(10, 10, 380, 30)],
      ['n3', rect(10, 10, 380, 30)],
      ['n4', rect(10, 10, 190, 30)],
      ['n5', rect(200, 10, 190, 30)],
      ['n6', rect(10, 40, 380, 30)],
      ['n7', rect(10, 40, 380, 30)],
      ['n8', rect(10, 40, 190, 30)],
      ['n9', rect(200, 40, 190, 30)],
    ]),
  };

  it('puts a row in the body, after its first row, when dropped on the lower half', () => {
    const target = dropTarget(
      spec,
      catalog,
      { kind: 'new', component: 'TableTr' },
      { x: 50, y: 66 },
      geometry,
    );
    expect(landing(target)).toEqual({ node: 'n6', slot: 'children', index: 1 });
  });

  it('puts a cell between the cells of a row', () => {
    const target = dropTarget(
      spec,
      catalog,
      { kind: 'new', component: 'TableTd' },
      { x: 250, y: 55 },
      geometry,
    );
    expect(landing(target)).toEqual({ node: 'n7', slot: 'children', index: 1 });
  });

  it('turns a row away from a cell, where only a cell fits, in favour of the body', () => {
    const target = dropTarget(
      spec,
      catalog,
      { kind: 'new', component: 'TableTr' },
      { x: 250, y: 55 },
      geometry,
    );
    expect(landing(target)).toEqual({ node: 'n6', slot: 'children', index: 1 });
  });

  it('refuses a button on the table itself, and puts it beside the table instead', () => {
    const target = dropTarget(spec, catalog, newButton, { x: 250, y: 100 }, geometry);
    expect(landing(target)).toEqual({ region: 'main', index: 1 });
  });
});

describe('dropCommand', () => {
  const { spec, geometry } = column();
  const valid = (dragged: Dragged, point: { x: number; y: number }) => {
    const target = dropTarget(spec, catalog, dragged, point, geometry);
    if (!target?.valid) throw new Error('expected a valid target');
    return dropCommand(spec, mantine, dragged, target);
  };

  it('adds a new component at the dropped place', () => {
    expect(valid(newButton, { x: 30, y: 80 })).toMatchObject({
      type: 'addNode',
      container: { nodeId: 'n1', slot: 'children' },
      index: 1,
      node: { component: 'Button' },
    });
  });

  it('moves a node, counting from the list without it when it moves later in the same container', () => {
    expect(valid({ kind: 'move', nodeId: 'n2' }, { x: 30, y: 135 })).toEqual({
      type: 'moveNode',
      nodeId: 'n2',
      to: { nodeId: 'n1', slot: 'children' },
      index: 1,
    });
  });

  it('moves a node to another container at the index shown', () => {
    expect(valid({ kind: 'move', nodeId: 'n4' }, { x: 30, y: 65 })).toEqual({
      type: 'moveNode',
      nodeId: 'n4',
      to: { nodeId: 'n1', slot: 'children' },
      index: 0,
    });
  });

  it.each([
    ['onto its own upper half', 'n2', { x: 30, y: 65 }],
    ['onto its own lower half', 'n2', { x: 30, y: 80 }],
    ['just before its next sibling', 'n2', { x: 30, y: 105 }],
  ])('does nothing for a node dropped %s', (_name, nodeId, point) => {
    expect(valid({ kind: 'move', nodeId }, point)).toBeUndefined();
  });

  it('applies to a spec that still validates', () => {
    const command = valid({ kind: 'move', nodeId: 'n4' }, { x: 30, y: 65 });
    expect(command && validate(applyCommand(spec, command), catalog)).toEqual([]);
  });
});

describe('movedIndex', () => {
  const main = { region: 'main' };
  it.each([
    ['later in the same container', main, 0, main, 3, 2],
    ['earlier in the same container', main, 2, main, 0, 0],
    ['the same place', main, 1, main, 1, 1],
    ['another container', main, 0, { region: 'header' }, 3, 3],
  ])('%s', (_name, from, fromIndex, to, index, expected) => {
    expect(movedIndex(from, fromIndex, to, index)).toBe(expected);
  });
});

describe('a drop in the editor store', () => {
  const table = () => {
    const store = createEditorStore(emptySpec(), { validate: (spec) => validate(spec, catalog) });
    store.getState().run({
      type: 'addNode',
      container: { region: 'main' },
      node: newNode(emptySpec(), mantine, 'Table'),
    });
    return store;
  };
  // n1 Table › n2 Thead › n3 Tr › n4, n5 Th; n6 Tbody › n7 Tr › n8, n9 Td
  const zone = rect(0, 0, 0, 0);

  it('adds a body cell and its header cell in one step, selects the cell, and undoes both at once', () => {
    const store = table();
    const before = store.getState().spec;
    const dragged: Dragged = { kind: 'new', component: 'TableTd' };
    const command = dropCommand(before, mantine, dragged, {
      valid: true,
      container: { nodeId: 'n7', slot: 'children' },
      index: 1,
      zone,
    });
    expect(command?.type).toBe('batch');

    const { run, undo } = store.getState();
    const steps = store.getState().past.length;
    if (command) run(command);
    const state = store.getState();
    expect(state.past.length).toBe(steps + 1);
    expect(state.issues).toEqual([]);
    expect(state.selection).toEqual({ kind: 'node', id: 'n10' });
    expect(JSON.stringify(state.spec).match(/"TableTh"/g)).toHaveLength(3);

    undo();
    expect(store.getState().spec).toBe(before);
  });

  it('moves a node in one step that one undo reverts', () => {
    const store = table();
    const before = store.getState().spec;
    const command = dropCommand(
      before,
      mantine,
      { kind: 'move', nodeId: 'n9' },
      { valid: true, container: { nodeId: 'n7', slot: 'children' }, index: 0, zone },
    );
    const steps = store.getState().past.length;
    if (command) store.getState().run(command);
    const cells = (id: string) =>
      (findNode(store.getState().spec, id)?.node.slots?.children ?? []).map((cell) =>
        typeof cell === 'string' ? cell : cell.id,
      );
    expect(cells('n7')).toEqual(['n9', 'n8']);
    expect(store.getState().past.length).toBe(steps + 1);

    store.getState().undo();
    expect(store.getState().spec).toBe(before);
    expect(cells('n7')).toEqual(['n8', 'n9']);
  });
});

describe('dropTarget into a stack', () => {
  /** main: Card n1 › Stack n2 (Button n3, Button n4 in a row), the stack inside a card. */
  function stackInCard(): { spec: Spec; geometry: DropGeometry } {
    const button = (id: string) => ({ id, component: 'Button', slots: { children: ['Go'] } });
    const spec: Spec = {
      ...emptySpec(),
      regions: {
        main: [
          {
            id: 'n1',
            component: 'Card',
            slots: {
              children: [
                {
                  id: 'n2',
                  component: '@stack',
                  props: { direction: 'row' },
                  slots: { children: [button('n3'), button('n4')] },
                },
              ],
            },
          },
        ],
        header: [],
      },
    };
    return {
      spec,
      geometry: {
        regions: new Map([['main', rect(0, 0, 400, 400)]]),
        nodes: new Map([
          ['n1', rect(10, 10, 380, 100)],
          ['n2', rect(20, 20, 360, 40)],
          ['n3', rect(20, 20, 60, 30)],
          ['n4', rect(100, 20, 60, 30)],
        ]),
      },
    };
  }

  it('drops a new component into the stack, at the position along its row', () => {
    const { spec, geometry } = stackInCard();
    expect(
      landing(dropTarget(spec, mantine.catalog, newButton, { x: 90, y: 30 }, geometry)),
    ).toEqual({
      node: 'n2',
      slot: 'children',
      index: 1,
    });
  });

  it('drops after the last item in the stack when the pointer is past it', () => {
    const { spec, geometry } = stackInCard();
    expect(
      landing(dropTarget(spec, mantine.catalog, newButton, { x: 300, y: 30 }, geometry)),
    ).toEqual({
      node: 'n2',
      slot: 'children',
      index: 2,
    });
  });

  it('moves a node out of the stack into the card around it', () => {
    const { spec, geometry } = stackInCard();
    const dragged: Dragged = { kind: 'move', nodeId: 'n3' };
    // Over the card but below the stack
    const target = dropTarget(spec, mantine.catalog, dragged, { x: 200, y: 90 }, geometry);
    expect(landing(target)).toEqual({ node: 'n1', slot: 'children', index: 1 });
    const spec2 = applyCommand(
      spec,
      dropCommand(spec, mantine, dragged, target as Extract<DropTarget, { valid: true }>) ?? {
        type: 'batch',
        commands: [],
      },
    );
    expect(findNode(spec2, 'n3')?.container).toEqual({ nodeId: 'n1', slot: 'children' });
    expect(validate(spec2, mantine.catalog)).toEqual([]);
  });

  it('refuses a component the card around the stack does not take, even through the stack', () => {
    const { spec, geometry } = stackInCard();
    const row: Dragged = { kind: 'new', component: 'TableTr' };
    const target = dropTarget(spec, mantine.catalog, row, { x: 90, y: 30 }, geometry);
    expect(target?.valid).toBe(false);
  });

  it('does not let a stack be dropped inside itself', () => {
    const { spec, geometry } = stackInCard();
    const target = dropTarget(
      spec,
      mantine.catalog,
      { kind: 'move', nodeId: 'n2' },
      { x: 90, y: 30 },
      geometry,
    );
    expect(landing(target)).toEqual({ node: 'n1', slot: 'children', index: 0 });
  });
});
