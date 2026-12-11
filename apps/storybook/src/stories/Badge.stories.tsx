import { Badge } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Data display/Badge',
  component: Badge,
  parameters: {
    docs: {
      description: {
        component: 'A short status or count next to other content, such as "Active" or "3 new".',
      },
    },
  },
  args: { children: 'Active' },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {
  args: { variant: 'filled' },
};

export const Light: Story = {
  args: { variant: 'light', color: 'gray', children: 'Draft' },
};

export const Dot: Story = {
  args: { variant: 'dot', color: 'green', children: 'Online' },
};
