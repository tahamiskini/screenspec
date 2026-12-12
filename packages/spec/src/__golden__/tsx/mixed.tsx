import { Button, Card, Table, Title } from '@mantine/core';

/**
 * The "Mixed" screen from Screen Builder (mantine 9.9.0).
 * Layout sidebar: header, sidebar, main. Events, data and routing are left to connect.
 */
export function MixedScreen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header header" "sidebar main"',
        gridTemplateColumns: '240px minmax(0, 1fr)',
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
        <Title order={1}>Mixed</Title>
      </header>
      <aside
        style={{
          gridArea: 'sidebar',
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
          Intro text
          <Button
            fullWidth
            color="red"
            gradient={{ from: 'blue', to: 'cyan' }}
            leftSection={<Title>Icon</Title>}
          >
            Save
            now
          </Button>
          <Table>
            <Table.Tr label={'Row "1"'} />
          </Table>
        </Card>
      </main>
    </div>
  );
}
