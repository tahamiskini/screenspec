import { Chip } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** A small label for a status, a role or a filter. The text goes in `label`. */
const meta = { component: Chip } satisfies Meta<typeof Chip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { label: 'Draft' } };

export const Outlined: Story = { args: { label: 'Reviewer', variant: 'outlined' } };

export const Success: Story = { args: { label: 'Published', color: 'success' } };

export const Warning: Story = { args: { label: 'In review', color: 'warning' } };

export const Danger: Story = { args: { label: 'Blocked', color: 'error' } };

export const Small: Story = { args: { label: 'Draft', size: 'small' } };
