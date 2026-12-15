import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Catalog, Result } from '@screen-builder/catalog';
import type { ScreensStore } from '@screen-builder/screens-store';
import { catalogImports, toMarkdown, toTsx } from '@screen-builder/spec';
import { z } from 'zod';
import { chooseCatalog, describeCatalogs, findCatalog } from './catalog-set.ts';
import {
  getComponent,
  getScreen,
  listComponents,
  listScreens,
  type ToolError,
  validateSpec,
} from './tools.ts';

export interface ServerOptions {
  /** Every catalog the server serves: one per design system version. At least one. */
  readonly catalogs: readonly Catalog[];
  readonly store: ScreensStore;
  /** Reported to clients. */
  readonly version?: string;
}

const FLOW =
  'Flow: list_screens → get_screen → get_component for anything unfamiliar → write the code → validate_spec on any spec you changed.';

const STACKS =
  'A component named @stack is a built-in spacing container in every design system (e.g. a vertical stack, 16px gap): get_component describes it. Keep its gap as the exact pixel number (Mantine: gap={8}, not gap="sm": the design system\'s size names are other sizes), and keep a row on one line unless the stack says it wraps (Mantine: wrap="nowrap" on Group, which wraps by default).';

/** The MCP server with its five read-only tools. Transport-free, so tests can use an in-memory client. */
export function createServer({ catalogs, store, version = '0.0.0' }: ServerOptions): McpServer {
  const ds = describeCatalogs(catalogs);
  const several = new Set(catalogs.map((catalog) => catalog.designSystem.name)).size > 1;
  const choose = (designSystem: string | undefined) => chooseCatalog(catalogs, designSystem);
  const server = new McpServer(
    { name: 'screen-builder', version },
    {
      instructions: several
        ? `Screens designed in Screen Builder with components of several design systems: ${ds}. Each screen names its design system (list_screens, get_screen); pass it as designSystem to list_components and get_component. ${STACKS} ${FLOW}`
        : `Screens designed in Screen Builder with ${ds} components, ready to implement. ${STACKS} ${FLOW}`,
    },
  );
  const readOnly = { readOnlyHint: true, openWorldHint: false } as const;
  const designSystem = z
    .string()
    .optional()
    .describe(
      `The design system: a name (its newest version) or name@version, as in a screen's designSystem. Loaded: ${ds}.${several ? ' Required, since several are loaded.' : ' Optional, since only one is loaded.'}`,
    );

  server.registerTool(
    'list_screens',
    {
      title: 'List saved screens',
      description: `Lists the screens designed in Screen Builder: file name, title, layout, design system and issue count (checked against the screen's own catalog). Start here. ${FLOW}`,
      annotations: readOnly,
    },
    async () => json(await listScreens(store)),
  );

  server.registerTool(
    'get_screen',
    {
      title: 'Get a screen',
      description: `Returns one saved screen, plus any issues it has. As JSON (the default) the spec is a tree of components of the design system the spec names (${ds}): regions of the layout hold nodes, and each node has a component, props and slots (text or child nodes). As Markdown it is the same tree as a short nested list, easier to read, and it describes each @stack in words ("a vertical stack, 16px gap"). As TSX it is a starting React component with the real imports and the layout as a CSS grid; events, data and routing are left to connect. Implement it with these exact components and props, and keep the TSX's spacing values (pixel gaps, wrap, align) as they are.`,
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
        const { designSystem: used } = screen.value.spec;
        const own = findCatalog(catalogs, `${used.name}@${used.version}`);
        // Without its catalog the imports are unknown: say so, as the issue in the other formats does.
        return text(
          own.ok
            ? toTsx(screen.value.spec, catalogImports(own.value))
            : `/* Imports are missing: ${own.error} */\n${toTsx(screen.value.spec, {})}`,
        );
      }
      return result(screen);
    },
  );

  server.registerTool(
    'list_components',
    {
      title: 'List components',
      description: `Lists the components a screen may use (${ds}), with a one-line description and slot names, plus the built-in @stack that spaces other components. Use get_component for props.`,
      inputSchema: { designSystem },
      annotations: readOnly,
    },
    async (args) => {
      const catalog = choose(args.designSystem);
      return catalog.ok ? json(listComponents(catalog.value)) : result(catalog);
    },
  );

  server.registerTool(
    'get_component',
    {
      title: 'Get a component',
      description: `Returns one component (${ds}): its import, the element to write in JSX (a part like "TableTr" is written "Table.Tr"), props with types, allowed values and defaults, slots, where it may be placed, and examples. Use it before writing code for a component you are unsure about.`,
      inputSchema: {
        name: z.string().describe('Component name, e.g. "Button" or "TableTr"'),
        designSystem,
      },
      annotations: readOnly,
    },
    async (args) => {
      const catalog = choose(args.designSystem);
      return catalog.ok ? result(getComponent(catalog.value, args.name)) : result(catalog);
    },
  );

  server.registerTool(
    'validate_spec',
    {
      title: 'Validate a screen spec',
      description: `Checks a screen spec against the catalog its designSystem names (${ds}). Returns { valid, issues }; each issue has a path, a message and often a suggestion, so it can be fixed in one try.`,
      inputSchema: { spec: z.unknown().describe('A screen spec, as returned by get_screen') },
      annotations: readOnly,
    },
    async ({ spec }) => json(validateSpec(catalogs, spec)),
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
