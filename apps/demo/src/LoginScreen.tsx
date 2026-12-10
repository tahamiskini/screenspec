import { Button, Card, Title } from '@mantine/core';

/**
 * The "Login" screen (`screens/login.screen.json`), in the single-column layout: a header region above a
 * main region. Render it inside a `MantineProvider`.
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
