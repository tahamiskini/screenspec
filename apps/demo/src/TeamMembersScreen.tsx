import {
  Badge,
  Button,
  Card,
  Checkbox,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';

/**
 * The "Team members" screen from Screen Builder (mantine 9.9.0).
 * Layout sidebar: header, sidebar, main. Events, data and routing are left to connect.
 */
export function TeamMembersScreen() {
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
        <Title order={2}>Team members</Title>
        <Text size="sm">Invite people and choose what they can change.</Text>
      </header>
      <aside
        style={{
          gridArea: 'sidebar',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Card padding="lg" withBorder>
          <Stack gap={8}>
            <Title order={4}>Invite someone</Title>
            <TextInput placeholder="Ada Lovelace" required label="Full name" />
            <TextInput
              placeholder="ada@example.com"
              required
              description="We send the invite here."
              label="Email"
            />
            <Select data={['Viewer', 'Editor', 'Admin']} defaultValue="Viewer" label="Role" />
            <Checkbox label="Send a welcome email" />
            <Button fullWidth>Send invite</Button>
          </Stack>
        </Card>
      </aside>
      <main
        style={{
          gridArea: 'main',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Card withBorder>
          <Table highlightOnHover striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Name</Table.Th>
                <Table.Th>Role</Table.Th>
                <Table.Th>Status</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr>
                <Table.Td>Ada Lovelace</Table.Td>
                <Table.Td>Admin</Table.Td>
                <Table.Td>
                  <Badge color="green" variant="light">
                    Active
                  </Badge>
                </Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td>Grace Hopper</Table.Td>
                <Table.Td>Editor</Table.Td>
                <Table.Td>
                  <Badge color="green" variant="light">
                    Active
                  </Badge>
                </Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td>Alan Turing</Table.Td>
                <Table.Td>Viewer</Table.Td>
                <Table.Td>
                  <Badge color="yellow" size="sm" variant="light">
                    Invited
                  </Badge>
                </Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </Table>
        </Card>
      </main>
    </div>
  );
}
