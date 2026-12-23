import {
  Alert,
  Button,
  Card,
  CardActions,
  CardContent,
  CardHeader,
  Chip,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useState } from 'react';

/** A correct answer by hand: the new design with what Start.tsx did. */
export function Screen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [seats, setSeats] = useState(3);
  const [sentTo, setSentTo] = useState<string>();

  const canSend = email.includes('@') && seats > 0;

  function clear() {
    setName('');
    setEmail('');
    setMessage('');
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    setSentTo(email);
    setSeats(seats - 1);
    clear();
  }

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
      >
        <Stack
          spacing={2}
          direction="row"
          style={{ alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Typography variant="h4">Invite a teammate</Typography>
          <Chip color="primary" variant="outlined" label={`${seats} seats left`} />
        </Stack>
      </header>
      <main
        style={{
          gridArea: 'main',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Typography color="textSecondary" variant="body1">
          They get an email with a link to join your workspace.
        </Typography>
        {sentTo && <Alert severity="success">Invitation sent to {sentTo}</Alert>}
        <Card variant="outlined" component="form" noValidate onSubmit={send}>
          <CardHeader title="Who is joining?" />
          <CardContent>
            <Stack spacing={2} direction="column">
              <Stack spacing={2} direction="row">
                <div style={{ flex: '1 1 0', minWidth: 0, display: 'grid' }}>
                  <TextField
                    label="Full name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <div style={{ flex: '1 1 0', minWidth: 0, display: 'grid' }}>
                  <TextField
                    required
                    type="email"
                    label="Email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </Stack>
              <TextField
                fullWidth
                multiline
                rows={3}
                helperText="Optional. It is added to the email."
                label="Message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </Stack>
          </CardContent>
          <CardActions>
            <Button type="submit" disabled={!canSend} variant="contained">
              Send invitation
            </Button>
            <Button onClick={clear}>Clear</Button>
          </CardActions>
        </Card>
      </main>
    </div>
  );
}
