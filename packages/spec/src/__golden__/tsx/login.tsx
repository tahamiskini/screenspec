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
        <Title order={2}>Welcome</Title>
      </header>
      <main style={{ gridArea: 'main' }}>
        <Card padding="lg">
          <Button variant="filled">Continue</Button>
          <Button variant="light">Cancel</Button>
        </Card>
      </main>
    </div>
  );
}
