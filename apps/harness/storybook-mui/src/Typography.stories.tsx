import { Typography } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** All text on a page. `h4` is a page title, `h6` a section title, `body1` running text, `body2` notes. Quiet text takes `color="textSecondary"`. */
const meta = { component: Typography } satisfies Meta<typeof Typography>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageTitle: Story = { args: { variant: 'h4', children: 'Projects' } };

export const SectionTitle: Story = { args: { variant: 'h6', children: 'Recent files' } };

export const Body: Story = { args: { children: 'Everything your team is working on.' } };

export const Quiet: Story = {
  args: { variant: 'body2', color: 'textSecondary', children: 'Updated yesterday' },
};
