import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Catalog } from '@screen-builder/catalog';
import { createMemoryStore } from '@screen-builder/screens-store';
import { type Spec, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import catalogJson from '../../../catalogs/mantine@9.9.0/catalog.json' with { type: 'json' };
import { createServer } from './server.ts';

const catalog = catalogJson as unknown as Catalog;

const login: Spec = {
  specVersion: 1,
  designSystem: { name: 'mantine', version: '9.9.0' },
  name: 'Login',
  layout: 'single-column',
  regions: {
    header: [
      { id: 'n1', component: 'Title', props: { order: 2 }, slots: { children: ['Welcome back'] } },
    ],
    main: [
      {
        id: 'n2',
        component: 'Card',
        props: { withBorder: true },
        slots: { children: [{ id: 'n3', component: 'Button', slots: { children: ['Sign in'] } }] },
      },
    ],
  },
};

const draft: Spec = {
  ...login,
  name: 'Draft',
  regions: {
    main: [
      { id: 'n1', component: 'Button', props: { variant: 'filed' }, slots: { children: ['Go'] } },
    ],
  },
};

async function connect() {
  const store = createMemoryStore(
    { login: JSON.stringify(login), draft: JSON.stringify(draft) },
    (spec) => validate(spec, catalog),
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer({ catalog, store }).connect(serverSide);
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(clientSide);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content as { type: string; text: string }[];
    return { isError: result.isError === true, data: JSON.parse(first?.text ?? 'null') };
  };
  const callText = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content as { type: string; text: string }[];
    return first?.text ?? '';
  };
  return { client, call, callText };
}

describe('MCP server', () => {
  it('offers the five read-only tools and tells agents the flow', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'get_component',
      'get_screen',
      'list_components',
      'list_screens',
      'validate_spec',
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
    expect(client.getInstructions()).toContain('list_screens → get_screen');
  });

  it('lists screens with title, layout and issue count', async () => {
    const { call } = await connect();
    const { data } = await call('list_screens');
    expect(data).toEqual([
      expect.objectContaining({
        name: 'draft',
        title: 'Draft',
        layout: 'single-column',
        issueCount: 1,
      }),
      expect.objectContaining({
        name: 'login',
        title: 'Login',
        layout: 'single-column',
        issueCount: 0,
      }),
    ]);
  });

  it('returns a screen with its issues', async () => {
    const { call } = await connect();
    expect((await call('get_screen', { name: 'login' })).data).toEqual({
      name: 'login',
      spec: login,
      issues: [],
    });
    const { data } = await call('get_screen', { name: 'draft' });
    expect(data.issues).toEqual([
      expect.objectContaining({ code: 'invalid_value', suggestion: 'did you mean "filled"?' }),
    ]);
  });

  it('returns a screen as Markdown, with its issues', async () => {
    const { callText } = await connect();
    expect(await callText('get_screen', { name: 'login', format: 'markdown' })).toContain(
      '- **Card** `withBorder`\n  - **Button** "Sign in"',
    );
    expect(await callText('get_screen', { name: 'draft', format: 'markdown' })).toContain(
      '(did you mean "filled"?)',
    );
  });

  it('returns a screen as TSX with the real imports', async () => {
    const { callText } = await connect();
    const tsx = await callText('get_screen', { name: 'login', format: 'tsx' });
    expect(tsx).toContain("import { Button, Card, Title } from '@mantine/core';");
    expect(tsx).toContain('<Button>Sign in</Button>');
  });

  it('reports a missing screen as JSON whatever the format', async () => {
    const { call } = await connect();
    const { isError, data } = await call('get_screen', { name: 'logn', format: 'markdown' });
    expect(isError).toBe(true);
    expect(data.code).toBe('not_found');
  });

  it.each([
    ['logn', 'not_found', 'Did you mean "login"?'],
    ['../etc', 'invalid_name', 'not a valid screen name'],
  ])('explains a bad screen name: %s', async (name, code, hint) => {
    const { call } = await connect();
    const { isError, data } = await call('get_screen', { name });
    expect(isError).toBe(true);
    expect(data.code).toBe(code);
    expect(data.message).toContain(hint);
  });

  it('lists components briefly', async () => {
    const { call } = await connect();
    const { data } = await call('list_components');
    expect(data.map((component: { name: string }) => component.name).sort()).toEqual([
      'Badge',
      'Button',
      'Card',
      'CardSection',
      'Checkbox',
      'PasswordInput',
      'Select',
      'Table',
      'TableTbody',
      'TableTd',
      'TableTh',
      'TableThead',
      'TableTr',
      'Text',
      'TextInput',
      'Title',
    ]);
    expect(data.find((component: { name: string }) => component.name === 'Button')).toEqual(
      expect.objectContaining({
        category: 'Buttons',
        slots: expect.arrayContaining(['children']),
      }),
    );
  });

  it('describes a compound part with its dotted import and containment', async () => {
    const { call } = await connect();
    const { data } = await call('get_component', { name: 'TableTr' });
    expect(data.import).toBe("import { Table } from '@mantine/core';");
    expect(data.element).toBe('Table.Tr');
    expect(data.containment).toEqual({
      parents: ['TableThead', 'TableTbody'],
      children: ['TableTh', 'TableTd'],
    });
  });

  it('describes a component: import, allowed values and defaults', async () => {
    const { call } = await connect();
    const { data } = await call('get_component', { name: 'Button' });
    expect(data.import).toBe("import { Button } from '@mantine/core';");
    expect(data.props.variant.values).toContain('filled');
    expect(data.props.color.default).toBe('theme.primaryColor');
    expect(data.slots.children).toBeDefined();
  });

  it('suggests the closest component for a typo', async () => {
    const { call } = await connect();
    const { isError, data } = await call('get_component', { name: 'Buton' });
    expect(isError).toBe(true);
    expect(data).toEqual(
      expect.objectContaining({
        code: 'unknown_component',
        message: expect.stringContaining('"Button"'),
      }),
    );
  });

  it('validates a spec an agent sends', async () => {
    const { call } = await connect();
    expect((await call('validate_spec', { spec: login })).data).toEqual({
      valid: true,
      issues: [],
    });
    const { data } = await call('validate_spec', { spec: draft });
    expect(data.valid).toBe(false);
    expect(data.issues[0].path).toBe('regions.main[0].props.variant');
    expect((await call('validate_spec', { spec: 'not a spec' })).data.valid).toBe(false);
  });
});
