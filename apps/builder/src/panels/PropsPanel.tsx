import type { PropDef, PropDefault } from '@screen-builder/catalog';
import {
  componentLabel,
  type PropValue,
  type SlotItem,
  type SpecIssue,
} from '@screen-builder/spec';
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { memo } from 'react';
import { useDesignSystem } from '../design-system-context.tsx';
import { useEditor } from '../editor/EditorContext.tsx';
import { MOD_KEY } from '../editor/keys.ts';
import { Button } from '../ui/button.tsx';
import { Field, FieldDescription, FieldLabel } from '../ui/field.tsx';
import { Input } from '../ui/input.tsx';
import { Kbd } from '../ui/kbd.tsx';
import { controlFor } from './prop-controls.tsx';
import {
  IconAction,
  InCodeItem,
  InCodeList,
  PanelHead,
  PanelNote,
  PanelSection,
} from './props-view.tsx';
import { issueFor, useNodePanel } from './use-node-panel.ts';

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
    <div className="pb-4">
      <PanelHead title="Screen" subtitle="Nothing selected" />
      <PanelSection>
        <Field>
          <FieldLabel htmlFor="screen-title">Title</FieldLabel>
          <FieldDescription id="screen-title-hint">
            Shown in the screen list and to agents reading it
          </FieldDescription>
          <Input
            id="screen-title"
            aria-describedby="screen-title-hint"
            value={name}
            onChange={(event) => run({ type: 'setName', name: event.currentTarget.value })}
          />
        </Field>
      </PanelSection>
      <PanelSection title="How it works">
        <ol className="m-0 list-decimal space-y-1 pl-4.5 text-[13px] leading-relaxed">
          <li>Click a region or a component on the canvas.</li>
          <li>Pick a component on the left. It goes where “Adds to” says.</li>
          <li>Edit its text and props here, then Save.</li>
        </ol>
        <p className="mt-3.5 mb-0 text-xs text-muted-foreground">
          <Kbd>{MOD_KEY}</Kbd> <Kbd>Z</Kbd> undo · <Kbd>Del</Kbd> remove · <Kbd>Esc</Kbd> deselect
        </p>
      </PanelSection>
    </div>
  );
}

function RegionPanel({ name }: { name: string }) {
  const count = useEditor((state) => state.spec.regions[name]?.length ?? 0);
  return (
    <div className="pb-4">
      <PanelHead
        title={`Region ${name}`}
        subtitle={`${count === 0 ? 'Empty' : `${count} item${count === 1 ? '' : 's'}`} · part of the layout`}
      />
      <PanelSection>
        <PanelNote>
          Pick a component on the left to add it at the end of this region. Change the layout in the
          toolbar to get other regions.
        </PanelNote>
      </PanelSection>
    </div>
  );
}

function NodePanel({ id }: { id: string }) {
  const panel = useNodePanel(id);
  const { node, def, issues, run } = panel;
  if (!node) {
    return null;
  }
  if (!def) {
    return <UnknownNodePanel id={id} component={node.component} issues={issues} />;
  }

  return (
    <div className="pb-4">
      <PanelHead title={componentLabel(def.name)} subtitle={`${id} · in ${panel.where}`}>
        <IconAction
          label="Move up"
          onClick={() => run({ type: 'shiftNode', nodeId: id, delta: -1 })}
        >
          <IconArrowUp size={16} stroke={1.75} aria-hidden />
        </IconAction>
        <IconAction
          label="Move down"
          onClick={() => run({ type: 'shiftNode', nodeId: id, delta: 1 })}
        >
          <IconArrowDown size={16} stroke={1.75} aria-hidden />
        </IconAction>
        <RemoveAction id={id} />
      </PanelHead>

      {panel.textSlots.length > 0 && (
        <PanelSection title="Content">
          <div className="flex flex-col gap-3">
            {panel.textSlots.map(({ slot, mixed }) =>
              mixed ? (
                <MixedSlotText
                  key={slot}
                  nodeId={id}
                  slot={slot}
                  items={node.slots?.[slot] ?? []}
                />
              ) : (
                <SlotText key={slot} nodeId={id} slot={slot} items={node.slots?.[slot] ?? []} />
              ),
            )}
          </div>
        </PanelSection>
      )}

      <PanelSection title="Props">
        <div className="flex flex-col gap-4">
          {panel.editable.map(([name, prop]) => (
            <PropField
              key={name}
              nodeId={id}
              name={name}
              prop={prop}
              value={node.props?.[name]}
              error={issueFor(issues, name)}
            />
          ))}
        </div>
      </PanelSection>

      {panel.inCode.length > 0 && (
        <PanelSection title="Set in code">
          <InCodeList>
            {panel.inCode.map(([name, prop]) => (
              <InCodeItem
                key={name}
                name={name}
                reason={prop.type.kind === 'opaque' ? reasonText(prop.type.reason) : ''}
              />
            ))}
          </InCodeList>
        </PanelSection>
      )}
    </div>
  );
}

function RemoveAction({ id }: { id: string }) {
  const run = useEditor((state) => state.run);
  return (
    <IconAction
      label="Remove"
      tip="Remove (Del)"
      className="hover:border-danger hover:text-danger"
      onClick={() => run({ type: 'removeNode', nodeId: id })}
    >
      <IconTrash size={16} stroke={1.75} aria-hidden />
    </IconAction>
  );
}

/** The text field for one text slot of a node. Disabled when the slot holds more than plain text. */
function SlotText({
  nodeId,
  slot,
  items,
}: {
  nodeId: string;
  slot: string;
  items: readonly SlotItem[];
}) {
  const run = useEditor((state) => state.run);
  const text = items.every((item) => typeof item === 'string') ? items.join('') : undefined;
  const id = `${nodeId}-slot-${slot}`;
  return (
    <Field>
      <FieldLabel htmlFor={id}>{slot === 'children' ? 'Text' : slot}</FieldLabel>
      <Input
        id={id}
        disabled={text === undefined}
        value={text ?? ''}
        onChange={(event) =>
          run({ type: 'setSlotText', nodeId, slot, text: event.currentTarget.value })
        }
      />
    </Field>
  );
}

/**
 * The text of a slot that takes text and components: one field per text item, each removable, and a way
 * to add more. The components in the slot are edited on the canvas.
 */
function MixedSlotText({
  nodeId,
  slot,
  items,
}: {
  nodeId: string;
  slot: string;
  items: readonly SlotItem[];
}) {
  const run = useEditor((state) => state.run);
  const texts = items.flatMap((item, index) => (typeof item === 'string' ? [{ item, index }] : []));
  return (
    <div className="flex flex-col gap-3">
      {texts.map(({ item, index }, position) => {
        const name = `Text ${position + 1} in ${slot}`;
        const id = `${nodeId}-slot-${slot}-${index}`;
        return (
          // Text items have no id; one's place in the slot is all there is to key by.
          <Field key={index}>
            <FieldLabel htmlFor={id}>{name}</FieldLabel>
            <div className="flex gap-1">
              <Input
                id={id}
                value={item}
                onChange={(event) =>
                  run({
                    type: 'setSlotItemText',
                    nodeId,
                    slot,
                    index,
                    text: event.currentTarget.value,
                  })
                }
              />
              <IconAction
                label={`Remove ${name.toLowerCase()}`}
                tip="Remove text"
                className="size-[34px] hover:border-danger hover:text-danger"
                onClick={() => run({ type: 'removeSlotItem', nodeId, slot, index })}
              >
                <IconTrash size={16} stroke={1.75} aria-hidden />
              </IconAction>
            </div>
          </Field>
        );
      })}
      <Button
        className="self-start"
        onClick={() => run({ type: 'addSlotText', nodeId, slot, text: 'Text' })}
      >
        <IconPlus size={16} stroke={1.75} aria-hidden />
        {slot === 'children' ? 'Add text' : `Add text to ${slot}`}
      </Button>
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
  const { catalog } = useDesignSystem();
  const suggestion = issues.find((issue) => issue.code === 'unknown_component')?.suggestion;
  return (
    <div className="pb-4">
      <PanelHead title={component} subtitle={`${id} · not in the catalog`}>
        <RemoveAction id={id} />
      </PanelHead>
      <PanelSection>
        <PanelNote>
          “{component}” is not a {catalog.designSystem.name} component, so it can’t be shown or
          edited.
          {suggestion && ` ${suggestion.charAt(0).toUpperCase()}${suggestion.slice(1)}`} Remove it
          and add the right one from the left.
        </PanelNote>
      </PanelSection>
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
      defaultValue={prop.default && 'value' in prop.default ? prop.default.value : undefined}
      description={prop.description}
      error={error}
      onChange={(next) => run({ type: 'setProp', nodeId, prop: name, value: next })}
    />
  );
});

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
