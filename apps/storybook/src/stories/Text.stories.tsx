import { Text } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Typography/Text',
  component: Text,
  parameters: {
    docs: {
      description: {
        component: 'Body text: paragraphs, hints and short labels.',
      },
    },
  },
  args: { children: 'Enter the email address you signed up with.' },
} satisfies Meta<typeof Text>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Paragraph: Story = {};

export const Small: Story = {
  args: { size: 'sm', children: 'We never share your email.' },
};

export const Truncated: Story = {
  args: {
    lineClamp: 1,
    children: 'A long description that is cut off after one line, so the layout stays tidy.',
  },
};
