import { Button, Card, Text, Title } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Containers/Card',
  component: Card,
  subcomponents: { 'Card.Section': Card.Section },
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

export const WithSection: Story = {
  args: {
    withBorder: true,
    padding: 'lg',
    children: (
      <>
        <Card.Section withBorder inheritPadding py="xs">
          <Text fw={500}>Invoice #1042</Text>
        </Card.Section>
        <Text mt="sm">Due on 1 January. Paid by card.</Text>
      </>
    ),
  },
};
