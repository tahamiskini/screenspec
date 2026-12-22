import {
  Button,
  Card,
  CardActions,
  CardContent,
  CardHeader,
  Stack,
  TextField,
} from '@mui/material';

/**
 * The "MUI login" screen from Screen Builder (mui 9.6.0).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function MUILoginScreen() {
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
        <Card>
          <CardHeader subheader="Sign in to your account" title="Welcome back" />
          <CardContent>
            <Stack spacing={2} direction="column">
              <TextField type="email" label="Email" />
              <TextField type="password" label="Password" />
            </Stack>
          </CardContent>
          <CardActions>
            <Button variant="contained">Sign in</Button>
            <Button>Forgot password?</Button>
          </CardActions>
        </Card>
      </main>
    </div>
  );
}
