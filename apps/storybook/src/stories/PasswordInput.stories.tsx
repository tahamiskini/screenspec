import { PasswordInput } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Inputs/PasswordInput',
  component: PasswordInput,
  parameters: {
    docs: {
      description: {
        component: 'A password field with a button that shows or hides what was typed.',
      },
    },
  },
  args: { label: 'Password' },
} satisfies Meta<typeof PasswordInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {};

export const Required: Story = {
  args: { required: true, description: 'At least 12 characters.' },
};

export const WithError: Story = {
  args: { error: 'The password is incorrect.' },
};
