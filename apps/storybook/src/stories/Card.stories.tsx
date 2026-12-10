import { Button, Card, Title } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Containers/Card',
  component: Card,
  parameters: {
    docs: {
      description: {
        component:
          'A surface that groups related content and actions, such as a form or a summary.',
      },
    },
  },
  args: {
    children: (
      <>
        <Title order={3}>Card title</Title>
        <Button variant="light">Open</Button>
      </>
    ),
  },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Bordered: Story = {
  args: { withBorder: true, padding: 'lg', radius: 'md' },
};

export const Raised: Story = {
  args: { shadow: 'sm', padding: 'xl' },
};
