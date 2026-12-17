import { Alert, Button, Card, TextField } from '@acme/design-system';

/**
 * The "Acme sign up" screen from Screen Builder (acme 1.0.0-5a24c429).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function AcmeSignUpScreen() {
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
          <Card.Header>Create your account</Card.Header>
          <Card.Body>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <TextField placeholder="Ada Lovelace" label="Full name" />
              <TextField
                placeholder="ada@analytical.engine"
                description="We only use it to confirm your account."
                label="Work email"
              />
              <Alert title="Free for 14 days" tone="info">
                No credit card needed.
              </Alert>
            </div>
          </Card.Body>
          <Card.Footer>
            <Button variant="ghost">Cancel</Button>
            <Button>Create account</Button>
          </Card.Footer>
        </Card>
      </main>
    </div>
  );
}
