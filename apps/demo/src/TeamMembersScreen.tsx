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
 * The "Team members" screen (`screens/team-members.screen.json`), in the sidebar layout: a header above
 * a 240px sidebar and a main region. Render it inside a `MantineProvider`.
 */
export function TeamMembersScreen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header header" "sidebar main"',
        gridTemplateColumns: '240px minmax(0, 1fr)',
      }}
    >
      <header style={{ gridArea: 'header' }}>
        <Title order={2}>Team members</Title>
        <Text size="sm">Invite people and choose what they can change.</Text>
      </header>
      <aside style={{ gridArea: 'sidebar' }}>
        <Card withBorder padding="lg">
          <Stack gap={8}>
            <Title order={4}>Invite someone</Title>
            <TextInput label="Full name" placeholder="Ada Lovelace" required />
            <TextInput
              label="Email"
              description="We send the invite here."
              placeholder="ada@example.com"
              required
            />
            <Select label="Role" data={['Viewer', 'Editor', 'Admin']} defaultValue="Viewer" />
            <Checkbox label="Send a welcome email" />
            <Button fullWidth>Send invite</Button>
          </Stack>
        </Card>
      </aside>
      <main style={{ gridArea: 'main' }}>
        <Card withBorder>
          <Table striped highlightOnHover>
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
                  <Badge color="yellow" variant="light">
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
