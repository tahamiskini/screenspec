import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Catalog, ComponentDef } from '@screen-builder/catalog';
import {
  createLookupValidator,
  createMemoryStore,
  listCatalogIds,
  readCatalog,
} from '@screen-builder/screens-store';
import type { Spec } from '@screen-builder/spec';
import { acmeCatalog, acmeSpec } from '@screen-builder/spec/testing';
import { describe, expect, it } from 'vitest';
import catalogJson from '../../../catalogs/mantine@9.9.0/catalog.json' with { type: 'json' };
import type { BrowserTools } from './browser.ts';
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
  readonly allowWrites?: boolean;
  readonly previewHtml?: string;
  readonly browser?: BrowserTools;
}

/** A server over the given catalogs (default: Mantine) and screens, with a client connected to it. */
async function connect({
  catalogs = [catalog],
  files = { login: JSON.stringify(login), draft: JSON.stringify(draft) },
  allowWrites = false,
  previewHtml,
  browser,
}: ConnectOptions = {}) {
  const store = createMemoryStore(
    files,
    createLookupValidator((id) => findCatalog(catalogs, id)),
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer({
    catalogs,
    store,
    allowWrites,
    ...(previewHtml !== undefined && { previewHtml }),
    ...(browser !== undefined && { browser }),
  }).connect(serverSide);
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
  return { client, call, callText, store };
}

const fixture = (name: string) =>
  new Uint8Array(
    readFileSync(path.join(import.meta.dirname, '../../screenshot/fixtures', `${name}.png`)),
  );

/** A browser that returns fixture pictures and records what it was asked for. */
function fakeBrowser(options: { design?: string; built?: string; error?: string } = {}) {
  const calls: string[] = [];
  const tools: BrowserTools = {
    async captureDesign(screen, width) {
      calls.push(`design ${screen.name} ${width}`);
      return options.error
        ? { ok: false, error: options.error }
        : { ok: true, value: fixture(options.design ?? 'base') };
    },
    async captureUrl(url, width) {
      calls.push(`url ${url} ${width}`);
      return { ok: true, value: fixture(options.built ?? 'base') };
    },
    async close() {},
  };
  return { tools, calls };
}

describe('MCP server browser tools (ADR 35)', () => {
  it('without a browser lists neither tool and does not mention compare_screen', async () => {
    const { client } = await connect();
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    expect(names).not.toContain('screenshot_screen');
    expect(names).not.toContain('compare_screen');
    expect(client.getInstructions()).not.toContain('compare_screen');
  });

  it('with a browser lists both, read-only, and mentions compare_screen in the instructions', async () => {
    const { client } = await connect({ browser: fakeBrowser().tools });
    const { tools } = await client.listTools();
    const shot = tools.find((tool) => tool.name === 'screenshot_screen');
    const compare = tools.find((tool) => tool.name === 'compare_screen');
    expect(shot?.annotations?.readOnlyHint).toBe(true);
    expect(compare?.annotations?.readOnlyHint).toBe(true);
    expect(shot?.inputSchema.required).toEqual(['name']);
    expect(compare?.inputSchema.required).toEqual(['name', 'url']);
    expect(client.getInstructions()).toContain('compare_screen');
  });

  it('screenshot_screen returns a PNG image part and a text line, at 1280 by default', async () => {
    const { tools, calls } = fakeBrowser();
    const { client } = await connect({ browser: tools });
    const result = await client.callTool({
      name: 'screenshot_screen',
      arguments: { name: 'login' },
    });
    expect(result.isError).toBeFalsy();
    const [picture, note] = result.content as {
      type: string;
      data?: string;
      mimeType?: string;
      text?: string;
    }[];
    expect(picture?.type).toBe('image');
    expect(picture?.mimeType).toBe('image/png');
    expect(Buffer.from(picture?.data ?? '', 'base64')).toEqual(Buffer.from(fixture('base')));
    expect(note?.text).toContain('login at 1280px');
    expect(calls).toEqual(['design login 1280']);
    await client.callTool({ name: 'screenshot_screen', arguments: { name: 'login', width: 375 } });
    expect(calls.at(-1)).toBe('design login 375');
  });

  it('refuses a width that is not offered, and an unknown screen', async () => {
    const { client } = await connect({ browser: fakeBrowser().tools });
    const width = await client.callTool({
      name: 'screenshot_screen',
      arguments: { name: 'login', width: 500 },
    });
    expect(width.isError).toBe(true);
    const missing = await client.callTool({
      name: 'screenshot_screen',
      arguments: { name: 'logn' },
    });
    expect(missing.isError).toBe(true);
    expect(JSON.stringify(missing.content)).toContain('not_found');
  });

  it('compare_screen passes when the pictures are the same', async () => {
    const { tools, calls } = fakeBrowser();
    const { client } = await connect({ browser: tools });
    const result = await client.callTool({
      name: 'compare_screen',
      arguments: { name: 'login', url: 'http://localhost:5173/login', width: 768 },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      pass: true,
      share: 0,
      width: 768,
      regions: [],
    });
    const [summary, picture] = result.content as {
      type: string;
      text?: string;
      mimeType?: string;
    }[];
    expect(summary?.text).toMatch(/^Pass: 0\.00% of pixels differ \(limit 1\.00%\)/);
    expect(picture).toMatchObject({ type: 'image', mimeType: 'image/png' });
    expect(calls).toEqual(['design login 768', 'url http://localhost:5173/login 768']);
  });

  it('compare_screen fails with the regions as numbers and in the text', async () => {
    const { client } = await connect({ browser: fakeBrowser({ built: 'block' }).tools });
    const result = await client.callTool({
      name: 'compare_screen',
      arguments: { name: 'login', url: 'https://example.test/login' },
    });
    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as {
      pass: boolean;
      share: number;
      threshold: number;
      regions: { x: number; y: number; width: number; height: number }[];
    };
    expect(data.pass).toBe(false);
    expect(data.share).toBeGreaterThan(data.threshold);
    expect(data.regions.length).toBeGreaterThan(0);
    const [region] = data.regions;
    const [summary] = result.content as { text: string }[];
    expect(summary?.text).toMatch(/^FAIL: /);
    expect(summary?.text).toContain(`Region x=${region?.x} y=${region?.y}`);
    expect(summary?.text).toContain('outlined regions');
  });

  it.each([
    'file:///etc/passwd',
    'data:text/html,hi',
    'javascript:alert(1)',
    'ftp://example.test/x',
    'not a url',
  ])('compare_screen refuses the URL %s without taking a picture', async (url) => {
    const { tools, calls } = fakeBrowser();
    const { client } = await connect({ browser: tools });
    const result = await client.callTool({
      name: 'compare_screen',
      arguments: { name: 'login', url },
    });
    expect(result.isError).toBe(true);
    expect(calls).toEqual([]);
  });

  it('compare_screen and screenshot_screen answer a browser failure as an error, not a throw', async () => {
    const message = 'Chromium is not installed. Run `pnpm exec playwright install chromium`.';
    const { client } = await connect({ browser: fakeBrowser({ error: message }).tools });
    for (const [name, args] of [
      ['screenshot_screen', { name: 'login' }],
      ['compare_screen', { name: 'login', url: 'http://localhost:5173/' }],
    ] as const) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError).toBe(true);
      expect(result.content).toEqual([{ type: 'text', text: message }]);
    }
  });

  it('compare_screen refuses an unknown screen before opening the browser', async () => {
    const { tools, calls } = fakeBrowser();
    const { client } = await connect({ browser: tools });
    const result = await client.callTool({
      name: 'compare_screen',
      arguments: { name: 'nope', url: 'http://localhost:5173/' },
    });
    expect(result.isError).toBe(true);
    expect(calls).toEqual([]);
  });
});

describe('MCP server preview (ADR 33)', () => {
  const html = '<!doctype html><title>preview</title>';

  it('without a preview file lists no preview tool and no resource', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).not.toContain('preview_screen');
    expect(tools.some((tool) => tool._meta !== undefined)).toBe(false);
    // No resources capability at all.
    await expect(client.listResources()).rejects.toThrow('Method not found');
    expect(client.getInstructions()).not.toContain('preview_screen');
  });

  it('with a preview file lists a read-only preview_screen that points at the ui resource', async () => {
    const { client } = await connect({ previewHtml: html });
    const { tools } = await client.listTools();
    const preview = tools.find((tool) => tool.name === 'preview_screen');
    expect(preview?.annotations?.readOnlyHint).toBe(true);
    expect(preview?._meta?.ui).toEqual({ resourceUri: 'ui://screen-builder/preview.html' });
    expect(tools).toHaveLength(6);
    expect(client.getInstructions()).toContain('preview_screen');
  });

  it('serves the file as an MCP App resource with the app MIME type', async () => {
    const { client } = await connect({ previewHtml: html });
    const { resources } = await client.listResources();
    expect(resources).toEqual([
      expect.objectContaining({
        uri: 'ui://screen-builder/preview.html',
        mimeType: 'text/html;profile=mcp-app',
      }),
    ]);
    const { contents } = await client.readResource({ uri: 'ui://screen-builder/preview.html' });
    expect(contents).toEqual([
      {
        uri: 'ui://screen-builder/preview.html',
        mimeType: 'text/html;profile=mcp-app',
        text: html,
      },
    ]);
  });

  it('returns the outline as text and the screen as structured content', async () => {
    const { client, store } = await connect({ previewHtml: html });
    const result = await client.callTool({ name: 'preview_screen', arguments: { name: 'login' } });
    const saved = await store.load('login');
    expect(result.isError).toBeFalsy();
    expect(result.content).toEqual([
      { type: 'text', text: expect.stringContaining('Welcome back') },
    ]);
    expect(saved.ok && result.structuredContent).toEqual({
      name: 'login',
      spec: login,
      version: saved.ok && saved.value.version,
    });
  });

  it('refuses an unknown screen like get_screen, naming the closest one', async () => {
    const { client } = await connect({ previewHtml: html });
    const result = await client.callTool({ name: 'preview_screen', arguments: { name: 'logn' } });
    expect(result.isError).toBe(true);
    const [first] = result.content as { text: string }[];
    expect(JSON.parse(first?.text ?? '')).toMatchObject({ code: 'not_found' });
    expect(first?.text).toContain('Did you mean \\"login\\"?');
    expect(result.structuredContent).toBeUndefined();
  });
});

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
    expect(client.getInstructions()).not.toContain('edit_screen');
  });

  it("returns each screen's version in list_screens and get_screen", async () => {
    const { call } = await connect();
    const { data: list } = await call('list_screens');
    const { data: screen } = await call('get_screen', { name: 'login' });
    expect(list[1].version).toBe(screen.version);
    expect(screen.version).toMatch(/^[0-9a-f]{16}$/);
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
      version: expect.stringMatching(/^[0-9a-f]{16}$/),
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

  it('describes a stack in Markdown and writes it as a div in TSX, when the catalog has no stack of its own', async () => {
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

  it("writes TSX like the canvas shows it: a region's button keeps its width, a stack is the library's own", async () => {
    const mui = readCatalog(path.join(import.meta.dirname, '../../../catalogs'), 'mui@9.6.0');
    if (!mui.ok) throw new Error(mui.error);
    const screen: Spec = {
      ...login,
      designSystem: { name: 'mui', version: '9.6.0' },
      regions: {
        main: [
          { id: 'n1', component: 'Button', slots: { children: ['Send'] } },
          {
            id: 'n2',
            component: 'Button',
            props: { fullWidth: true },
            slots: { children: ['Go'] },
          },
          { id: 'n3', component: '@stack', props: { gap: 'md' }, slots: { children: ['Hi'] } },
        ],
      },
    };
    const { callText } = await connect({
      catalogs: [mui.value],
      files: { login: JSON.stringify(screen) },
    });
    const tsx = await callText('get_screen', { name: 'login', format: 'tsx' });
    expect(tsx).toContain("<Button style={{ alignSelf: 'flex-start' }}>Send</Button>");
    expect(tsx).toContain('<Button fullWidth>Go</Button>');
    expect(tsx).toContain('<Stack spacing={2} direction="column">');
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

  it('writes a default import for a component that is its module’s default export', async () => {
    const kite: Catalog = {
      ...acmeCatalog,
      designSystem: { name: 'kite', version: '0.1.0', source: 'folder:../../fixtures/kite-ui' },
      components: {
        Chip: {
          ...(acmeCatalog.components.Chip as ComponentDef),
          module: 'kite-ui/chip',
          importKind: 'default',
        },
      },
    };
    const { call } = await connect({ catalogs: [kite] });
    const { data } = await call('get_component', { name: 'Chip' });
    expect(data.import).toBe("import Chip from 'kite-ui/chip';");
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

describe('MCP server with --allow-writes', () => {
  const connectWriting = (options: ConnectOptions = {}) =>
    connect({ ...options, allowWrites: true });

  /** The version `get_screen` reports now. */
  const versionOf = async (call: Awaited<ReturnType<typeof connect>>['call'], name = 'login') =>
    (await call('get_screen', { name })).data.version as string;

  const setProp = (value: string) => ({
    type: 'setProp',
    nodeId: 'n3',
    prop: 'variant',
    value,
  });

  it('offers the two write tools besides the five read-only ones, and describes the write flow', async () => {
    const { client } = await connectWriting();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'edit_screen',
      'get_component',
      'get_screen',
      'list_components',
      'list_screens',
      'save_screen',
      'validate_spec',
    ]);
    expect(
      tools.filter((tool) => !tool.annotations?.readOnlyHint).map((tool) => tool.name),
    ).toEqual(['save_screen', 'edit_screen']);
    expect(client.getInstructions()).toContain('get_screen, then edit_screen');
  });

  it('lists no write tool without the flag', async () => {
    const { client, call } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).not.toContain('save_screen');
    expect(tools.map((tool) => tool.name)).not.toContain('edit_screen');
    const refused = await client.callTool({ name: 'save_screen', arguments: {} });
    expect(refused.isError).toBe(true);
    expect((await call('list_screens')).data).toHaveLength(2);
  });

  it('creates a screen, and refuses to create it again', async () => {
    const { call, store } = await connectWriting();
    const created = await call('save_screen', {
      name: 'signup',
      spec: { ...login, name: 'Signup' },
    });
    expect(created).toEqual({
      isError: false,
      data: { version: expect.stringMatching(/^[0-9a-f]{16}$/), issues: [] },
    });
    expect(await versionOf(call, 'signup')).toBe(created.data.version);

    const again = await call('save_screen', { name: 'signup', spec: login });
    expect(again.isError).toBe(true);
    expect(again.data.code).toBe('conflict');
    expect(again.data.message).toContain('get_screen');
    const loaded = await store.load('signup');
    expect(loaded.ok && loaded.value.spec.name).toBe('Signup');
  });

  it('replaces a screen with its current version and refuses a stale one', async () => {
    const { call } = await connectWriting();
    const v1 = await versionOf(call);
    const replaced = await call('save_screen', {
      name: 'login',
      spec: { ...login, name: 'Login 2' },
      version: v1,
    });
    expect(replaced.isError).toBe(false);
    expect(replaced.data.version).not.toBe(v1);

    const stale = await call('save_screen', {
      name: 'login',
      spec: { ...login, name: 'Login 3' },
      version: v1,
    });
    expect(stale.isError).toBe(true);
    expect(stale.data).toMatchObject({ code: 'conflict', currentVersion: replaced.data.version });
    expect((await call('get_screen', { name: 'login' })).data.spec.name).toBe('Login 2');
  });

  it('refuses a name that is not a file name, and a body that is not a spec', async () => {
    const { call, store } = await connectWriting();
    expect((await call('save_screen', { name: '../x', spec: login })).data.code).toBe(
      'invalid_name',
    );
    const notSpec = await call('save_screen', { name: 'x', spec: { hello: 1 }, draft: true });
    expect(notSpec.isError).toBe(true);
    expect(notSpec.data.code).toBe('invalid_shape');
    expect(await store.list()).toHaveLength(2);
  });

  it('applies several commands in order as one change', async () => {
    const { call } = await connectWriting();
    const edited = await call('edit_screen', {
      name: 'login',
      version: await versionOf(call),
      commands: [
        setProp('outline'),
        { type: 'setSlotText', nodeId: 'n3', slot: 'children', text: 'Log in' },
        { type: 'setName', name: 'Log in' },
        { type: 'removeNode', nodeId: 'n1' },
      ],
    });
    expect(edited).toEqual({
      isError: false,
      data: { version: expect.any(String), issues: [] },
    });
    const { data } = await call('get_screen', { name: 'login' });
    expect(data.version).toBe(edited.data.version);
    expect(data.spec.name).toBe('Log in');
    expect(data.spec.regions.header).toEqual([]);
    expect(data.spec.regions.main[0].slots.children[0]).toEqual({
      id: 'n3',
      component: 'Button',
      props: { variant: 'outline' },
      slots: { children: ['Log in'] },
    });
  });

  it('stops at a command that can not apply, names it, and writes nothing', async () => {
    const { call } = await connectWriting();
    const version = await versionOf(call);
    const before = (await call('get_screen', { name: 'login' })).data;
    const failed = await call('edit_screen', {
      name: 'login',
      version,
      commands: [setProp('outline'), { type: 'setProp', nodeId: 'nope', prop: 'a', value: 1 }],
    });
    expect(failed.isError).toBe(true);
    expect(failed.data).toMatchObject({ code: 'command_failed', step: 1 });
    expect(failed.data.message).toContain('Command 1 (setProp)');
    expect(failed.data.message).toContain('no node with id "nope"');
    expect((await call('get_screen', { name: 'login' })).data).toEqual(before);
  });

  it.each<[string, Record<string, unknown>, string]>([
    [
      'a slot the component lacks',
      { type: 'addNode', container: { nodeId: 'n3', slot: 'nope' }, node: { component: 'Title' } },
      'no slot "nope"',
    ],
    [
      'an unknown region',
      { type: 'addNode', container: { region: 'nope' }, node: { component: 'Title' } },
      'no region "nope"',
    ],
    [
      'a bad index',
      { type: 'addNode', container: { region: 'main' }, node: { component: 'Title' }, index: 9 },
      'out of range',
    ],
  ])('refuses %s', async (_case, command, message) => {
    const { call } = await connectWriting();
    const failed = await call('edit_screen', {
      name: 'login',
      version: await versionOf(call),
      commands: [command],
    });
    expect(failed.data).toMatchObject({ code: 'command_failed', step: 0 });
    expect(failed.data.message).toContain(message);
  });

  it('refuses a stale version, telling the agent to read the screen again', async () => {
    const { call } = await connectWriting();
    const stale = await versionOf(call);
    await call('edit_screen', { name: 'login', version: stale, commands: [setProp('outline')] });
    const refused = await call('edit_screen', {
      name: 'login',
      version: stale,
      commands: [setProp('light')],
    });
    expect(refused.isError).toBe(true);
    expect(refused.data).toMatchObject({ code: 'conflict', currentVersion: await versionOf(call) });
    expect(refused.data.message).toContain('Call get_screen again');
  });

  it('refuses malformed commands before touching the screen', async () => {
    const { client, call } = await connectWriting();
    const version = await versionOf(call);
    for (const commands of [[], [{ type: 'explode' }], [{ type: 'removeNode' }]]) {
      const result = await client.callTool({
        name: 'edit_screen',
        arguments: { name: 'login', version, commands },
      });
      expect(result.isError).toBe(true);
    }
    expect(await versionOf(call)).toBe(version);
  });

  it('refuses an edit that leaves issues and returns them, unless it is a draft', async () => {
    const { call } = await connectWriting();
    const version = await versionOf(call);
    const refused = await call('edit_screen', {
      name: 'login',
      version,
      commands: [setProp('neon')],
    });
    expect(refused.isError).toBe(true);
    expect(refused.data.code).toBe('has_issues');
    expect(refused.data.issues).toEqual([expect.objectContaining({ code: 'invalid_value' })]);
    expect(await versionOf(call)).toBe(version);

    const saved = await call('edit_screen', {
      name: 'login',
      version,
      commands: [setProp('neon')],
      draft: true,
    });
    expect(saved.isError).toBe(false);
    expect(saved.data.issues).toEqual([expect.objectContaining({ code: 'invalid_value' })]);
    expect(await versionOf(call)).toBe(saved.data.version);
    expect((await call('get_screen', { name: 'login' })).data.issues).toHaveLength(1);
  });

  it('refuses a whole screen with issues unless it is a draft', async () => {
    const { call } = await connectWriting();
    const refused = await call('save_screen', { name: 'broken', spec: draft });
    expect(refused.isError).toBe(true);
    expect(refused.data.code).toBe('has_issues');
    expect((await call('list_screens')).data.map((s: { name: string }) => s.name)).not.toContain(
      'broken',
    );

    const saved = await call('save_screen', { name: 'broken', spec: draft, draft: true });
    expect(saved.isError).toBe(false);
    expect(saved.data.issues).toHaveLength(1);
  });

  it('gives added nodes without an id fresh ids, nested ones too, and lists them', async () => {
    const { call } = await connectWriting();
    const edited = await call('edit_screen', {
      name: 'login',
      version: await versionOf(call),
      commands: [
        {
          type: 'addNode',
          container: { nodeId: 'n2', slot: 'children' },
          node: {
            component: 'Card',
            slots: { children: [{ component: 'Button', slots: { children: ['Cancel'] } }] },
          },
        },
        {
          type: 'addNode',
          container: { region: 'main' },
          node: { component: 'Title', slots: { children: ['Hi'] } },
        },
      ],
    });
    expect(edited.data).toMatchObject({ createdIds: ['n4', 'n5', 'n6'], issues: [] });
    const { data } = await call('get_screen', { name: 'login' });
    const card = data.spec.regions.main[0].slots.children[1];
    expect(card).toMatchObject({ id: 'n4', slots: { children: [{ id: 'n5' }] } });
    expect(data.spec.regions.main[1].id).toBe('n6');
  });

  it('refuses an edit of a screen whose catalog is not loaded, with a designSystem issue', async () => {
    const { call } = await connectWriting({
      files: { home: JSON.stringify(acmeSpec) },
    });
    const refused = await call('edit_screen', {
      name: 'home',
      version: await versionOf(call, 'home'),
      commands: [{ type: 'setName', name: 'Other' }],
    });
    expect(refused.data.code).toBe('has_issues');
    expect(refused.data.issues[0].path).toBe('designSystem');
  });

  it('reports a missing screen with the names that exist', async () => {
    const { call } = await connectWriting();
    const missing = await call('edit_screen', {
      name: 'logn',
      version: 'abc',
      commands: [{ type: 'setName', name: 'x' }],
    });
    expect(missing.isError).toBe(true);
    expect(missing.data.message).toContain('Did you mean "login"?');
  });
});

describe('MCP server over the committed catalogs folder', () => {
  const folder = path.join(import.meta.dirname, '../../../catalogs');
  const catalogs = listCatalogIds(folder).flatMap((id) => {
    const read = readCatalog(folder, id);
    return read.ok ? [read.value] : [];
  });

  it('serves the kite design system, found without being registered anywhere', async () => {
    const kiteId = listCatalogIds(folder).find((id) => id.startsWith('kite@')) ?? '';
    expect(kiteId).not.toBe('');
    const { call } = await connect({ catalogs, files: {} });

    const list = await call('list_components', { designSystem: 'kite' });
    expect(list.isError).toBe(false);
    expect(JSON.stringify(list.data)).toContain('Avatar');

    const avatar = await call('get_component', { name: 'Avatar', designSystem: 'kite' });
    expect(avatar.isError).toBe(false);
    expect(avatar.data.designSystem).toBe(kiteId);
    expect(avatar.data.import).toBe("import Avatar from 'kite-ui/avatar';");
    const button = await call('get_component', { name: 'Button', designSystem: 'kite' });
    expect(button.data.import).toBe("import { Button } from 'kite-ui';");
  });
});
