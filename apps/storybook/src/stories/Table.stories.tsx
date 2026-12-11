import { Badge, Table } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Data display/Table',
  component: Table,
  subcomponents: {
    'Table.Thead': Table.Thead,
    'Table.Tbody': Table.Tbody,
    'Table.Tr': Table.Tr,
    'Table.Th': Table.Th,
    'Table.Td': Table.Td,
  },
  parameters: {
    docs: {
      description: {
        component:
          'Rows of records with the same columns, such as users or invoices. Build it from a head and a body, each holding rows of cells.',
      },
    },
  },
  args: {
    children: (
      <>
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
              <Badge variant="light">Active</Badge>
            </Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>Alan Turing</Table.Td>
            <Table.Td>Editor</Table.Td>
            <Table.Td>
              <Badge variant="light" color="gray">
                Invited
              </Badge>
            </Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </>
    ),
  },
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {};

export const Striped: Story = {
  args: { striped: true, highlightOnHover: true },
};

export const Bordered: Story = {
  args: { withTableBorder: true, withColumnBorders: true },
};
