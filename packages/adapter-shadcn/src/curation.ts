import { type ComponentOverride, defineCuration } from '@screen-builder/catalog';

const TEXT = { accepts: 'text' } as const;

/** A card part: `children` take anything, and the part sits only where Card allows. Only a field has an `id`. */
const cardPart = (
  parents: readonly string[],
  extra: Partial<ComponentOverride> = {},
): ComponentOverride => ({
  containment: { parents },
  dropProps: ['id'],
  ...extra,
});

/** Where each component is listed in the builder, as Storybook's titles do for Mantine. */
export const CATEGORIES: Readonly<Record<string, string>> = {
  Button: 'Buttons',
  Badge: 'Data display',
  Input: 'Inputs',
  Label: 'Inputs',
  Card: 'Containers',
  CardHeader: 'Containers',
  CardTitle: 'Containers',
  CardContent: 'Containers',
  CardFooter: 'Containers',
};

export const curation = defineCuration({
  // No Storybook: the list is explicit and in display order
  components: [
    'Button',
    'Badge',
    'Input',
    'Label',
    'Card',
    'CardHeader',
    'CardTitle',
    'CardContent',
    'CardFooter',
  ],
  props: {
    dropInheritedFrom: [
      // The native element's attributes: set in code, not in a builder
      'HTMLAttributes',
      'ButtonHTMLAttributes',
      'InputHTMLAttributes',
      'LabelHTMLAttributes',
      'AriaAttributes',
      'DOMAttributes',
      'Attributes',
      'RefAttributes',
    ],
    keepInherited: ['disabled', 'placeholder', 'required', 'readOnly', 'type', 'htmlFor', 'id'],
    dropMatching: [/^on[A-Z]/],
  },
  overrides: {
    Button: {
      description: 'Triggers an action. Six variants and a range of sizes.',
      dropProps: ['asChild', 'id'],
      slots: { children: TEXT },
    },
    Badge: {
      description: 'A small label for status or a count.',
      dropProps: ['asChild', 'id'],
      slots: { children: TEXT },
    },
    Input: {
      description: 'A single-line text field. Pair it with a Label.',
      // `id` is what a Label's `htmlFor` points at
      closeEnums: ['type'],
      // A void element: it holds no children
      dropProps: ['children'],
    },
    Label: {
      description: 'The caption of a form field. `htmlFor` names the field it labels.',
      dropProps: ['asChild', 'id'],
      slots: { children: TEXT },
    },
    Card: {
      description: 'A bordered surface that groups related content.',
      dropProps: ['id'],
      containment: { children: ['CardHeader', 'CardContent', 'CardFooter'] },
    },
    CardHeader: cardPart(['Card'], {
      description: 'The top of a card: its title.',
      containment: { parents: ['Card'], children: ['CardTitle'] },
    }),
    CardTitle: cardPart(['CardHeader'], {
      description: 'The heading of a card.',
      slots: { children: TEXT },
    }),
    CardContent: cardPart(['Card'], { description: 'The body of a card.' }),
    CardFooter: cardPart(['Card'], { description: 'The bottom of a card, for its actions.' }),
  },
});
