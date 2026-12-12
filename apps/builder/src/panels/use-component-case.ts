import type { ComponentDef } from '@screen-builder/catalog';
import { componentLabel, findNode } from '@screen-builder/spec';
import { useState } from 'react';
import { useDesignSystem } from '../design-system-context.tsx';
import { describeTarget } from '../editor/describe.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { addCommand, insertTarget, whyNotHere } from '../editor/new-node.ts';

const OTHER = 'Other';

/** Components grouped by their Storybook category, categories in name order, uncategorized last. */
function groupByCategory(components: readonly ComponentDef[]): [string, ComponentDef[]][] {
  const byCategory = new Map<string, ComponentDef[]>();
  for (const component of components) {
    const category = component.category ?? OTHER;
    byCategory.set(category, [...(byCategory.get(category) ?? []), component]);
  }
  return [...byCategory].sort(([a], [b]) =>
    a === OTHER ? 1 : b === OTHER ? -1 : a.localeCompare(b),
  );
}

/**
 * What the component list shows and does: the search text, the groups that match it, why each component
 * can't be added where the next add lands, which component the selected node is, and the add action.
 */
export function useComponentCase() {
  const store = useEditorStore();
  const designSystem = useDesignSystem();
  const { catalog } = designSystem;
  const [query, setQuery] = useState('');
  const spec = useEditor((state) => state.spec);
  const selection = useEditor((state) => state.selection);
  const target = useEditor((state) =>
    describeTarget(state.spec, insertTarget(state.spec, catalog, state.selection)),
  );

  const selectedComponent =
    selection?.kind === 'node' ? findNode(spec, selection.id)?.node.component : undefined;
  const needle = query.trim().toLowerCase();
  const visible = groupByCategory(Object.values(catalog.components))
    .map(([category, components]): [string, ComponentDef[]] => [
      category,
      components.filter((component) =>
        componentLabel(component.name).toLowerCase().includes(needle),
      ),
    ])
    .filter(([, components]) => components.length > 0);

  const problemWith = (component: string) => whyNotHere(spec, catalog, selection, component);

  function add(component: string) {
    const { spec, selection, run } = store.getState();
    if (whyNotHere(spec, catalog, selection, component)) return;
    run(addCommand(spec, designSystem, selection, component));
  }

  return {
    designSystem: catalog.designSystem,
    count: Object.keys(catalog.components).length,
    query,
    setQuery,
    visible,
    target,
    selectedComponent,
    problemWith,
    add,
  };
}
