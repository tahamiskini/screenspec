import { Button, Card, MantineProvider, Title } from '@mantine/core';
import type { ComponentMap } from '@screen-builder/catalog';
import type { ElementType } from 'react';

/** Mantine components for the canvas, live view and TSX export. Safe to load in a browser. */
export const mantineMap: ComponentMap<ElementType> = {
  designSystem: 'mantine',
  provider: MantineProvider,
  components: {
    Card: {
      render: Card,
      import: { from: '@mantine/core', name: 'Card' },
      preview: { props: { withBorder: true, padding: 'xs', shadow: 'xs' }, text: 'Card' },
    },
    Title: {
      render: Title,
      import: { from: '@mantine/core', name: 'Title' },
      preview: { props: { order: 3 }, text: 'Title' },
    },
    Button: {
      render: Button,
      import: { from: '@mantine/core', name: 'Button' },
      preview: { props: { size: 'xs' }, text: 'Button' },
      inline: true,
    },
  },
};
