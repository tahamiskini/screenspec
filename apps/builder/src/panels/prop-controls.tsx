import { Autocomplete, NumberInput, Select, Switch, Textarea, TextInput } from '@mantine/core';
import { matchType, type TypeHandlers, type TypeNode } from '@screen-builder/catalog';
import type { PropValue } from '@screen-builder/spec';
import { type ComponentType, useId, useState } from 'react';
import { fieldClassNames } from './chrome.ts';
import { withCode } from './inline-code.tsx';

/** What every prop control receives. `onChange(undefined)` removes the prop. */
export interface ControlProps {
  readonly label: string;
  readonly type: TypeNode;
  readonly value: PropValue | undefined;
  readonly onChange: (value: PropValue | undefined) => void;
  /** Shown when the prop is unset, e.g. the default `"sm"`. */
  readonly placeholder?: string;
  readonly description?: string;
  readonly error?: string;
}

type Control = ComponentType<ControlProps>;

/** The control for a type (DESIGN.md §10). */
export function controlFor(type: TypeNode): Control {
  return matchType(type, CONTROLS);
}

const CONTROLS: TypeHandlers<Control> = {
  string: () => TextControl,
  number: () => NumberControl,
  boolean: () => SwitchControl,
  null: () => ReadOnlyControl,
  literal: () => ReadOnlyControl,
  enum: (node) => {
    if (node.open) {
      return SuggestControl;
    }
    const short =
      node.values.length <= 4 && node.values.every((value) => typeof value === 'string');
    return short ? EnumChips : SelectControl;
  },
  union: (node) => {
    if (node.members.some((member) => member.kind === 'enum' || member.kind === 'literal')) {
      return SuggestControl;
    }
    if (node.members.some((member) => member.kind === 'string')) {
      return TextControl;
    }
    if (node.members.some((member) => member.kind === 'number')) {
      return NumberControl;
    }
    return JsonControl;
  },
  array: (node) => (acceptsString(node.items) ? StringListControl : JsonControl),
  object: () => JsonControl,
  record: () => JsonControl,
  ref: () => JsonControl,
  node: () => ReadOnlyControl,
  opaque: () => OpaqueControl,
};

function TextControl({ label, value, onChange, placeholder, description, error }: ControlProps) {
  return (
    <TextInput
      size="xs"
      classNames={fieldClassNames}
      label={label}
      description={withCode(description)}
      placeholder={placeholder}
      error={error}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange(event.currentTarget.value || undefined)}
    />
  );
}

function NumberControl({ label, value, onChange, placeholder, description, error }: ControlProps) {
  return (
    <NumberInput
      size="xs"
      classNames={fieldClassNames}
      label={label}
      description={withCode(description)}
      placeholder={placeholder}
      error={error}
      value={typeof value === 'number' ? value : ''}
      onChange={(next) => onChange(typeof next === 'number' ? next : undefined)}
    />
  );
}

function SwitchControl({ label, value, onChange, description, error }: ControlProps) {
  return (
    <Switch
      size="xs"
      color="var(--sb-accent)"
      classNames={{
        label: 'switch-label',
        description: 'field-description',
        error: 'field-error',
        track: 'switch-track',
      }}
      label={label}
      description={withCode(description)}
      error={error}
      checked={value === true}
      onChange={(event) => onChange(event.currentTarget.checked || undefined)}
    />
  );
}

/** Closed list of up to 4 words, as pill chips. Clicking the selected chip again clears it. */
function EnumChips({ label, type, value, onChange, description, error }: ControlProps) {
  const values = listValues(type).map(String);
  const id = useId();
  return (
    <div className="field-group">
      <p className="field-label" id={`${id}-label`}>
        {label}
      </p>
      {description && <p className="field-description">{withCode(description)}</p>}
      <div className="chips" role="radiogroup" aria-labelledby={`${id}-label`}>
        {values.map((option) => (
          <label key={option} className="chip">
            <input
              type="radio"
              name={id}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              onClick={() => {
                if (option === value) onChange(undefined);
              }}
            />
            <span>{option}</span>
          </label>
        ))}
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/** Closed list. Numbers (e.g. Title order 1-6) are shown as text and stored as numbers. */
function SelectControl({
  label,
  type,
  value,
  onChange,
  placeholder,
  description,
  error,
}: ControlProps) {
  const values = listValues(type);
  return (
    <Select
      size="xs"
      classNames={fieldClassNames}
      clearable
      label={label}
      description={withCode(description)}
      placeholder={placeholder}
      error={error}
      data={values.map(String)}
      value={value === undefined ? null : String(value)}
      onChange={(next) => onChange(values.find((option) => String(option) === next))}
    />
  );
}

/** Suggested values plus free text: open lists and mixed unions like `'sm' | 'md' | number`. */
function SuggestControl({
  label,
  type,
  value,
  onChange,
  placeholder,
  description,
  error,
}: ControlProps) {
  const values = listValues(type);
  const acceptsNumber = hasKind(type, 'number');
  return (
    <Autocomplete
      size="xs"
      classNames={fieldClassNames}
      label={label}
      description={withCode(description)}
      placeholder={placeholder}
      error={error}
      data={values.map(String)}
      value={value === undefined ? '' : String(value)}
      onChange={(next) => {
        if (next === '') {
          onChange(undefined);
          return;
        }
        const listed = values.find((option) => String(option) === next);
        if (listed !== undefined) {
          onChange(listed);
        } else {
          onChange(acceptsNumber && /^-?\d+(\.\d+)?$/.test(next) ? Number(next) : next);
        }
      }}
    />
  );
}

/**
 * An array whose items can be plain strings: one item per line. A value with anything else in it (e.g.
 * Select's `{ value, label }` items) keeps the JSON editor, so no data is lost.
 */
function StringListControl(props: ControlProps) {
  const { value } = props;
  if (value !== undefined && !(Array.isArray(value) && value.every((v) => typeof v === 'string'))) {
    return <JsonControl {...props} />;
  }
  const text = (value as readonly string[] | undefined)?.join('\n') ?? '';
  // The key resets the draft when the value changes from outside (undo, another node), without an effect.
  return <StringListEditor key={text} text={text} {...props} />;
}

function StringListEditor({
  text,
  label,
  onChange,
  placeholder,
  description,
  error,
}: ControlProps & { readonly text: string }) {
  const [draft, setDraft] = useState(text);
  return (
    <Textarea
      size="xs"
      classNames={fieldClassNames}
      autosize
      minRows={2}
      label={label}
      description={withCode(description)}
      placeholder={placeholder ?? 'One option per line'}
      error={error}
      value={draft}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => {
        const items = draft
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line !== '');
        onChange(items.length > 0 ? items : undefined);
      }}
    />
  );
}

/** Objects and arrays, edited as JSON. Applied when the text is valid JSON and the field loses focus. */
function JsonControl(props: ControlProps) {
  const text = props.value === undefined ? '' : JSON.stringify(props.value, null, 2);
  // The key resets the draft when the value changes from outside (undo, another node), without an effect.
  return <JsonEditor key={text} text={text} {...props} />;
}

function JsonEditor({
  text,
  label,
  onChange,
  description,
  error,
}: ControlProps & { readonly text: string }) {
  const [draft, setDraft] = useState(text);
  const [parseError, setParseError] = useState<string>();
  return (
    <Textarea
      size="xs"
      autosize
      minRows={1}
      label={label}
      description={withCode(description) ?? 'JSON'}
      error={parseError ?? error}
      classNames={{ ...fieldClassNames, input: 'field-input field-input-mono' }}
      value={draft}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => {
        if (draft.trim() === '') {
          setParseError(undefined);
          onChange(undefined);
          return;
        }
        try {
          onChange(JSON.parse(draft) as PropValue);
          setParseError(undefined);
        } catch {
          setParseError('Not valid JSON');
        }
      }}
    />
  );
}

function ReadOnlyControl({ label, type }: ControlProps) {
  return (
    <TextInput
      size="xs"
      classNames={fieldClassNames}
      label={label}
      readOnly
      value={type.kind === 'literal' ? String(type.value) : type.kind}
    />
  );
}

/** Props that can't be set in a spec: callbacks, generics, very large types. */
function OpaqueControl({ label, type }: ControlProps) {
  const reason = type.kind === 'opaque' ? type.reason : 'unknown';
  return (
    <div className="field-group">
      <p className="field-label">{label}</p>
      <p className="field-description">
        {reason === 'callback' ? 'Callback: set it in code' : `Not editable here (${reason})`}
      </p>
    </div>
  );
}

/** Values listed by enums and literals, also inside unions. */
function listValues(type: TypeNode): (string | number | boolean)[] {
  if (type.kind === 'enum') {
    return [...type.values];
  }
  if (type.kind === 'literal' && type.value !== null) {
    return [type.value];
  }
  if (type.kind === 'union') {
    return [...new Set(type.members.flatMap(listValues))];
  }
  return [];
}

function acceptsString(type: TypeNode): boolean {
  return (
    type.kind === 'string' ||
    (type.kind === 'union' && type.members.some((member) => acceptsString(member)))
  );
}

function hasKind(type: TypeNode, kind: TypeNode['kind']): boolean {
  return (
    type.kind === kind ||
    (type.kind === 'union' && type.members.some((member) => hasKind(member, kind)))
  );
}
