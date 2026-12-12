import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Catalog } from '@screen-builder/catalog';
import { createLookupValidator, createMemoryStore } from '@screen-builder/screens-store';
import type { Spec } from '@screen-builder/spec';
import { acmeCatalog, acmeSpec } from '@screen-builder/spec/testing';
import { describe, expect, it } from 'vitest';
import catalogJson from '../../../catalogs/mantine@9.9.0/catalog.json' with { type: 'json' };
import { findCatalog } from './catalog-set.ts';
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

const spaced: Spec = {
  ...login,
  name: 'Spaced',
  regions: {
    main: [
      {
        id: 'n1',
        component: '@stack',
        props: { gap: 'sm' },
        slots: { children: [{ id: 'n2', component: 'Button', slots: { children: ['Go'] } }] },
      },
    ],
  },
};

interface ConnectOptions {
  readonly catalogs?: readonly Catalog[];
  readonly files?: Record<string, string>;
}

/** A server over the given catalogs (default: Mantine) and screens, with a client connected to it. */
async function connect({
  catalogs = [catalog],
  files = { login: JSON.stringify(login), draft: JSON.stringify(draft) },
}: ConnectOptions = {}) {
  const store = createMemoryStore(
    files,
    createLookupValidator((id) => findCatalog(catalogs, id)),
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer({ catalogs, store }).connect(serverSide);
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

  it('describes a stack in Markdown and writes it as a div in TSX (the server has no component map)', async () => {
    const { call, callText } = await connect({
      files: { login: JSON.stringify(login), spaced: JSON.stringify(spaced) },
    });
    expect((await call('get_screen', { name: 'spaced' })).data.issues).toEqual([]);
    expect(await callText('get_screen', { name: 'spaced', format: 'markdown' })).toContain(
      '- **@stack** `gap="sm"` (a vertical stack, 8px gap)',
    );
    expect(await callText('get_screen', { name: 'spaced', format: 'tsx' })).toContain(
      "<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>",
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
      '@stack',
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

  it('mentions @stack in the server instructions', async () => {
    const { client } = await connect();
    expect(client.getInstructions()).toContain('@stack');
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

describe('MCP server with several design systems', () => {
  const home = acmeSpec;
  const gone: Spec = {
    ...acmeSpec,
    name: 'Gone',
    designSystem: { name: 'acme', version: '2.0.0' },
  };
  const files = {
    login: JSON.stringify(login),
    draft: JSON.stringify(draft),
    home: JSON.stringify(home),
    gone: JSON.stringify(gone),
  };
  const both = () => connect({ catalogs: [catalog, acmeCatalog], files });

  it('names every design system in its instructions and tool descriptions', async () => {
    const { client } = await both();
    expect(client.getInstructions()).toContain('mantine 9.9.0');
    expect(client.getInstructions()).toContain('acme 1.0.0');
    const { tools } = await client.listTools();
    const getComponentTool = tools.find((tool) => tool.name === 'get_component');
    expect(getComponentTool?.description).toContain('acme 1.0.0, mantine 9.9.0');
    expect(JSON.stringify(getComponentTool?.inputSchema)).toContain('designSystem');
  });

  it('lists each screen with its design system, checked against its own catalog', async () => {
    const { data } = await (await both()).call('list_screens');
    expect(
      data.map((screen: Record<string, unknown>) => [
        screen.name,
        screen.designSystem,
        screen.issueCount,
      ]),
    ).toEqual([
      ['draft', { name: 'mantine', version: '9.9.0' }, 1],
      ['gone', { name: 'acme', version: '2.0.0' }, 1],
      ['home', { name: 'acme', version: '1.0.0' }, 0],
      ['login', { name: 'mantine', version: '9.9.0' }, 0],
    ]);
  });

  it('never reports a catalog mismatch for a screen of a loaded design system', async () => {
    const { call } = await both();
    for (const name of ['home', 'login']) {
      expect((await call('get_screen', { name })).data.issues).toEqual([]);
    }
  });

  it('reports a screen whose catalog is not loaded as an issue, not an error', async () => {
    const { call, callText } = await both();
    const { isError, data } = await call('get_screen', { name: 'gone' });
    expect(isError).toBe(false);
    expect(data.issues).toEqual([
      expect.objectContaining({
        path: 'designSystem',
        message: expect.stringContaining('no catalog acme@2.0.0 is loaded'),
      }),
    ]);
    expect(await callText('get_screen', { name: 'gone', format: 'markdown' })).toContain(
      'acme@2.0.0',
    );
    expect(await callText('get_screen', { name: 'gone', format: 'tsx' })).toMatch(
      /^\/\* Imports are missing: no catalog acme@2\.0\.0 is loaded/,
    );
  });

  it('writes TSX imports from the screen’s own catalog, one per module', async () => {
    const tsx = await (await both()).callText('get_screen', { name: 'home', format: 'tsx' });
    expect(tsx).toContain("import { Heading, Panel } from '@acme/ui';");
    expect(tsx).toContain("import { Chip } from '@acme/ui/chip';");
  });

  it('validates a spec against the catalog it names', async () => {
    const { call } = await both();
    expect((await call('validate_spec', { spec: home })).data).toEqual({ valid: true, issues: [] });
    expect((await call('validate_spec', { spec: login })).data.valid).toBe(true);
    const wrong = await call('validate_spec', { spec: { ...home, regions: login.regions } });
    expect(wrong.data.issues[0].code).toBe('unknown_component');
    const missing = await call('validate_spec', { spec: gone });
    expect(missing.isError).toBe(false);
    expect(missing.data).toEqual({
      valid: false,
      issues: [expect.objectContaining({ path: 'designSystem' })],
    });
  });

  it('needs designSystem for components, and lists the choices when it is left out', async () => {
    const { call } = await both();
    for (const tool of ['list_components', 'get_component']) {
      const { isError, data } = await call(tool, { name: 'Button' });
      expect(isError).toBe(true);
      expect(data.code).toBe('design_system_required');
      expect(data.message).toContain('acme@1.0.0, mantine@9.9.0');
    }
  });

  it.each([
    ['a bare name', 'acme', "import { Chip } from '@acme/ui/chip';", 'Chip'],
    ['a name and version', 'mantine@9.9.0', "import { Button } from '@mantine/core';", 'Button'],
  ])('describes a component of %s', async (_label, designSystem, importLine, name) => {
    const { call } = await both();
    const { isError, data } = await call('get_component', { name, designSystem });
    expect(isError).toBe(false);
    expect(data.import).toBe(importLine);
    expect(data.designSystem).toBe(designSystem.includes('@') ? designSystem : 'acme@1.0.0');
  });

  it.each([['mantine'], ['acme']])('describes @stack for %s alike', async (designSystem) => {
    const { call } = await both();
    const { isError, data } = await call('get_component', { name: '@stack', designSystem });
    expect(isError).toBe(false);
    expect(data.name).toBe('@stack');
    expect(data.category).toBe('Layout');
    expect(data.props.gap).toEqual(
      expect.objectContaining({ values: ['none', 'xs', 'sm', 'md', 'lg', 'xl'], default: 'md' }),
    );
    expect(data.props.direction.values).toEqual(['column', 'row']);
    expect(data.props.wrap.type).toBe('boolean');
    expect(data.slots.children.accepts).toBe('any');
    expect(data.import).toContain('built in');
  });

  it('lists the components of the chosen design system only', async () => {
    const { call } = await both();
    const { data } = await call('list_components', { designSystem: 'acme' });
    expect(data.map((component: { name: string }) => component.name)).toEqual([
      'Panel',
      'Heading',
      'Chip',
      '@stack',
    ]);
  });

  it('suggests a component only from the chosen design system', async () => {
    const { call } = await both();
    const { isError, data } = await call('get_component', { name: 'Button', designSystem: 'acme' });
    expect(isError).toBe(true);
    expect(data.code).toBe('unknown_component');
    expect(data.message).toContain('Components: Panel, Heading, Chip, @stack.');
  });

  it('rejects a design system that is not loaded, listing the ones that are', async () => {
    const { isError, data } = await (await both()).call('list_components', {
      designSystem: 'acme@9.9.9',
    });
    expect(isError).toBe(true);
    expect(data.code).toBe('unknown_design_system');
    expect(data.message).toContain('Loaded: acme@1.0.0, mantine@9.9.0');
  });

  it('takes the newest version of a design system for a bare name', async () => {
    const acme2: Catalog = {
      ...acmeCatalog,
      designSystem: { ...acmeCatalog.designSystem, version: '1.10.0' },
    };
    const { call } = await connect({ catalogs: [acmeCatalog, acme2], files: {} });
    // Two versions of one design system: nothing to choose between by name, so it can be left out.
    const { data } = await call('get_component', { name: 'Chip' });
    expect(data.designSystem).toBe('acme@1.10.0');
    expect(
      (await call('get_component', { name: 'Chip', designSystem: 'acme@1.0.0' })).data.designSystem,
    ).toBe('acme@1.0.0');
  });
});

describe('MCP server with a single catalog', () => {
  it('works without designSystem, as before', async () => {
    const { call } = await connect({ catalogs: [catalog] });
    expect((await call('get_component', { name: 'Button' })).isError).toBe(false);
    expect((await call('list_components')).isError).toBe(false);
  });

  it('flags a screen of a design system that is not loaded', async () => {
    const files = { home: JSON.stringify(acmeSpec) };
    const { call } = await connect({ catalogs: [catalog], files });
    expect((await call('get_screen', { name: 'home' })).data.issues).toEqual([
      expect.objectContaining({
        path: 'designSystem',
        message: expect.stringContaining('Loaded: mantine@9.9.0'),
      }),
    ]);
  });
});
