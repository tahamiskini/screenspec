import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { FigmaRecordingSchema } from './figma-recording.ts';
import { createFigmaServer, loadRecording } from './runner/figma-server.ts';
import { serversFor } from './runner/servers.ts';
import { startStorybook } from './runner/storybook-server.ts';

const recording = FigmaRecordingSchema.parse({
  url: 'https://www.figma.com/design/KEY/Screens?node-id=1-2',
  tools: [
    {
      name: 'get_design_context',
      description: 'Design context',
      inputSchema: { type: 'object', properties: { nodeId: { type: 'string' } } },
    },
    { name: 'whoami', inputSchema: { type: 'object' } },
  ],
  answers: [
    { tool: 'get_design_context', nodeId: '1:2', content: [{ type: 'text', text: 'the frame' }] },
    { tool: 'get_design_context', nodeId: '1:9', content: [{ type: 'text', text: 'the card' }] },
  ],
});

const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0]?.text;

describe('the Figma replay server', () => {
  it('lists the recorded tools and answers by node, whichever way the node is written', async () => {
    const [near, far] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1' });
    await Promise.all([createFigmaServer(recording).connect(far), client.connect(near)]);
    const call = (name: string, args = {}) => client.callTool({ name, arguments: args });

    expect((await client.listTools()).tools.map(({ name }) => name)).toEqual([
      'get_design_context',
      'whoami',
    ]);
    expect(textOf(await call('get_design_context', { nodeId: '1-9' }))).toBe('the card');
    expect(textOf(await call('get_design_context'))).toBe('the frame');

    const missing = await call('get_design_context', { nodeId: '7:7' });
    expect(missing.isError).toBe(true);
    expect(textOf(missing)).toBe("Node 7:7 can't be read here. Nodes that can: 1:2, 1:9.");
    expect((await call('whoami')).isError).toBe(true);
    await client.close();
  });

  it('says which recording is missing', async () => {
    await expect(loadRecording('nope', os.tmpdir())).rejects.toThrow('no Figma recording');
  });
});

describe('serversFor', () => {
  const folders = { mcp: { catalogs: 'c', screens: 's' } };
  const figma = { storybookUrl: 'http://127.0.0.1:1/mcp', recordings: new Map([['x', recording]]) };

  it.each([
    { condition: 'mcp', servers: ['screen-builder'] },
    { condition: 'mcp-spec', servers: ['screen-builder'] },
    { condition: 'baseline', servers: [] },
    { condition: 'figma-storybook', servers: ['figma', 'storybook'] },
  ] as const)('$condition gets $servers', ({ condition, servers }) => {
    expect(Object.keys(serversFor(condition, 'x', { ...folders, figma }))).toEqual(servers);
  });

  it('refuses a Figma run of a screen that was not recorded', () => {
    expect(() => serversFor('figma-storybook', 'y', { ...folders, figma })).toThrow('recording');
  });
});

describe('the Storybook server', () => {
  it("serves a built Storybook's component docs over MCP", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'harness-storybook-'));
    await mkdir(path.join(root, 'manifests'));
    const button = {
      id: 'button',
      name: 'Button',
      path: './Button.stories.tsx',
      description: 'Starts an action.',
      stories: [],
      jsDocTags: {},
    };
    await writeFile(
      path.join(root, 'manifests/components.json'),
      JSON.stringify({ v: 1, components: { button } }),
    );
    const server = await startStorybook(root);
    const client = new Client({ name: 'test', version: '1' });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(server.url)) as never);
      expect((await client.listTools()).tools.map(({ name }) => name).sort()).toEqual([
        'docs-list',
        'docs-show',
        'docs-show-story',
      ]);
      expect(textOf(await client.callTool({ name: 'docs-list', arguments: {} }))).toContain(
        'Button (button): Starts an action.',
      );
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('says how to build it when it is not built', async () => {
    await expect(startStorybook('/nowhere')).rejects.toThrow('harness-storybook-mui build');
  });
});
