/**
 * Screens written the way an agent writes them, with constants, `.map`, helper components and `cn()`
 * instead of the exporter's flat JSX. Where the code is equivalent to the saved screen, every score is 100.
 */
import { describe, expect, it } from 'vitest';
import { parseScreenTsx, scoreRun } from './index.ts';
import { mantine, readScreen, shadcn } from './testing/design-systems.ts';

const teamMembers = `
import { Badge, Button, Card, Checkbox, Select, Stack, Table, Text, TextInput, Title } from '@mantine/core';

const roles = ['Viewer', 'Editor', 'Admin'] as const;

const members = [
  { name: 'Ada Lovelace', role: 'Admin', status: 'Active', color: 'green' },
  { name: 'Grace Hopper', role: 'Editor', status: 'Active', color: 'green' },
  { name: 'Alan Turing', role: 'Viewer', status: 'Invited', color: 'yellow', size: 'sm' },
] satisfies { name: string; role: string; status: string; color: string; size?: string }[];

export default function TeamMembers() {
  return (
    <div className="grid">
      <header>
        <Title order={2}>Team members</Title>
        <Text size="sm">Invite people and choose what they can change.</Text>
      </header>
      <aside>
        <Card withBorder padding="lg">
          <Stack gap={8}>
            <Title order={4}>Invite someone</Title>
            <TextInput label="Full name" placeholder="Ada Lovelace" required />
            <TextInput label="Email" placeholder="ada@example.com" description="We send the invite here." required />
            <Select label="Role" data={[...roles]} defaultValue={roles[0]} />
            <Checkbox label="Send a welcome email" />
            <Button fullWidth>Send invite</Button>
          </Stack>
        </Card>
      </aside>
      <main>
        <Card withBorder>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                {['Name', 'Role', 'Status'].map((heading) => (
                  <Table.Th key={heading}>{heading}</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {members.map(({ name, role, status, color, size }) => (
                <Table.Tr key={name}>
                  <Table.Td>{name}</Table.Td>
                  <Table.Td>{role}</Table.Td>
                  <Table.Td>
                    <Badge color={color} variant="light" size={size}>
                      {status}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>
      </main>
    </div>
  );
}
`;

const projectDashboard = `
import { Badge, Button, Card, Checkbox, Group, PasswordInput, Select, Stack, Table, Text, TextInput, Title } from '@mantine/core';

const ranges = ['Last 7 days', 'Last 30 days', 'This quarter', 'This year'];
const teams = ['All teams', 'Design', 'Engineering', 'Growth'];
const roles = ['Viewer', 'Editor', 'Admin'];

const stats = [
  { label: 'Monthly revenue', value: '$48,200', delta: '+12%', color: 'green' },
  { label: 'Active projects', value: '24', delta: '+3', color: 'blue' },
  { label: 'Open issues', value: '17', delta: '-5', color: 'teal' },
  { label: 'Churn', value: '2.1%', delta: '+0.4%', color: 'red' },
];

const projects = [
  { name: 'Checkout redesign', owner: 'Ada Lovelace', status: 'On track', color: 'green', progress: 72 },
  { name: 'Mobile onboarding', owner: 'Grace Hopper', status: 'At risk', color: 'yellow', progress: 41 },
  { name: 'Billing migration', owner: 'Alan Turing', status: 'Blocked', color: 'red', progress: 18 },
  { name: 'Search relevance', owner: 'Katherine Johnson', status: 'On track', color: 'green', progress: 86 },
  { name: 'Q3 analytics report', owner: 'Edsger Dijkstra', status: 'Done', color: 'gray', progress: 100 },
];

function StatCard({ label, value, delta, color }: { label: string; value: string; delta: string; color: string }) {
  return (
    <Card withBorder padding="lg" radius="md">
      <Stack gap={4}>
        <Text size="sm">{label}</Text>
        <Group gap={8} align="center" wrap="nowrap">
          <Title order={3}>{value}</Title>
          <Badge color={color} variant="light">{delta}</Badge>
        </Group>
      </Stack>
    </Card>
  );
}

export default function ProjectDashboard() {
  const projectCount = projects.length;
  return (
    <div className="layout">
      <header>
        <Group gap={24} align="center" justify="space-between" wrap="nowrap">
          <Stack gap={4}>
            <Title order={2}>Acme workspace</Title>
            <Text size="sm">Projects, revenue and team at a glance. Updated 5 minutes ago.</Text>
          </Stack>
          <Group gap={8} align="center" wrap="nowrap">
            <Button variant="default">Export CSV</Button>
            <Button variant="filled">New project</Button>
          </Group>
        </Group>
      </header>
      <aside>
        <Card withBorder padding="lg" radius="md">
          <Stack gap={16}>
            <Title order={4}>Filters</Title>
            <Select label="Date range" data={ranges} defaultValue={ranges[1]} />
            <Select label="Team" data={teams} defaultValue={teams[0]} />
            <Stack gap={8}>
              <Checkbox label="Only my projects" />
              <Checkbox label="Include archived" />
            </Stack>
            <Button fullWidth variant="light">Apply filters</Button>
          </Stack>
        </Card>
        <Card withBorder padding="lg" radius="md">
          <Stack gap={8} align="flex-start">
            <Group gap={8} align="center" wrap="nowrap">
              <Title order={4}>Storage</Title>
              <Badge color="orange" variant="light">82% used</Badge>
            </Group>
            <Text size="sm">41 of 50 GB used. Archive old exports or upgrade your plan.</Text>
            <Button variant="subtle" size="compact-sm">Manage storage</Button>
          </Stack>
        </Card>
      </aside>
      <main>
        <Group gap={16} align="stretch" wrap="nowrap" grow>
          {stats.map((stat) => (
            <StatCard key={stat.label} {...stat} />
          ))}
        </Group>
        <Card withBorder padding="lg" radius="md">
          <Card.Section withBorder inheritPadding>
            <Group gap={8} align="center" wrap="nowrap">
              <Title order={4}>Recent projects</Title>
              <Badge color="gray" variant="light">{projectCount} projects</Badge>
            </Group>
          </Card.Section>
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Project</Table.Th>
                <Table.Th>Owner</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Progress</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {projects.map((project) => (
                <Table.Tr key={project.name}>
                  <Table.Td>{project.name}</Table.Td>
                  <Table.Td>{project.owner}</Table.Td>
                  <Table.Td>
                    <Badge color={project.color} variant="light">{project.status}</Badge>
                  </Table.Td>
                  <Table.Td>{project.progress}%</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>
        <Card withBorder padding="lg" radius="md">
          <Stack gap={16}>
            <Stack gap={4}>
              <Title order={4}>Invite a teammate</Title>
              <Text size="sm">They get an email with a link to join the workspace.</Text>
            </Stack>
            <Group gap={16} align="flex-start" wrap="nowrap" grow>
              <TextInput label="Full name" placeholder="Ada Lovelace" required />
              <TextInput label="Email" placeholder="ada@example.com" description="We send the invite here." required />
            </Group>
            <Select label="Role" data={roles} defaultValue="Editor" />
            <PasswordInput label="Temporary password" placeholder="At least 12 characters" />
            <Checkbox label="Send a welcome email" />
            <Group gap={8} align="center" justify="flex-end" wrap="nowrap">
              <Button variant="default">Cancel</Button>
              <Button>Send invite</Button>
            </Group>
          </Stack>
        </Card>
      </main>
    </div>
  );
}
`;

const shadcnLogin = `
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldProps extends React.ComponentProps<typeof Input> {
  label: string;
}

function Field({ label, id, className, ...props }: FieldProps) {
  return (
    <div className={cn('flex', 'flex-col', 'gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} />
    </div>
  );
}

export default function Login() {
  return (
    <div className="mx-auto w-full max-w-sm">
      <Card>
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
        </CardHeader>
        <CardContent>
          <form className={cn('flex flex-col', 'gap-4')}>
            <Field id="email" label="Email" type="email" placeholder="you@example.com" />
            <Field id="password" label="Password" type="password" />
          </form>
        </CardContent>
        <CardFooter>
          <Button>Sign in</Button>
        </CardFooter>
      </Card>
    </div>
  );
}
`;

describe('agent-style code that is equivalent to a saved screen', () => {
  it.each([
    ['team-members', teamMembers, mantine],
    ['project-dashboard', projectDashboard, mantine],
    ['shadcn-login', shadcnLogin, shadcn],
  ])('%s scores 100 on components, props and spacing', (name, source, design) => {
    const { screen, issues } = parseScreenTsx(source, design);
    const score = scoreRun(readScreen(name), screen, { catalog: design.catalog });
    expect(issues).toEqual([]);
    expect(score.differences).toEqual([]);
    expect(score).toMatchObject({ components: 100, props: 100, invalidProps: 100, spacing: 100 });
  });
});
