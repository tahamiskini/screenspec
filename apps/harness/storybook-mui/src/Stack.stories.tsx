import { Button, Stack } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** Puts even space between its children, in a column or a row. `spacing` counts in units of 8px: `spacing={2}` is 16px. */
const meta = { component: Stack } satisfies Meta<typeof Stack>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Column: Story = {
  args: { spacing: 2 },
  render: (args) => (
    <Stack {...args}>
      <Button variant="outlined">First</Button>
      <Button variant="outlined">Second</Button>
    </Stack>
  ),
};

/** Alignment and distribution go in `sx`. */
export const RowSpreadToTheEdges: Story = {
  args: {
    direction: 'row',
    spacing: 1,
    sx: { justifyContent: 'space-between', alignItems: 'center' },
  },
  render: (args) => (
    <Stack {...args}>
      <Button>Back</Button>
      <Button variant="contained">Next</Button>
    </Stack>
  ),
};
