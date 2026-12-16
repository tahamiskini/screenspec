import type { DesignSystemFile } from '@screen-builder/catalog';

/** A small design system file in the shape of the `kite` fixture: named, default and member imports. */
export const kite: DesignSystemFile = {
  source: { kind: 'folder', path: '../../fixtures/kite-ui' },
  components: [
    {
      name: 'Button',
      import: { name: 'Button' },
      category: 'Buttons',
      inline: true,
      preview: { props: { size: 'sm' }, text: 'Button' },
    },
    { name: 'Avatar', import: { from: 'kite-ui/avatar', name: 'Avatar', kind: 'default' } },
    {
      name: 'Card',
      import: { name: 'Card' },
      category: 'Containers',
      parts: ['CardSection'],
      starter: {
        slots: { children: [{ component: 'CardSection', slots: { children: ['Body'] } }] },
      },
    },
    { name: 'CardSection', import: { name: 'Card', member: 'Section' } },
  ],
  curation: {
    props: {
      dropInheritedFrom: ['HTMLAttributes'],
      keepInherited: [],
      dropMatching: ['data-*', 'on*Capture', 'aria-?'],
    },
    overrides: { Button: { dropProps: ['form'] } },
  },
  theme: {
    provider: { import: { name: 'ThemeProvider' }, props: { mode: 'light' } },
    css: ['kite-ui/styles.css'],
  },
  spacing: {
    kind: 'component',
    import: { name: 'Stack' },
    gap: 'gap',
    direction: { prop: 'direction', row: 'horizontal', column: 'vertical' },
  },
};
