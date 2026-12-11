import { Checkbox } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Inputs/Checkbox',
  component: Checkbox,
  parameters: {
    docs: {
      description: {
        component: 'A yes-or-no choice, such as accepting terms or staying signed in.',
      },
    },
  },
  args: { label: 'Keep me signed in' },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchecked: Story = {};

export const Disabled: Story = {
  args: { disabled: true },
};

export const WithDescription: Story = {
  args: {
    label: 'Email me about product updates',
    description: 'About once a month. Unsubscribe any time.',
  },
};
