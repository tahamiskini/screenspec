import { describe, expect, it } from 'vitest';
import { catalog, emptySpec, mantine } from '../testing/mantine.ts';
import { describeTarget, regionOf } from './describe.ts';
import { createEditorStore } from './editor-store.ts';
import { insertTarget, newNode } from './new-node.ts';

function buildLogin() {
  const store = createEditorStore(emptySpec('Login'));
  const add = (component: string) => {
    const { spec, selection, run } = store.getState();
    const node = newNode(spec, mantine, component);
    run({ type: 'addNode', node, ...insertTarget(spec, catalog, selection) });
    return node.id ?? '';
  };
  const card = add('Card');
  const button = add('Button');
  return { store, card, button };
}

describe('describeTarget and regionOf', () => {
  it('says where a clicked component will go', () => {
    const { store, card, button } = buildLogin();
    const target = (selection: Parameters<typeof insertTarget>[2]) =>
      describeTarget(
        store.getState().spec,
        insertTarget(store.getState().spec, catalog, selection),
      );
    expect(target(null)).toBe('End of region main');
    expect(target({ kind: 'node', id: card })).toBe(`End of Card ${card}`);
    expect(target({ kind: 'node', id: button })).toBe(`After Button ${button}`);
    expect(target({ kind: 'region', name: 'header' })).toBe('End of region header');
  });

  it('finds the region of a nested node', () => {
    const { store, button } = buildLogin();
    expect(regionOf(store.getState().spec, button)).toBe('main');
    expect(regionOf(store.getState().spec, 'missing')).toBeUndefined();
  });
});
