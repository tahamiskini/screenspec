import { Text, UnstyledButton } from '@mantine/core';
import { IconArrowDownRight, IconPlus } from '@tabler/icons-react';
import { createElement, useMemo } from 'react';
import { catalog, componentMap } from '../catalog.ts';
import { describeTarget } from '../editor/describe.ts';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { insertTarget, newNode, whyNotHere } from '../editor/new-node.ts';

/** The catalog's components, each in its own compartment with a live sample. */
export function ComponentCase() {
  const store = useEditorStore();
  const target = useEditor((state) =>
    describeTarget(state.spec, insertTarget(state.spec, catalog, state.selection)),
  );

  const spec = useEditor((state) => state.spec);
  const selection = useEditor((state) => state.selection);
  const problems = useMemo(
    () =>
      new Map(
        Object.keys(catalog.components).map((name) => [
          name,
          whyNotHere(spec, catalog, selection, name),
        ]),
      ),
    [spec, selection],
  );

  function add(component: string) {
    const { spec, selection, run } = store.getState();
    if (whyNotHere(spec, catalog, selection, component)) return;
    const node = newNode(spec, catalog, component);
    run({ type: 'addNode', node, ...insertTarget(spec, catalog, selection, component) });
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
          const problem = problems.get(component.name);
          return (
            <div
              key={component.name}
              className="compartment"
              data-unavailable={problem ? true : undefined}
              title={problem}
            >
              <span className="compartment-sample" aria-hidden inert>
                {entry?.preview === false ? (
                  // Parts only render inside their parent, so the sample is their name in code
                  <code className="compartment-symbol">{component.origin.symbol}</code>
                ) : (
                  entry &&
                  createElement(
                    entry.render,
                    { ...entry.preview?.props },
                    // Inputs take no children, so only components with a children slot get text
                    entry.preview?.text ?? (component.slots.children ? component.name : undefined),
                  )
                )}
              </span>
              {/* The button's hit area covers the whole compartment (see .compartment-add::after). */}
              <UnstyledButton
                className="compartment-add"
                onClick={() => add(component.name)}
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
