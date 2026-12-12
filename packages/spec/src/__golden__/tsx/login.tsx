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
        <Title order={2}>Welcome</Title>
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
        <Card padding="lg">
          <Button variant="filled">Continue</Button>
          <Button variant="light">Cancel</Button>
        </Card>
      </main>
    </div>
  );
}
