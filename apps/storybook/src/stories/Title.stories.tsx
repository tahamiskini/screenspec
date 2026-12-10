import { Title } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Typography/Title',
  component: Title,
  parameters: {
    docs: {
      description: {
        component: 'A heading, from h1 to h6. Use one h1 per page and keep the levels in order.',
      },
    },
  },
  args: { children: 'Welcome back' },
} satisfies Meta<typeof Title>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageTitle: Story = {
  args: { order: 1, children: 'Dashboard' },
};

export const SectionTitle: Story = {
  args: { order: 2 },
};

export const Subsection: Story = {
  args: { order: 3, children: 'No results' },
};
