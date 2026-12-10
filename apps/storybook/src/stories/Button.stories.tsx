import { Button } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Buttons/Button',
  component: Button,
  parameters: {
    docs: {
      description: {
        component: 'Starts an action, such as submitting a form or opening a dialog.',
      },
    },
  },
  args: { children: 'Continue' },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {
  args: { variant: 'filled' },
};

export const Light: Story = {
  args: { variant: 'light', children: 'Cancel' },
};

export const Outline: Story = {
  args: { variant: 'outline', children: 'Back' },
};

export const FullWidth: Story = {
  args: { fullWidth: true, size: 'md', children: 'Sign in' },
};
