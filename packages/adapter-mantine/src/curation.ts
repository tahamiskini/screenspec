import { type ComponentOverride, defineCuration } from '@screen-builder/catalog';

const TEXT = { accepts: 'text' } as const;

/** Children of any kind, for parts whose types don't declare them. */
const CHILDREN = { required: false, multiple: true, accepts: 'any' } as const;

/** Table parts: Mantine's `variant` on them is internal. */
const tablePart = (containment: ComponentOverride['containment']): ComponentOverride => ({
  dropProps: ['variant'],
  ...(containment ? { containment } : {}),
});

/** Text inputs share Mantine's input wrapper: a label and description above, an error or success below. */
const textInput: ComponentOverride = {
  closeEnums: ['size', 'variant'],
  dropProps: ['children', 'inputContainer', 'inputWrapperOrder', 'inputSize'],
  slots: { label: TEXT, description: TEXT, error: TEXT, success: TEXT },
};

export const curation = defineCuration({
  components: { from: 'storybook' },
  props: {
    dropInheritedFrom: [
      // Mantine internals and style props, out of scope for v1 (DESIGN.md §1)
      'BoxProps',
      'StylesApiProps',
      'MantineStyleProps',
      // HTML and ARIA attributes from React's DOM types
      'HTMLAttributes',
      'InputHTMLAttributes',
      'TableHTMLAttributes',
      'ThHTMLAttributes',
      'TdHTMLAttributes',
      'AriaAttributes',
      'DOMAttributes',
      'Attributes',
      'RefAttributes',
    ],
    // Kept from the dropped types because a screen shows them
    keepInherited: ['variant', 'placeholder', 'disabled', 'required', 'readOnly', 'colSpan'],
    dropMatching: [
      /^data-/,
      // Mantine's internal props, e.g. "__staticSelector"
      /^__/,
      // Props passed through to inner elements, e.g. "labelProps"; set in code
      /Props$/,
      /PointerEvents$/,
    ],
  },
  overrides: {
    Card: {
      dropProps: ['variant'],
    },
    CardSection: {
      dropProps: ['variant'],
      addSlots: { children: CHILDREN },
      containment: { parents: ['Card'] },
    },
    Table: {
      closeEnums: ['variant'],
      // Tables are built from parts in the builder; `data` is a code shortcut for the same thing
      dropProps: ['data'],
      containment: { children: ['TableThead', 'TableTbody'] },
    },
    TableThead: tablePart({ parents: ['Table'], children: ['TableTr'] }),
    TableTbody: tablePart({ parents: ['Table'], children: ['TableTr'] }),
    TableTr: tablePart({ parents: ['TableThead', 'TableTbody'], children: ['TableTh', 'TableTd'] }),
    TableTh: tablePart({ parents: ['TableTr'] }),
    TableTd: tablePart({ parents: ['TableTr'] }),
    Title: {
      dropProps: ['variant'],
      slots: { children: TEXT },
    },
    Text: {
      closeEnums: ['size', 'variant'],
      // Text is polymorphic, so its types don't declare children
      addSlots: { children: { required: false, multiple: true, accepts: 'text' } },
    },
    Button: {
      closeEnums: ['variant', 'size'],
      slots: { children: TEXT },
    },
    Badge: {
      closeEnums: ['variant', 'size'],
      slots: { children: TEXT },
    },
    TextInput: { ...textInput, dropProps: [...(textInput.dropProps ?? []), 'pointer'] },
    PasswordInput: textInput,
    Select: {
      ...textInput,
      // Controlled state and dropdown behaviour belong in code
      dropProps: [
        ...(textInput.dropProps ?? []),
        'pointer',
        'value',
        'searchValue',
        'dropdownOpened',
        'defaultDropdownOpened',
      ],
      slots: { ...textInput.slots, nothingFoundMessage: TEXT },
    },
    Checkbox: {
      closeEnums: ['size', 'variant'],
      dropProps: ['placeholder', 'rootRef'],
      slots: { label: TEXT, description: TEXT, error: TEXT },
    },
  },
});
