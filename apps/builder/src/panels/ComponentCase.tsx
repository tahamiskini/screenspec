import { UnstyledButton } from '@mantine/core';
import type { ComponentDef } from '@screen-builder/catalog';
import { IconArrowDownRight, IconPlus, IconSearch } from '@tabler/icons-react';
import { useId, useState } from 'react';
import { catalog } from '../catalog.ts';
import { describeTarget } from '../editor/describe.ts';
import { useComponentDrag } from '../editor/dnd.tsx';
import { useEditor, useEditorStore } from '../editor/EditorContext.tsx';
import { addCommand, insertTarget, whyNotHere } from '../editor/new-node.ts';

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

/**
 * Two letters per component for its list chip, distinct across `names`. A name that starts with another
 * component's name (TableTd, CardSection) is shortened to what follows it (Td, Se). Otherwise two words
 * give their initials (PasswordInput: PI) and one word its first two letters (Button: Bu). When a pair is
 * taken, the first letter is paired with the next unused letter of the word.
 */
export function monograms(names: readonly string[]): Map<string, string> {
  const used = new Set<string>();
  const result = new Map<string, string>();
  for (const name of names) {
    const parent = names
      .filter((other) => other !== name && name.startsWith(other))
      .sort((a, b) => a.length - b.length)[0];
    const base = parent ? name.slice(parent.length) : name;
    const words = base.match(/[A-Z][a-z0-9]*/g) ?? [base];
    const candidates: string[] = [];
    if (!parent && words.length >= 2) {
      candidates.push(`${words[0]?.charAt(0)}${words[1]?.charAt(0)}`);
    }
    const first = base.charAt(0).toUpperCase();
    for (const letter of base.slice(1)) {
      candidates.push(`${first}${letter.toLowerCase()}`);
    }
    candidates.push(first);
    const pick = candidates.find((candidate) => !used.has(candidate)) ?? first;
    used.add(pick);
    result.set(name, pick);
  }
  return result;
}

const MONOGRAMS = monograms(Object.keys(catalog.components));

const COUNT = Object.keys(catalog.components).length;

/** The catalog's components by category, as a compact list: click to add, drag to place. */
export function ComponentCase() {
  const store = useEditorStore();
  const [query, setQuery] = useState('');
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

  const needle = query.trim().toLowerCase();
  const visible = groups
    .map(([category, components]): [string, ComponentDef[]] => [
      category,
      components.filter((component) => component.name.toLowerCase().includes(needle)),
    ])
    .filter(([, components]) => components.length > 0);

  function add(component: string) {
    const { spec, selection, run } = store.getState();
    if (whyNotHere(spec, catalog, selection, component)) return;
    run(addCommand(spec, catalog, selection, component));
  }

  return (
    <div className="case">
      <header className="case-head">
        <h2 className="panel-title">Components</h2>
        <span className="panel-count">
          {catalog.designSystem.name} {catalog.designSystem.version} · {COUNT}
        </span>
      </header>
      <label className="case-search">
        <IconSearch size={14} stroke={1.75} aria-hidden />
        <input
          type="search"
          aria-label="Filter components"
          placeholder="Search components"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <div className="case-scroll">
        {visible.map(([category, components]) => (
          <section key={category} className="case-group" aria-label={category}>
            <h3 className="case-group-head">
              {category}
              <span>{components.length}</span>
            </h3>
            <div className="case-list">
              {components.map((component) => (
                <ComponentRow
                  key={component.name}
                  component={component}
                  problem={problems.get(component.name)}
                  onAdd={add}
                />
              ))}
            </div>
          </section>
        ))}
        {visible.length === 0 && <p className="case-empty">No component matches “{query}”.</p>}
      </div>
      <div className="adds-to">
        <h3 className="adds-to-title">Adds to</h3>
        <p>
          <IconArrowDownRight size={14} stroke={2} aria-hidden />
          {target}
        </p>
        <p className="adds-to-note">Or drag a component to place it anywhere.</p>
      </div>
    </div>
  );
}

/**
 * One component in the list: a button that adds it where a click goes. Dragging the row drops it where
 * the pointer lets go.
 */
function ComponentRow({
  component,
  problem,
  onAdd,
}: {
  component: ComponentDef;
  problem: string | undefined;
  onAdd: (component: string) => void;
}) {
  const drag = useComponentDrag(component.name);
  const reasonId = useId();
  return (
    <div
      ref={drag.setNodeRef}
      className="component-row"
      data-unavailable={problem ? true : undefined}
      data-dragging={drag.dragging || undefined}
      title={problem}
      {...drag.bodyProps}
    >
      <UnstyledButton
        className="component-add"
        onClick={() => onAdd(component.name)}
        aria-label={`Add ${component.name}`}
        // Still focusable, so keyboard users can reach it and hear why it can't be added here
        aria-disabled={problem ? true : undefined}
        aria-describedby={problem ? reasonId : undefined}
      >
        <span className="monogram" aria-hidden>
          {MONOGRAMS.get(component.name)}
        </span>
        <span className="component-name">{component.name}</span>
        <IconPlus size={14} stroke={2} className="component-plus" aria-hidden />
      </UnstyledButton>
      {problem && (
        <p className="component-reason" id={reasonId}>
          {problem}
        </p>
      )}
    </div>
  );
}
