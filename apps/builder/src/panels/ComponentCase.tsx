import { Text, UnstyledButton } from '@mantine/core';
import { IconArrowDownRight, IconPlus } from '@tabler/icons-react';
import { createElement } from 'react';
import { catalog, componentMap } from '../catalog.ts';
import { describeTarget } from '../editor/describe.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { insertTarget, newNode } from '../editor/new-node.ts';

/** The catalog's components, each in its own compartment with a live sample. */
export function ComponentCase() {
  const store = useEditorStore();
  const target = useEditor((state) =>
    describeTarget(state.spec, insertTarget(state.spec, catalog, state.selection)),
  );

  function add(component: string) {
    const { spec, selection, run } = store.getState();
    const node = newNode(spec, catalog, component);
    run({ type: 'addNode', node, ...insertTarget(spec, catalog, selection) });
  }

  return (
    <div className="case">
      <header className="panel-head">
        <h2 className="caps">Components</h2>
        <Text size="xs" c="ink.6">
          {catalog.designSystem.name} {catalog.designSystem.version}
        </Text>
      </header>
      <div className="case-grid">
        {Object.values(catalog.components).map((component) => {
          const entry = componentMap.components[component.name];
          return (
            <div key={component.name} className="compartment">
              <span className="compartment-sample" aria-hidden inert>
                {entry &&
                  createElement(
                    entry.render,
                    { ...entry.preview?.props },
                    entry.preview?.text ?? component.name,
                  )}
              </span>
              {/* The button's hit area covers the whole compartment (see .compartment-add::after). */}
              <UnstyledButton
                className="compartment-add"
                onClick={() => add(component.name)}
                aria-label={`Add ${component.name}`}
              >
                {component.name}
                <IconPlus size={14} stroke={2} className="compartment-plus" />
              </UnstyledButton>
            </div>
          );
        })}
      </div>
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
