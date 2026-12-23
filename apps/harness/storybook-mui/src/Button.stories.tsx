import { Button } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** Starts an action. Use one `contained` button per area for the main action, `outlined` for the second one and the default `text` for the rest. */
const meta = { component: Button } satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Contained: Story = { args: { variant: 'contained', children: 'Publish' } };

export const Outlined: Story = { args: { variant: 'outlined', children: 'Duplicate' } };

export const Text: Story = { args: { children: 'Learn more' } };

/** For toolbars, card actions and lists. */
export const Small: Story = { args: { size: 'small', children: 'Rename' } };

export const Disabled: Story = {
  args: { variant: 'contained', disabled: true, children: 'Publish' },
};

export const FullWidth: Story = {
  args: { variant: 'contained', fullWidth: true, children: 'Continue' },
};
