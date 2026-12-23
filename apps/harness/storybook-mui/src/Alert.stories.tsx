import { Alert } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** A short message about the state of the page. Pick the severity by meaning; the icon and colours follow. */
const meta = { component: Alert } satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Info: Story = {
  args: { severity: 'info', children: '3 files are waiting for a review.' },
};

export const Warning: Story = {
  args: { severity: 'warning', children: 'Your trial ends tomorrow.' },
};

export const Success: Story = { args: { severity: 'success', children: 'The file was saved.' } };

/** Shown when something failed. */
export const Failure: Story = {
  args: { severity: 'error', children: 'The file could not be saved.' },
};
