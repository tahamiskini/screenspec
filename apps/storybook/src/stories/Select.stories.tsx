import { Select } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Inputs/Select',
  component: Select,
  parameters: {
    docs: {
      description: {
        component: 'Picks one option from a list, such as a country or a role.',
      },
    },
  },
  args: {
    label: 'Role',
    placeholder: 'Pick a role',
    data: ['Admin', 'Editor', 'Viewer'],
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {};

export const Searchable: Story = {
  args: { searchable: true, nothingFoundMessage: 'No matching role' },
};

export const Clearable: Story = {
  args: { clearable: true, defaultValue: 'Editor' },
};
