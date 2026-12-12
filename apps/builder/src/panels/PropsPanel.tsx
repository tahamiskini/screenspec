import { ActionIcon, Kbd, Stack, TextInput, Tooltip } from '@mantine/core';
import type { PropDef, PropDefault } from '@screen-builder/catalog';
import { findNode, type PropValue, type SpecIssue } from '@screen-builder/spec';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { memo } from 'react';
import { catalog } from '../catalog.ts';
import { describeContainer } from '../editor/describe.ts';
import { useEditor, useIssues } from '../editor/EditorContext.tsx';
import { MOD_KEY } from '../editor/keys.ts';
import { fieldClassNames } from './chrome.ts';
import { controlFor } from './prop-controls.tsx';

/** Settings and text of the selected node, generated from the catalog. */
export function PropsPanel() {
  const selection = useEditor((state) => state.selection);
  if (selection?.kind === 'region') {
    return <RegionPanel name={selection.name} />;
  }
  if (selection?.kind !== 'node') {
    return <ScreenPanel />;
  }
  return <NodePanel key={selection.id} id={selection.id} />;
}

/** Shown when nothing is selected: the screen's own settings and how to start. */
function ScreenPanel() {
  const name = useEditor((state) => state.spec.name);
  const run = useEditor((state) => state.run);
  return (
    <div className="props">
      <header className="props-head">
        <h2 className="props-title">Screen</h2>
        <p className="props-sub">Nothing selected</p>
      </header>
      <section className="props-section">
        <TextInput
          size="xs"
          classNames={fieldClassNames}
          label="Title"
          description="Shown in the screen list and to agents reading it"
          value={name}
          onChange={(event) => run({ type: 'setName', name: event.currentTarget.value })}
        />
      </section>
      <section className="props-section">
        <h3 className="section-title">How it works</h3>
        <ol className="steps">
          <li>Click a region or a component on the canvas.</li>
          <li>Pick a component on the left. It goes where “Adds to” says.</li>
          <li>Edit its text and props here, then Save.</li>
        </ol>
        <p className="shortcuts">
          <Kbd size="xs">{MOD_KEY}</Kbd> <Kbd size="xs">Z</Kbd> undo · <Kbd size="xs">Del</Kbd>{' '}
          remove · <Kbd size="xs">Esc</Kbd> deselect
        </p>
      </section>
    </div>
  );
}

function RegionPanel({ name }: { name: string }) {
  const count = useEditor((state) => state.spec.regions[name]?.length ?? 0);
  return (
    <div className="props">
      <header className="props-head">
        <h2 className="props-title">Region {name}</h2>
        <p className="props-sub">
          {count === 0 ? 'Empty' : `${count} item${count === 1 ? '' : 's'}`} · part of the layout
        </p>
      </header>
      <section className="props-section">
        <p className="props-note">
          Pick a component on the left to add it at the end of this region. Change the layout in the
          toolbar to get other regions.
        </p>
      </section>
    </div>
  );
}

function NodePanel({ id }: { id: string }) {
  const node = useEditor((state) => findNode(state.spec, id)?.node);
  const where = useEditor((state) => {
    const container = findNode(state.spec, id)?.container;
    return container ? describeContainer(state.spec, container) : '';
  });
  const run = useEditor((state) => state.run);
  const issues = useIssues().filter((issue) => issue.nodeId === id);
  const def = node ? catalog.components[node.component] : undefined;
  if (!node) {
    return null;
  }
  if (!def) {
    return <UnknownNodePanel id={id} component={node.component} issues={issues} />;
  }

  const textSlots = Object.entries(def.slots).filter(([, slot]) => slot.accepts === 'text');
  const props = Object.entries(def.props);
  // Props with an issue come first, so the fix is in view without scrolling.
  const editable = props
    .filter(([, prop]) => prop.type.kind !== 'opaque')
    .sort(([a], [b]) => Number(!issueFor(issues, a)) - Number(!issueFor(issues, b)));
  const inCode = props.filter(([, prop]) => prop.type.kind === 'opaque');

  return (
    <div className="props">
      <header className="props-head props-head-node">
        <div>
          <h2 className="props-title">{def.name}</h2>
          <p className="props-sub">
            {id} · in {where}
          </p>
        </div>
        <div className="props-actions">
          <Tooltip label="Move up" openDelay={300}>
            <ActionIcon
              variant="default"
              className="icon-btn"
              aria-label="Move up"
              onClick={() => run({ type: 'shiftNode', nodeId: id, delta: -1 })}
            >
              <IconArrowUp size={16} stroke={1.75} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Move down" openDelay={300}>
            <ActionIcon
              variant="default"
              className="icon-btn"
              aria-label="Move down"
              onClick={() => run({ type: 'shiftNode', nodeId: id, delta: 1 })}
            >
              <IconArrowDown size={16} stroke={1.75} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Remove (Del)" openDelay={300}>
            <ActionIcon
              variant="default"
              className="icon-btn icon-btn-danger"
              aria-label="Remove"
              onClick={() => run({ type: 'removeNode', nodeId: id })}
            >
              <IconTrash size={16} stroke={1.75} />
            </ActionIcon>
          </Tooltip>
        </div>
      </header>

      {textSlots.length > 0 && (
        <section className="props-section">
          <h3 className="section-title">Content</h3>
          <Stack gap="sm">
            {textSlots.map(([slot]) => {
              const items = node.slots?.[slot] ?? [];
              const text = items.every((item) => typeof item === 'string')
                ? items.join('')
                : undefined;
              return (
                <TextInput
                  key={slot}
                  size="xs"
                  classNames={fieldClassNames}
                  label={slot === 'children' ? 'Text' : slot}
                  disabled={text === undefined}
                  value={text ?? ''}
                  onChange={(event) =>
                    run({ type: 'setSlotText', nodeId: id, slot, text: event.currentTarget.value })
                  }
                />
              );
            })}
          </Stack>
        </section>
      )}

      <section className="props-section">
        <h3 className="section-title">Props</h3>
        <Stack gap="md">
          {editable.map(([name, prop]) => (
            <PropField
              key={name}
              nodeId={id}
              name={name}
              prop={prop}
              value={node.props?.[name]}
              error={issueFor(issues, name)}
            />
          ))}
        </Stack>
      </section>

      {inCode.length > 0 && (
        <section className="props-section">
          <h3 className="section-title">Set in code</h3>
          <ul className="in-code">
            {inCode.map(([name, prop]) => (
              <li key={name}>
                <code>{name}</code>
                <span>{prop.type.kind === 'opaque' ? reasonText(prop.type.reason) : ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A node whose component is not in the catalog: say so, and offer the fix or removal. */
function UnknownNodePanel({
  id,
  component,
  issues,
}: {
  id: string;
  component: string;
  issues: readonly SpecIssue[];
}) {
  const run = useEditor((state) => state.run);
  const suggestion = issues.find((issue) => issue.code === 'unknown_component')?.suggestion;
  return (
    <div className="props">
      <header className="props-head props-head-node">
        <div>
          <h2 className="props-title">{component}</h2>
          <p className="props-sub">{id} · not in the catalog</p>
        </div>
        <div className="props-actions">
          <Tooltip label="Remove (Del)" openDelay={300}>
            <ActionIcon
              variant="default"
              className="icon-btn icon-btn-danger"
              aria-label="Remove"
              onClick={() => run({ type: 'removeNode', nodeId: id })}
            >
              <IconTrash size={16} stroke={1.75} />
            </ActionIcon>
          </Tooltip>
        </div>
      </header>
      <section className="props-section">
        <p className="props-note">
          “{component}” is not a {catalog.designSystem.name} component, so it can’t be shown or
          edited.
          {suggestion && ` ${suggestion.charAt(0).toUpperCase()}${suggestion.slice(1)}`} Remove it
          and add the right one from the left.
        </p>
      </section>
    </div>
  );
}

// Typing in one field changes only that field's props, so the other fields skip re-rendering.
const PropField = memo(function PropField({
  nodeId,
  name,
  prop,
  value,
  error,
}: {
  nodeId: string;
  name: string;
  prop: PropDef;
  value: PropValue | undefined;
  error: string | undefined;
}) {
  const run = useEditor((state) => state.run);
  const Control = controlFor(prop.type);
  return (
    <Control
      label={name}
      type={prop.type}
      value={value}
      placeholder={defaultText(prop.default)}
      description={prop.description}
      error={error}
      onChange={(next) => run({ type: 'setProp', nodeId, prop: name, value: next })}
    />
  );
});

function issueFor(issues: readonly SpecIssue[], prop: string): string | undefined {
  const issue = issues.find((candidate) => candidate.path.endsWith(`.props.${prop}`));
  return issue ? [issue.message, issue.suggestion].filter(Boolean).join(' ') : undefined;
}

function defaultText(value: PropDefault | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  return 'value' in value ? `${String(value.value)} (default)` : `${value.expression} (default)`;
}

function reasonText(reason: string): string {
  switch (reason) {
    case 'callback':
      return 'An event handler';
    case 'too-large':
      return 'A large object';
    case 'generic':
      return 'Depends on other types';
    default:
      return 'Not editable here';
  }
}
