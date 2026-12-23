import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { type FormEvent, useState } from 'react';

export function Screen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [seats, setSeats] = useState(3);
  const [sentTo, setSentTo] = useState<string>();

  const canSend = email.includes('@') && seats > 0;

  function clear() {
    setName('');
    setEmail('');
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    setSentTo(email);
    setSeats(seats - 1);
    clear();
  }

  return (
    <Stack component="form" noValidate onSubmit={send} spacing={2} sx={{ p: 2, maxWidth: 480 }}>
      <Typography variant="h5">Invite a teammate</Typography>
      <Typography>{seats} seats left</Typography>
      {sentTo && <Alert severity="success">Invitation sent to {sentTo}</Alert>}
      <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      <TextField
        label="Email"
        type="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={!canSend}>
          Send
        </Button>
        <Button onClick={clear}>Clear</Button>
      </Stack>
    </Stack>
  );
}
