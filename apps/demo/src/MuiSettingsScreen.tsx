import { Alert, Button, Chip, Stack, Typography } from '@mui/material';

/**
 * The "MUI settings" screen from Screen Builder (mui 9.6.0).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function MUISettingsScreen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header" "main"',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 12,
      }}
    >
      <header
        style={{
          gridArea: 'header',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      />
      <main
        style={{
          gridArea: 'main',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Typography variant="h4">Notification settings</Typography>
        <Typography color="textSecondary">Choose how we reach you.</Typography>
        <Stack spacing={2} direction="row">
          <Chip color="primary" label="Team plan" />
          <Chip color="success" variant="outlined" label="Email on" />
        </Stack>
        <Alert severity="warning">Your email address is not verified.</Alert>
        <Stack spacing={2} direction="row">
          <Button variant="contained">Save changes</Button>
          <Button variant="outlined">Send test email</Button>
          <Button>Cancel</Button>
        </Stack>
      </main>
    </div>
  );
}
