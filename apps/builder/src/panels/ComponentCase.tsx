import { Text, UnstyledButton } from '@mantine/core';
import type { ComponentDef } from '@screen-builder/catalog';
import { IconArrowDownRight, IconPlus } from '@tabler/icons-react';
import { catalog } from '../catalog.ts';
import { describeTarget } from '../editor/describe.ts';
import { useComponentDrag } from '../editor/dnd.tsx';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { addCommand, insertTarget, whyNotHere } from '../editor/new-node.ts';
import { ComponentSample } from './ComponentSample.tsx';

const OTHER = 'Other';

/** Components grouped by their Storybook category, categories in name order, uncategorized last. */
const groups = groupByCategory(Object.values(catalog.components));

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

/** The catalog's components by category, each in its own compartment with a live sample. */
export function ComponentCase() {
  const store = useEditorStore();
  const target = useEditor((state) =>
    describeTarget(state.spec, insertTarget(state.spec, catalog, state.selection)),
  );

  const spec = useEditor((state) => state.spec);
  const selection = useEditor((state) => state.selection);
  const problems = new Map(
    Object.keys(catalog.components).map((name) => [
      name,
      whyNotHere(spec, catalog, selection, name),
    ]),
  );

  function add(component: string) {
    const { spec, selection, run } = store.getState();
    if (whyNotHere(spec, catalog, selection, component)) return;
    run(addCommand(spec, catalog, selection, component));
  }

  return (
    <div className="case">
      <header className="panel-head">
        <h2 className="caps">Components</h2>
        <Text size="xs" c="ink.6">
          {catalog.designSystem.name} {catalog.designSystem.version}
        </Text>
      </header>
      {groups.map(([category, components]) => (
        <section key={category} className="case-group" aria-label={category}>
          <h3 className="caps case-group-head">{category}</h3>
          <div className="case-grid">
            {components.map((component) => (
              <Compartment
                key={component.name}
                component={component}
                problem={problems.get(component.name)}
                onAdd={add}
              />
            ))}
          </div>
        </section>
      ))}
      <div className="adds-to">
        <h3 className="caps">Adds to</h3>
        <p>
          <IconArrowDownRight size={14} stroke={2} aria-hidden />
          {target}
        </p>
      </div>
    </div>
  );
}

/**
 * One component in the list: a sample, with a button that adds it where a click goes. Dragging the
 * compartment drops it where the pointer lets go.
 */
function Compartment({
  component,
  problem,
  onAdd,
}: {
  component: ComponentDef;
  problem: string | undefined;
  onAdd: (component: string) => void;
}) {
  const drag = useComponentDrag(component.name);
  return (
    <div
      ref={drag.setNodeRef}
      className="compartment"
      data-unavailable={problem ? true : undefined}
      data-dragging={drag.dragging || undefined}
      title={problem}
      {...drag.bodyProps}
    >
      <span className="compartment-sample" aria-hidden inert>
        <ComponentSample component={component} />
      </span>
      {/* The button's hit area covers the whole compartment (see .compartment-add::after). */}
      <UnstyledButton
        className="compartment-add"
        onClick={() => onAdd(component.name)}
        aria-label={`Add ${component.name}`}
        // Still focusable, so keyboard users can reach it and hear why it can't be added here
        aria-disabled={problem ? true : undefined}
        aria-description={problem}
      >
        {component.name}
        <IconPlus size={14} stroke={2} className="compartment-plus" />
      </UnstyledButton>
    </div>
  );
}
