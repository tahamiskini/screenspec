import { Alert, Badge, Button, Card } from '@acme/design-system';

/**
 * The "Acme account" screen from Screen Builder (acme 1.0.0-5a24c429).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function AcmeAccountScreen() {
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
        <Alert title="Your card expires soon" tone="warning">
          Update your payment method before 1 March to keep the Team plan.
        </Alert>
        <Card>
          <Card.Header>Billing and plan</Card.Header>
          <Card.Body>
            <div style={{ display: 'flex', flexDirection: 'row', gap: 16 }}>
              <Badge tone="info">Team plan</Badge>
              <Badge tone="success">Paid</Badge>
              <Badge tone="warning">Card expiring</Badge>
            </div>
          </Card.Body>
          <Card.Footer>
            <Button variant="primary">Update card</Button>
            <Button variant="secondary">Download invoices</Button>
            <Button variant="danger">Cancel plan</Button>
          </Card.Footer>
        </Card>
      </main>
    </div>
  );
}
