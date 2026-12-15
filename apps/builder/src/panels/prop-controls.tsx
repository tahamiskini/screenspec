import { matchType, type TypeHandlers, type TypeNode } from '@screen-builder/catalog';
import type { PropValue } from '@screen-builder/spec';
import { type ComponentType, type ReactNode, useId, useState } from 'react';
import { cn } from '../ui/cn.ts';
import { Field, FieldDescription, FieldError, FieldLabel } from '../ui/field.tsx';
import { Input } from '../ui/input.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.tsx';
import { Switch } from '../ui/switch.tsx';
import { Textarea } from '../ui/textarea.tsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.tsx';
import { withCode } from './inline-code.tsx';

/** What every prop control receives. `onChange(undefined)` removes the prop. */
export interface ControlProps {
  readonly label: string;
  readonly type: TypeNode;
  readonly value: PropValue | undefined;
  readonly onChange: (value: PropValue | undefined) => void;
  /** Shown when the prop is unset, e.g. the default `"sm"`. */
  readonly placeholder?: string;
  /** The value that applies while the prop is unset, when the catalog knows it as a plain value. */
  readonly defaultValue?: PropValue;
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

/** The select item that clears a prop back to its default. Radix items can't have an empty value. */
const UNSET = '__unset__';

/** The ids that tie a control to its label, description and error, and the props to spread on the control. */
function usePropField({ description, error }: Pick<ControlProps, 'description' | 'error'>) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  const describedBy = [description ? descriptionId : undefined, error ? errorId : undefined]
    .filter(Boolean)
    .join(' ');
  return {
    id,
    descriptionId,
    errorId,
    control: {
      id,
      'aria-describedby': describedBy || undefined,
      'aria-invalid': error ? (true as const) : undefined,
    },
  };
}

type PropFieldIds = ReturnType<typeof usePropField>;

/** The label, description and error around one control, wired to the ids from {@link usePropField}. */
function ControlFrame({
  field,
  label,
  description,
  error,
  children,
}: Pick<ControlProps, 'label' | 'description' | 'error'> & {
  field: PropFieldIds;
  children: ReactNode;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={field.id}>{label}</FieldLabel>
      <FieldDescription id={field.descriptionId}>{withCode(description)}</FieldDescription>
      {children}
      <FieldError id={field.errorId}>{error}</FieldError>
    </Field>
  );
}

function TextControl(props: ControlProps) {
  const { value, onChange, placeholder } = props;
  const field = usePropField(props);
  return (
    <ControlFrame field={field} {...props}>
      <Input
        {...field.control}
        placeholder={placeholder}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange(event.currentTarget.value || undefined)}
      />
    </ControlFrame>
  );
}

function NumberControl(props: ControlProps) {
  const { value, onChange, placeholder } = props;
  const field = usePropField(props);
  return (
    <ControlFrame field={field} {...props}>
      <Input
        {...field.control}
        type="number"
        inputMode="decimal"
        placeholder={placeholder}
        value={typeof value === 'number' ? value : ''}
        onChange={(event) => {
          const { value: text } = event.currentTarget;
          onChange(text === '' || Number.isNaN(Number(text)) ? undefined : Number(text));
        }}
      />
    </ControlFrame>
  );
}

function SwitchControl({ label, value, onChange, description, error }: ControlProps) {
  const field = usePropField({ description, error });
  return (
    <div className="flex items-start gap-2.5">
      <Switch
        {...field.control}
        className="mt-0.5"
        checked={value === true}
        onCheckedChange={(checked) => onChange(checked || undefined)}
      />
      <Field>
        <FieldLabel htmlFor={field.id} className="mb-0 cursor-pointer">
          {label}
        </FieldLabel>
        <FieldDescription id={field.descriptionId} className="mt-0.5 mb-0">
          {withCode(description)}
        </FieldDescription>
        <FieldError id={field.errorId}>{error}</FieldError>
      </Field>
    </div>
  );
}

/**
 * Closed list of up to 4 words, as pill chips. While the prop is unset, the default's chip shows as chosen
 * in a quieter style and is described as the default. Choosing the default, or the chosen chip again,
 * clears the prop.
 */
function EnumChips({
  label,
  type,
  value,
  defaultValue,
  onChange,
  description,
  error,
}: ControlProps) {
  const values = listValues(type).map(String);
  const field = usePropField({ description, error });
  const defaultOption = typeof defaultValue === 'string' ? defaultValue : undefined;
  const shown = typeof value === 'string' ? value : (defaultOption ?? '');
  const defaultNoteId = `${field.id}-default`;
  return (
    <Field>
      <FieldLabel id={`${field.id}-label`}>{label}</FieldLabel>
      <FieldDescription id={field.descriptionId}>{withCode(description)}</FieldDescription>
      <ToggleGroup
        type="single"
        aria-labelledby={`${field.id}-label`}
        aria-describedby={field.control['aria-describedby']}
        value={shown}
        onValueChange={(next) => onChange(next === '' || next === defaultOption ? undefined : next)}
        className="flex-wrap gap-1"
      >
        {values.map((option) => {
          const isDefault = option === defaultOption;
          return (
            <ToggleGroupItem
              key={option}
              variant="chip"
              value={option}
              title={isDefault ? 'Default' : undefined}
              data-default={isDefault && value === undefined ? '' : undefined}
              aria-describedby={isDefault ? defaultNoteId : undefined}
            >
              {option}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <span id={defaultNoteId} hidden>
        Default
      </span>
      <FieldError id={field.errorId}>{error}</FieldError>
    </Field>
  );
}

/** Closed list. Numbers (e.g. Title order 1-6) are shown as text and stored as numbers. */
function SelectControl(props: ControlProps) {
  const { type, value, onChange, placeholder } = props;
  const values = listValues(type);
  const field = usePropField(props);
  return (
    <ControlFrame field={field} {...props}>
      <Select
        value={value === undefined ? '' : String(value)}
        onValueChange={(next) =>
          onChange(next === UNSET ? undefined : values.find((option) => String(option) === next))
        }
      >
        <SelectTrigger {...field.control}>
          <SelectValue placeholder={placeholder ?? 'Not set'} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNSET} className="text-muted-foreground">
            {placeholder ?? 'Not set'}
          </SelectItem>
          {values.map((option) => (
            <SelectItem key={String(option)} value={String(option)}>
              {String(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ControlFrame>
  );
}

/** Suggested values plus free text: open lists and mixed unions like `'sm' | 'md' | number`. */
function SuggestControl(props: ControlProps) {
  const { type, value, onChange, placeholder } = props;
  const values = listValues(type);
  const acceptsNumber = hasKind(type, 'number');
  const field = usePropField(props);
  const listId = `${field.id}-options`;
  return (
    <ControlFrame field={field} {...props}>
      <Input
        {...field.control}
        list={listId}
        placeholder={placeholder}
        value={value === undefined ? '' : String(value)}
        onChange={(event) => {
          const next = event.currentTarget.value;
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
      <datalist id={listId}>
        {values.map((option) => (
          <option key={String(option)} value={String(option)} />
        ))}
      </datalist>
    </ControlFrame>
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

function StringListEditor({ text, ...props }: ControlProps & { readonly text: string }) {
  const { onChange, placeholder } = props;
  const [draft, setDraft] = useState(text);
  const field = usePropField(props);
  return (
    <ControlFrame field={field} {...props}>
      <Textarea
        {...field.control}
        rows={2}
        placeholder={placeholder ?? 'One option per line'}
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
    </ControlFrame>
  );
}

/** Objects and arrays, edited as JSON. Applied when the text is valid JSON and the field loses focus. */
function JsonControl(props: ControlProps) {
  const text = props.value === undefined ? '' : JSON.stringify(props.value, null, 2);
  // The key resets the draft when the value changes from outside (undo, another node), without an effect.
  return <JsonEditor key={text} text={text} {...props} />;
}

function JsonEditor({ text, ...props }: ControlProps & { readonly text: string }) {
  const { onChange, description, error } = props;
  const [draft, setDraft] = useState(text);
  const [parseError, setParseError] = useState<string>();
  const shownError = parseError ?? error;
  const field = usePropField({ description: description ?? 'JSON', error: shownError });
  return (
    <ControlFrame
      field={field}
      label={props.label}
      description={description ?? 'JSON'}
      error={shownError}
    >
      <Textarea
        {...field.control}
        rows={1}
        className={cn('font-mono text-xs')}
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
    </ControlFrame>
  );
}

function ReadOnlyControl({ label, type }: ControlProps) {
  const field = usePropField({});
  return (
    <ControlFrame field={field} label={label}>
      <Input
        {...field.control}
        readOnly
        value={type.kind === 'literal' ? String(type.value) : type.kind}
      />
    </ControlFrame>
  );
}

/** Props that can't be set in a spec: callbacks, generics, very large types. */
function OpaqueControl({ label, type }: ControlProps) {
  const reason = type.kind === 'opaque' ? type.reason : 'unknown';
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <FieldDescription>
        {reason === 'callback' ? 'Callback: set it in code' : `Not editable here (${reason})`}
      </FieldDescription>
    </Field>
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
