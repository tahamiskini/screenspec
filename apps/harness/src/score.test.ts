import path from 'node:path';
import type { Spec } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { parseScreenTsx, scoreRun } from './index.ts';
import { loadDesignSystemNames } from './runner/design-system-names.ts';
import { mantine, readGoldenTsx, readScreen } from './testing/design-systems.ts';

const catalogs = path.resolve(import.meta.dirname, '../../../catalogs');
const names = await loadDesignSystemNames(catalogs, 'mantine@9.9.0', 'mantine');

function score(name: string, source: string) {
  const { screen, issues } = parseScreenTsx(source, mantine);
  return {
    ...scoreRun(readScreen(name), screen, {
      catalog: mantine.catalog,
      ...(names ? { names } : {}),
    }),
    parseIssues: issues,
  };
}

/** Replaces text in the golden export, failing if the text is not there so a case can't silently test nothing. */
function edit(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`Fixture does not contain ${from}`);
  return source.replace(from, to);
}

type Check = 'full' | 'less';

interface Case {
  name: string;
  change: (login: string) => string;
  /** Scores not listed must be 100. */
  expected: Partial<Record<'components' | 'props' | 'invalidProps' | 'spacing', Check>>;
  difference: RegExp;
}

const login = readGoldenTsx('login');

describe('scoreRun on a changed login screen', () => {
  it.each<Case>([
    {
      name: 'a wrong component',
      change: (source) =>
        edit(
          edit(
            source,
            '<Button variant="light">Cancel</Button>',
            '<Badge variant="light">Cancel</Badge>',
          ),
          'Button, Card',
          'Badge, Button, Card',
        ),
      expected: { components: 'less' },
      difference: /Cancel/,
    },
    {
      name: 'a missing node',
      change: (source) => edit(source, '            <Button variant="light">Cancel</Button>\n', ''),
      expected: { components: 'less' },
      difference: /missing.*Cancel/,
    },
    {
      name: 'an extra node',
      change: (source) =>
        edit(
          edit(
            source,
            '<Button>Sign in</Button>',
            '<Button>Sign in</Button><Text>Forgot it?</Text>',
          ),
          'Button, Card',
          'Button, Card, Text',
        ),
      expected: { components: 'less' },
      difference: /extra.*Forgot/,
    },
    {
      name: 'a wrong prop value',
      change: (source) => edit(source, 'variant="light"', 'variant="outline"'),
      expected: { props: 'less' },
      difference: /variant/,
    },
    {
      name: 'a wrong text',
      change: (source) => edit(source, '>Sign in<', '>Log in<'),
      expected: { props: 'less' },
      difference: /Sign in/,
    },
    {
      name: 'a variant that compiles but does not exist',
      change: (source) => edit(source, 'variant="light"', 'variant="neon"'),
      expected: { props: 'less', invalidProps: 'less' },
      difference: /neon/,
    },
    {
      name: 'a prop that does not exist',
      change: (source) => edit(source, '<Button>Sign in', '<Button glow>Sign in'),
      expected: { props: 'less', invalidProps: 'less' },
      difference: /glow/,
    },
    {
      name: 'a stack with the wrong gap',
      change: (source) => edit(source, 'gap={8}', 'gap={24}'),
      expected: { spacing: 'less' },
      difference: /gap/,
    },
    {
      name: 'a stack with a gap off the scale',
      change: (source) => edit(source, 'gap={8}', 'gap={12}'),
      expected: { spacing: 'less' },
      difference: /gap expected 8, got 12/,
    },
    {
      name: 'a stack with the wrong direction',
      change: (source) =>
        edit(source, '<Group gap={8} align="stretch" wrap="nowrap">', '<Stack gap={8}>')
          .replace('</Group>', '</Stack>')
          .replace('Button, Card, Group', 'Button, Card, Stack'),
      expected: { spacing: 'less' },
      difference: /direction/,
    },
  ])('$name', ({ change, expected, difference }) => {
    const result = score('login', change(login));
    for (const key of ['components', 'props', 'invalidProps', 'spacing'] as const) {
      if (expected[key] === 'less') expect(result[key], key).toBeLessThan(100);
      else expect(result[key], key).toBe(100);
    }
    expect(result.differences.join('\n')).toMatch(difference);
  });
});

describe('scoreRun on code an agent wrote by hand', () => {
  /** Team members, written the way an agent tends to: plain divs, a wrapper component, a data constant. */
  const handWritten = `
import { Badge, Button, Card, Checkbox, Select, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { useState } from 'react';

const roles = ['Viewer', 'Editor', 'Admin'];

function Page({ children }: { children: React.ReactNode }) {
  return <div className="page">{children}</div>;
}

export default function TeamMembers() {
  const [name, setName] = useState('');
  return (
    <Page>
      <div className="grid">
        <header>
          <Title order={2}>Team members</Title>
          <Text size="sm">Invite people and choose what they can change.</Text>
        </header>
        <aside>
          <Card withBorder padding="lg">
            <Stack gap={8}>
              <Title order={4}>Invite someone</Title>
              <TextInput label="Full name" required placeholder="Ada Lovelace" value={name} onChange={(e) => setName(e.target.value)} />
              <TextInput label="Email" description="We send the invite here." required placeholder="ada@example.com" />
              <Select label="Role" data={roles} defaultValue="Viewer" />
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
                  <Table.Th>Name</Table.Th>
                  <Table.Th>Role</Table.Th>
                  <Table.Th>Status</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td>Ada Lovelace</Table.Td>
                  <Table.Td>Admin</Table.Td>
                  <Table.Td><Badge color="green" variant="light">Active</Badge></Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>Grace Hopper</Table.Td>
                  <Table.Td>Editor</Table.Td>
                  <Table.Td><Badge color="green" variant="light">Active</Badge></Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>Alan Turing</Table.Td>
                  <Table.Td>Viewer</Table.Td>
                  <Table.Td><Badge color="yellow" size="sm" variant="light">Invited</Badge></Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Card>
        </main>
      </div>
    </Page>
  );
}
`;

  it('lifts plain divs and wrapper components, ignores prop order and event handlers', () => {
    const result = score('team-members', handWritten);
    expect(result.parseIssues).toEqual([]);
    expect(result.components).toBe(100);
  });

  it('reads a data constant, and scores state-bound props as a mismatch without an invalid-prop penalty', () => {
    const result = score('team-members', handWritten);
    expect(result.props).toBeLessThan(100);
    expect(result.differences.join('\n')).not.toMatch(/Select.*data/);
    expect(result.differences.join('\n')).toMatch(/TextInput.*value/);
    expect(result.invalidProps).toBe(100);
    expect(result.offCatalog).toBe(1);
    expect(result.differences).toContain('off-catalog prop value on TextInput');
    expect(result.spacing).toBe(100);
  });

  it('matches a file with no region elements against the regions in reading order', () => {
    const flat = `
import { Button, Card, Title } from '@mantine/core';
export default function Screen() {
  return (
    <div>
      <Title order={2}>Welcome back</Title>
      <Card>
        <Button>Sign in</Button>
      </Card>
    </div>
  );
}`;
    const result = score('login', flat);
    expect(result.components).toBeGreaterThan(50);
    expect(result.components).toBeLessThan(100);
  });
});

describe('scoreRun results', () => {
  it('leaves a place for the build gate, not run yet', () => {
    const result = score('login', login);
    expect(result.builds).toBe('not-run');
  });

  it('scores a screen with nothing in it', () => {
    const result = score('login', 'export default function Screen() { return <div />; }');
    expect(result).toMatchObject({ components: 0, spacing: 0 });
  });

  it('reports a file with no component instead of throwing', () => {
    const result = score('login', 'export const answer = 42;');
    expect(result.parseIssues.map((issue) => issue.code)).toEqual(['no_screen_component']);
    expect(result.components).toBe(0);
  });
});

describe('the spacing score', () => {
  const stackless = `
import { Button, Card, Title } from '@mantine/core';
export default function Screen() {
  return (
    <div>
      <header><Title order={2}>Welcome back</Title></header>
      <main><Card><Button>Sign in</Button><Button variant="light">Cancel</Button></Card></main>
    </div>
  );
}
`;

  /** A design without stacks: the login screen with its Group taken out. */
  function withoutStack(): Spec {
    return {
      ...readScreen('login'),
      regions: {
        header: [
          {
            id: 'n1',
            component: 'Title',
            props: { order: 2 },
            slots: { children: ['Welcome back'] },
          },
        ],
        main: [
          {
            id: 'n2',
            component: 'Card',
            slots: {
              children: [
                { id: 'n3', component: 'Button', slots: { children: ['Sign in'] } },
                {
                  id: 'n4',
                  component: 'Button',
                  props: { variant: 'light' },
                  slots: { children: ['Cancel'] },
                },
              ],
            },
          },
        ],
      },
    };
  }

  function scoreStackless(source: string) {
    const { screen } = parseScreenTsx(source, mantine);
    return scoreRun(withoutStack(), screen, { catalog: mantine.catalog });
  }

  it.each([
    {
      name: 'no stacks in the design and none in the code',
      score: () => scoreStackless(stackless).spacing,
      expected: 100,
    },
    {
      name: 'no stacks in the design and one extra stack',
      score: () =>
        scoreStackless(
          edit(
            edit(stackless, '<Card>', '<Card><Stack gap={8}>'),
            '</Card>',
            '</Stack></Card>',
          ).replace('Button, Card', 'Button, Card, Stack'),
        ).spacing,
      expected: 95,
    },
    {
      name: 'every stack matching',
      score: () => score('login', login).spacing,
      expected: 100,
    },
    {
      name: 'one matching stack and one extra stack',
      score: () =>
        score(
          'login',
          edit(
            edit(login, '<Card>', '<Stack gap={24}><Card>'),
            '</Card>',
            '</Card></Stack>',
          ).replace('Button, Card', 'Button, Card, Stack'),
        ).spacing,
      expected: 95,
    },
    {
      name: 'a missing stack: all its fields are wrong',
      score: () =>
        score(
          'login',
          edit(login, '<Group gap={8} align="stretch" wrap="nowrap">', '<div>').replace(
            '</Group>',
            '</div>',
          ),
        ).spacing,
      expected: 0,
    },
  ])('$name', ({ score: run, expected }) => {
    expect(run()).toBe(expected);
  });
});

describe('off-catalog names are not invalid props', () => {
  const login = readGoldenTsx('login');

  it('loads the full names: Mantine components and style props beyond the catalog', () => {
    expect(names?.components.has('Paper')).toBe(true);
    expect(names?.components.has('NativeSelect')).toBe(true);
    expect(names?.components.has('Foo')).toBe(false);
    expect(names?.props.TextInput?.has('mb')).toBe(true);
    expect(names?.props.TextInput?.has('nonsense')).toBe(false);
  });

  it.each([
    {
      name: 'a real component the catalog lacks',
      change: (source: string) =>
        edit(
          edit(source, '<Button variant="light">Cancel</Button>', '<Paper>Cancel</Paper>'),
          'Button,',
          'Button, Paper,',
        ),
      offCatalog: ['off-catalog Paper'],
      invalid: 100,
    },
    {
      name: 'a style prop the catalog lacks',
      change: (source: string) =>
        edit(source, '<Button variant="light">', '<Button mb="xs" variant="light">'),
      offCatalog: ['off-catalog prop mb on Button'],
      invalid: 100,
    },
    {
      name: 'a component that does not exist',
      change: (source: string) =>
        edit(
          edit(source, '<Button variant="light">Cancel</Button>', '<Foo>Cancel</Foo>'),
          'Button,',
          'Button, Foo,',
        ),
      offCatalog: [],
      invalid: 90,
    },
    {
      name: 'a bad enum value on a prop the catalog has',
      change: (source: string) =>
        edit(source, '<Button variant="light">', '<Button variant="neon">'),
      offCatalog: [],
      invalid: 90,
    },
    {
      name: 'a prop that exists nowhere',
      change: (source: string) =>
        edit(source, '<Button variant="light">', '<Button wobble variant="light">'),
      offCatalog: [],
      invalid: 90,
    },
  ])('$name', ({ change, offCatalog, invalid }) => {
    const result = score('login', change(login));
    expect(result.invalidProps).toBe(invalid);
    expect(result.differences.filter((line) => line.startsWith('off-catalog'))).toEqual(offCatalog);
    expect(result.offCatalog).toBe(offCatalog.length);
  });

  it('takes no points for a prop TypeScript accepts, such as an HTML attribute', () => {
    const source = edit(login, '<Button variant="light">', '<Button wobble variant="light">');
    const result = scoreRun(readScreen('login'), parseScreenTsx(source, mantine).screen, {
      catalog: mantine.catalog,
      builds: { typecheck: true, build: true },
      ...(names ? { names } : {}),
    });
    expect(result).toMatchObject({ invalidProps: 100, offCatalog: 1 });
  });

  it('counts everything as invalid when no names are given', () => {
    const { screen } = parseScreenTsx(
      edit(login, '<Button variant="light">', '<Button mb="xs" variant="light">'),
      mantine,
    );
    const result = scoreRun(readScreen('login'), screen, { catalog: mantine.catalog });
    expect(result.invalidProps).toBe(90);
    expect(result.offCatalog).toBe(0);
  });
});
