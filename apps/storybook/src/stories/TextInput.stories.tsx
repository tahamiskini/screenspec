import { TextInput } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Inputs/TextInput',
  component: TextInput,
  parameters: {
    docs: {
      description: {
        component: 'A single-line text field with a label, for names, emails and other short text.',
      },
    },
  },
  args: { label: 'Email', placeholder: 'you@example.com' },
} satisfies Meta<typeof TextInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {};

export const Required: Story = {
  args: { required: true, description: 'We send the sign-in link here.' },
};

export const WithError: Story = {
  args: { error: 'Enter a complete email address.' },
};

export const Disabled: Story = {
  args: { disabled: true },
};
