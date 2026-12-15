import { findNode, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { catalog, emptySpec, mantine } from '../testing/mantine.ts';
import { createEditorStore, isDirty, MERGE_WINDOW_MS } from './editor-store.ts';
import { addCommand, insertTarget, newNode } from './new-node.ts';

function setup() {
  let time = 0;
  const store = createEditorStore(emptySpec('Login'), {
    now: () => time,
    validate: (spec) => validate(spec, catalog),
  });
  const tick = (ms: number) => {
    time += ms;
  };
  const add = (component: string) => {
    const { spec, selection } = store.getState();
    const node = newNode(spec, mantine, component);
    store.getState().run({ type: 'addNode', node, ...insertTarget(spec, catalog, selection) });
    return node.id ?? '';
  };
  const text = (id: string) => findNode(store.getState().spec, id)?.node.slots?.children;
  return { store, tick, add, text };
}

describe('editor store', () => {
  it('keeps issues and per-node counts in step with the spec, through undo', () => {
    const { store, add } = setup();
    const id = add('Button');
    store.getState().run({ type: 'setProp', nodeId: id, prop: 'variant', value: 'filed' });
    expect(store.getState().issues).toHaveLength(1);
    expect(store.getState().issueCounts.get(id)).toBe(1);
    store.getState().undo();
    expect(store.getState().issueCounts.get(id)).toBeUndefined();
  });

  it('adds a component, selects it, and starts it from its first example', () => {
    const { store, add, text } = setup();
    const id = add('Button');
    expect(store.getState().selection).toEqual({ kind: 'node', id: 'n1' });
    expect(text(id)).toEqual(['Continue']);
    expect(findNode(store.getState().spec, id)?.node.props).toEqual({ variant: 'filled' });
    expect(store.getState().spec.regions.main).toHaveLength(1);
  });

  it('adds inside a selected card, and after a selected button', () => {
    const { store, add } = setup();
    const card = add('Card');
    const first = add('Button');
    expect(findNode(store.getState().spec, first)?.container).toEqual({
      nodeId: card,
      slot: 'children',
    });
    store.getState().select({ kind: 'node', id: first });
    const title = add('Title');
    const found = findNode(store.getState().spec, title);
    expect(found?.container).toEqual({ nodeId: card, slot: 'children' });
    expect(found?.index).toBe(1);
  });

  it('adds to a selected region', () => {
    const { store, add } = setup();
    store.getState().select({ kind: 'region', name: 'header' });
    add('Title');
    expect(store.getState().spec.regions.header).toHaveLength(1);
  });

  it('merges quick typing in one field into one undo step', () => {
    const { store, add, tick, text } = setup();
    const id = add('Button');
    for (const value of ['S', 'Sa', 'Sav', 'Save']) {
      tick(100);
      store.getState().run({ type: 'setSlotText', nodeId: id, slot: 'children', text: value });
    }
    expect(text(id)).toEqual(['Save']);
    store.getState().undo();
    expect(text(id)).toEqual(['Continue']);
    store.getState().redo();
    expect(text(id)).toEqual(['Save']);
  });

  it('merges quick typing into one text item of a slot, and undoes it', () => {
    const { store, add, tick, text } = setup();
    const id = add('Button');
    for (const value of ['S', 'Sa', 'Sav']) {
      tick(100);
      store
        .getState()
        .run({ type: 'setSlotItemText', nodeId: id, slot: 'children', index: 0, text: value });
    }
    expect(text(id)).toEqual(['Sav']);
    store.getState().undo();
    expect(text(id)).toEqual(['Continue']);
  });

  it('does not merge after a pause or in another field', () => {
    const { store, add, tick, text } = setup();
    const id = add('Button');
    store.getState().run({ type: 'setSlotText', nodeId: id, slot: 'children', text: 'A' });
    tick(MERGE_WINDOW_MS + 1);
    store.getState().run({ type: 'setSlotText', nodeId: id, slot: 'children', text: 'AB' });
    store.getState().run({ type: 'setProp', nodeId: id, prop: 'variant', value: 'light' });
    store.getState().undo();
    expect(text(id)).toEqual(['AB']);
    store.getState().undo();
    expect(text(id)).toEqual(['A']);
  });

  it('ignores commands that change nothing, so they leave no undo step', () => {
    const { store } = setup();
    store.getState().run({ type: 'removeNode', nodeId: 'missing' });
    expect(store.getState().past).toEqual([]);
  });

  it('clears the selection when the selected node is removed, and redo after a new edit', () => {
    const { store, add } = setup();
    const id = add('Button');
    add('Title');
    store.getState().undo();
    store.getState().select({ kind: 'node', id });
    store.getState().run({ type: 'removeNode', nodeId: id });
    expect(store.getState().selection).toBeNull();
    expect(store.getState().future).toEqual([]);
  });

  it('undoes a table cell and its new header cell in one step, and keeps the cell selected', () => {
    const { store, add } = setup();
    add('Table');
    const before = store.getState().spec;
    // n8, n9 are the body cells; adding after n9 widens the row past the two header cells
    store.getState().select({ kind: 'node', id: 'n9' });
    const { spec, selection } = store.getState();
    store.getState().run(addCommand(spec, mantine, selection, 'TableTd'));

    expect(findNode(store.getState().spec, 'n10')?.node.component).toBe('TableTd');
    expect(findNode(store.getState().spec, 'n11')?.node.component).toBe('TableTh');
    expect(store.getState().selection).toEqual({ kind: 'node', id: 'n10' });

    store.getState().undo();
    expect(store.getState().spec).toBe(before);
  });

  it('tracks unsaved changes', () => {
    const { store, add } = setup();
    expect(isDirty(store.getState())).toBe(false);
    add('Button');
    expect(isDirty(store.getState())).toBe(true);
    store.getState().markSaved('login', 'v1');
    expect(isDirty(store.getState())).toBe(false);
    add('Title');
    expect(isDirty(store.getState())).toBe(true);
    store.getState().undo();
    expect(isDirty(store.getState())).toBe(false);
  });
});
