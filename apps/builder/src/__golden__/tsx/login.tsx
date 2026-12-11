import { Button, Card, Title } from '@mantine/core';

/**
 * The "Login" screen from Screen Builder (mantine 9.9.0).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function LoginScreen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header" "main"',
        gridTemplateColumns: 'minmax(0, 1fr)',
      }}
    >
      <header style={{ gridArea: 'header' }}>
        <Title order={2}>Welcome back</Title>
      </header>
      <main style={{ gridArea: 'main' }}>
        <Card>
          <Button>Sign in</Button>
          <Button variant="light">Cancel</Button>
        </Card>
      </main>
    </div>
  );
}
