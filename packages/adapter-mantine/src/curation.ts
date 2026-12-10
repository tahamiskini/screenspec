import { defineCuration } from '@screen-builder/catalog';

export const curation = defineCuration({
  components: ['Card', 'Title', 'Button'],
  props: {
    dropInheritedFrom: [
      // Mantine internals and style props, out of scope for v1 (DESIGN.md §1)
      'BoxProps',
      'StylesApiProps',
      'MantineStyleProps',
      // HTML and ARIA attributes from React's DOM types
      'HTMLAttributes',
      'AriaAttributes',
      'DOMAttributes',
      'Attributes',
      'RefAttributes',
    ],
    keepInherited: ['variant'],
    dropMatching: [/^data-/],
  },
  overrides: {
    Card: {
      dropProps: ['variant'],
    },
    Title: {
      dropProps: ['variant'],
      slots: { children: { accepts: 'text' } },
    },
    Button: {
      closeEnums: ['variant', 'size'],
      slots: { children: { accepts: 'text' } },
    },
  },
});
