import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Catalog, Result } from '@screen-builder/catalog';
import type { ScreensStore } from '@screen-builder/screens-store';
import { toMarkdown, toTsx } from '@screen-builder/spec';
import { z } from 'zod';
import {
  catalogImports,
  getComponent,
  getScreen,
  listComponents,
  listScreens,
  type ToolError,
  validateSpec,
} from './tools.ts';

export interface ServerOptions {
  readonly catalog: Catalog;
  readonly store: ScreensStore;
  /** Reported to clients. */
  readonly version?: string;
}

const FLOW =
  'Flow: list_screens → get_screen → get_component for anything unfamiliar → write the code → validate_spec on any spec you changed.';

/** The MCP server with its five read-only tools. Transport-free, so tests can use an in-memory client. */
export function createServer({ catalog, store, version = '0.0.0' }: ServerOptions): McpServer {
  const ds = `${catalog.designSystem.name} ${catalog.designSystem.version}`;
  const server = new McpServer(
    { name: 'screen-builder', version },
    {
      instructions: `Screens designed in Screen Builder with ${ds} components, ready to implement. ${FLOW}`,
    },
  );
  const readOnly = { readOnlyHint: true, openWorldHint: false } as const;
  const imports = catalogImports(catalog);

  server.registerTool(
    'list_screens',
    {
      title: 'List saved screens',
      description: `Lists the screens designed in Screen Builder: file name, title, layout and issue count. Start here. ${FLOW}`,
      annotations: readOnly,
    },
    async () => json(await listScreens(store)),
  );

  server.registerTool(
    'get_screen',
    {
      title: 'Get a screen',
      description: `Returns one saved screen, plus any issues it has. As JSON (the default) the spec is a tree of ${ds} components: regions of the layout hold nodes, and each node has a component, props and slots (text or child nodes). As Markdown it is the same tree as a short nested list, easier to read. As TSX it is a starting React component with the real imports and the layout as a CSS grid; events, data and routing are left to connect. Implement it with these exact components and props.`,
      inputSchema: {
        name: z.string().describe('File name from list_screens, e.g. "login"'),
        format: z
          .enum(['json', 'markdown', 'tsx'])
          .optional()
          .describe(
            '"json" (default) for the spec, "markdown" for a readable outline, "tsx" for starting code',
          ),
      },
      annotations: readOnly,
    },
    async ({ name, format }) => {
      const screen = await getScreen(store, name);
      if (format === 'markdown' && screen.ok) {
        return text(toMarkdown(screen.value.spec, screen.value.issues));
      }
      if (format === 'tsx' && screen.ok) {
        return text(toTsx(screen.value.spec, imports));
      }
      return result(screen);
    },
  );

  server.registerTool(
    'list_components',
    {
      title: 'List components',
      description: `Lists the ${ds} components a screen may use, with a one-line description and slot names. Use get_component for props.`,
      annotations: readOnly,
    },
    async () => json(listComponents(catalog)),
  );

  server.registerTool(
    'get_component',
    {
      title: 'Get a component',
      description: `Returns one ${ds} component: its import, the element to write in JSX (a part like "TableTr" is written "Table.Tr"), props with types, allowed values and defaults, slots, where it may be placed, and examples. Use it before writing code for a component you are unsure about.`,
      inputSchema: { name: z.string().describe('Component name, e.g. "Button" or "TableTr"') },
      annotations: readOnly,
    },
    async ({ name }) => result(getComponent(catalog, name)),
  );

  server.registerTool(
    'validate_spec',
    {
      title: 'Validate a screen spec',
      description: `Checks a screen spec against the ${ds} catalog. Returns { valid, issues }; each issue has a path, a message and often a suggestion, so it can be fixed in one try.`,
      inputSchema: { spec: z.unknown().describe('A screen spec, as returned by get_screen') },
      annotations: readOnly,
    },
    async ({ spec }) => json(validateSpec(catalog, spec)),
  );

  return server;
}

function json(value: unknown): CallToolResult {
  return text(JSON.stringify(value, null, 2));
}

function text(value: string): CallToolResult {
  return { content: [{ type: 'text', text: value }] };
}

function result<T>(value: Result<T, ToolError>): CallToolResult {
  return value.ok ? json(value.value) : { ...json(value.error), isError: true };
}
