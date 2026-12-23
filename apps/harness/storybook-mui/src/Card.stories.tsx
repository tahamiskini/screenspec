import { Button, Card, CardActions, CardContent, CardHeader, Typography } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** Groups content about one thing. Build it from `CardHeader`, `CardContent` and `CardActions`, in that order. Pages use the `outlined` variant. */
const meta = {
  component: Card,
  subcomponents: { CardHeader, CardContent, CardActions },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithHeaderAndActions: Story = {
  args: { variant: 'outlined' },
  render: (args) => (
    <Card {...args}>
      <CardHeader title="Billing" subheader="Your plan renews on 1 March" />
      <CardContent>
        <Typography>You are on the Team plan.</Typography>
      </CardContent>
      <CardActions>
        <Button size="small">Change plan</Button>
      </CardActions>
    </Card>
  ),
};

/** A label, a large value and a note. */
export const Figure: Story = {
  args: { variant: 'outlined' },
  render: (args) => (
    <Card {...args}>
      <CardContent>
        <Typography variant="body2" color="textSecondary">
          Storage
        </Typography>
        <Typography variant="h4">48 GB</Typography>
        <Typography variant="body2" color="textSecondary">
          Of 100 GB
        </Typography>
      </CardContent>
    </Card>
  ),
};
