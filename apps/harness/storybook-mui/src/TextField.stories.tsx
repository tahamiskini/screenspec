import { TextField } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** A text input with its label. The label sits inside the empty field and moves up when it has a value. */
const meta = { component: TextField } satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { label: 'Company' } };

export const Required: Story = { args: { label: 'Phone', type: 'tel', required: true } };

/** For filter bars. */
export const Small: Story = { args: { label: 'City', size: 'small' } };

export const WithHelperText: Story = {
  args: { label: 'Nickname', helperText: 'Others see this name.' },
};

export const SeveralLines: Story = {
  args: { label: 'Notes', multiline: true, rows: 4, fullWidth: true },
};
