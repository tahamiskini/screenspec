/** Components extracted in v1. Each must export `<Name>Props` from @mantine/core. */
export const COMPONENTS = [
  'Stack',
  'Group',
  'Card',
  'Title',
  'Text',
  'Badge',
  'Button',
  'TextInput',
  'Select',
  'Table',
] as const;

/**
 * Mantine types many props as `'a' | 'b' | (string & {})`: a suggestion list that also
 * accepts any string. For the props below we treat the list as closed so the validator
 * can reject values like `variant: "neon"`. Everywhere else the open form is kept
 * (`anyOf: [{ enum }, { type: string }]`), because e.g. `color` really does accept any CSS color.
 */
export const CLOSED_OPEN_UNIONS = new Set(['variant', 'size']);

/**
 * Inherited props are dropped unless they come from a Mantine mixin (InputWrapper, ...)
 * or are listed here. These are the few HTML attributes a screen spec plausibly sets.
 */
export const HTML_ATTRIBUTE_ALLOWLIST = new Set([
  'id',
  'name',
  'placeholder',
  'value',
  'defaultValue',
  'type',
  'required',
  'disabled',
  'readOnly',
  'autoComplete',
  'maxLength',
  'minLength',
]);

/** Inherited from StylesApiProps; the only one of its props kept in v1. */
export const INHERITED_ALLOWLIST = new Set(['variant']);

/** Interfaces larger than this, or nested deeper than MAX_OBJECT_DEPTH, become opaque objects. */
export const MAX_OBJECT_PROPS = 12;
export const MAX_OBJECT_DEPTH = 2;

/**
 * Whether a component renders `children`. Mantine often does not declare the prop on `<Name>Props`:
 * polymorphic components (Text, Title, Stack, ...) get it from the underlying element's type, and
 * inputs inherit a meaningless one from React's DOMAttributes. So this is configured, not extracted.
 */
export const CHILDREN: Record<string, 'slot' | 'none'> = {
  Stack: 'slot',
  Group: 'slot',
  Card: 'slot',
  Title: 'slot',
  Text: 'slot',
  Badge: 'slot',
  Button: 'slot',
  Table: 'slot',
  TextInput: 'none',
  Select: 'none',
};
