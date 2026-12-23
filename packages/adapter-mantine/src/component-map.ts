import {
  Badge,
  Button,
  Card,
  Checkbox,
  PasswordInput,
  Select,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import type { ComponentMap, ComponentMapEntry, StarterItem } from '@screen-builder/catalog';
import type { ElementType } from 'react';
import { MantineFrameProvider } from './frame-provider.tsx';
import { INLINE } from './inline.ts';
import { mantineStack } from './stack.ts';

const core = (name: string, member?: string) => ({
  from: '@mantine/core',
  name,
  ...(member ? { member } : {}),
});

const cell = (component: string, text: string): StarterItem => ({
  component,
  slots: { children: [text] },
});
const headRow: StarterItem = {
  component: 'TableTr',
  slots: { children: [cell('TableTh', 'Column'), cell('TableTh', 'Column')] },
};
const bodyRow: StarterItem = {
  component: 'TableTr',
  slots: { children: [cell('TableTd', 'Cell'), cell('TableTd', 'Cell')] },
};

/** A table part: rendered bare (a wrapper element would break the table), with starting content. */
const tablePart = (
  member: 'Thead' | 'Tbody' | 'Tr' | 'Th' | 'Td',
  children: readonly StarterItem[],
): ComponentMapEntry<ElementType> => ({
  render: Table[member],
  import: core('Table', member),
  preview: false,
  bare: true,
  starter: { slots: { children } },
});

/** Table cells. A new body cell that widens its row also gets a header cell. */
const tableCell = (
  member: 'Th' | 'Td',
  text: string,
  headerCell?: string,
): ComponentMapEntry<ElementType> => ({
  ...tablePart(member, [text]),
  ...(headerCell ? { headerCell } : {}),
});

/** Mantine components for the canvas, live view and TSX export. Safe to load in a browser. */
export const mantineMap: ComponentMap<ElementType> = {
  designSystem: 'mantine',
  stack: mantineStack,
  provider: MantineFrameProvider,
  components: {
    Card: {
      render: Card,
      import: core('Card'),
      preview: { props: { withBorder: true, padding: 'xs', shadow: 'xs' }, text: 'Card' },
    },
    CardSection: {
      render: Card.Section,
      import: core('Card', 'Section'),
      preview: false,
    },
    Table: {
      render: Table,
      import: core('Table'),
      preview: false,
      starter: {
        slots: {
          children: [
            { component: 'TableThead', slots: { children: [headRow] } },
            { component: 'TableTbody', slots: { children: [bodyRow] } },
          ],
        },
      },
    },
    TableThead: tablePart('Thead', [headRow]),
    TableTbody: tablePart('Tbody', [bodyRow]),
    TableTr: tablePart('Tr', [cell('TableTd', 'Cell')]),
    TableTh: tableCell('Th', 'Column'),
    TableTd: tableCell('Td', 'Cell', 'TableTh'),
    Title: {
      render: Title,
      import: core('Title'),
      preview: { props: { order: 3 }, text: 'Title' },
    },
    Text: {
      render: Text,
      import: core('Text'),
      preview: { props: { size: 'sm' }, text: 'Body text' },
    },
    Button: {
      render: Button,
      import: core('Button'),
      preview: { props: { size: 'xs' }, text: 'Button' },
      inline: INLINE.Button,
    },
    Badge: {
      render: Badge,
      import: core('Badge'),
      preview: { props: { size: 'sm' }, text: 'Badge' },
      inline: INLINE.Badge,
    },
    TextInput: {
      render: TextInput,
      import: core('TextInput'),
      preview: { props: { size: 'xs', label: 'Label', placeholder: 'Text' } },
    },
    PasswordInput: {
      render: PasswordInput,
      import: core('PasswordInput'),
      preview: { props: { size: 'xs', label: 'Password', placeholder: '••••••' } },
    },
    Checkbox: {
      render: Checkbox,
      import: core('Checkbox'),
      preview: { props: { size: 'xs', label: 'Checkbox' } },
    },
    Select: {
      render: Select,
      import: core('Select'),
      preview: { props: { size: 'xs', label: 'Select', placeholder: 'Pick one', data: [] } },
    },
  },
};
