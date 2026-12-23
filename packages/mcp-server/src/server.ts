import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from '@modelcontextprotocol/ext-apps/server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Catalog, Result } from '@screen-builder/catalog';
import type { ScreensStore } from '@screen-builder/screens-store';
import { compareImages, WIDTHS } from '@screen-builder/screenshot';
import { catalogImports, catalogStack, toMarkdown, toTsx } from '@screen-builder/spec';
import { z } from 'zod';
import type { BrowserTools } from './browser.ts';
import { chooseCatalog, describeCatalogs, findCatalog } from './catalog-set.ts';
import { commandSchema } from './command-schema.ts';
import {
  getComponent,
  getScreen,
  listComponents,
  listScreens,
  type ToolError,
  validateSpec,
} from './tools.ts';
import { editScreen, saveScreen } from './write-tools.ts';

export interface ServerOptions {
  /** Every catalog the server serves: one per design system version. At least one. */
  readonly catalogs: readonly Catalog[];
  readonly store: ScreensStore;
  /** Reported to clients. */
  readonly version?: string;
  /** Offer `save_screen` and `edit_screen` (`--allow-writes`). Default: false, five read-only tools. */
  readonly allowWrites?: boolean;
  /**
   * The built preview page (`--preview`, ADR 33): one self-contained HTML file. With it the server serves it
   * as an MCP App resource and offers `preview_screen`. Without it neither exists.
   */
  readonly previewHtml?: string;
  /**
   * Pictures of screens and of a running app (`--browser`, ADR 35). With it the server offers
   * `screenshot_screen` and `compare_screen`. Without it neither exists. The server closes nothing: whoever
   * built it closes it.
   */
  readonly browser?: BrowserTools;
}

/** The URI of the preview page, which `preview_screen` names in its `_meta.ui.resourceUri`. */
export const PREVIEW_URI = 'ui://screen-builder/preview.html';

const FLOW =
  'Flow: list_screens → get_screen → get_component for anything unfamiliar → write the code → validate_spec on any spec you changed.';

const STACKS =
  'A component named @stack is a built-in spacing container in every design system (e.g. a vertical stack, 16px gap): get_component describes it. Keep its gap as the exact pixel number (Mantine: gap={8}, not gap="sm": the design system\'s size names are other sizes), and keep a row on one line unless the stack says it wraps (Mantine: wrap="nowrap" on Group, which wraps by default).';

const WRITE_FLOW =
  'Writing is on. To change a screen: get_screen, then edit_screen with the version it returned and a list of commands. To make a new screen: save_screen with a spec (get_component first for anything unfamiliar). Both return { version, issues }: fix the issues they return, or pass draft: true to save work in progress. If a write is refused as a conflict, the screen changed since you read it: call get_screen again and redo your change.';

const PREVIEW_FLOW =
  'To show a person a screen, call preview_screen: hosts that can draw it show the screen itself, others show its outline.';

const BROWSER_FLOW =
  'To check your work, call compare_screen with the URL of the running app: it compares the app with the saved screen and outlines where they differ. Fix the outlined regions before saying the screen is done. screenshot_screen returns the saved screen as an image.';

/** The widths the picture tools take, from the builder's device widths. */
const widthField = z
  .union(
    WIDTHS.map((width) => z.literal(width)) as [
      z.ZodLiteral<375>,
      z.ZodLiteral<768>,
      z.ZodLiteral<1280>,
    ],
  )
  .optional()
  .describe(`Page width in pixels: ${WIDTHS.join(', ')}. Default 1280.`);

const DEFAULT_WIDTH = 1280;

/**
 * The MCP server: five read-only tools, plus `save_screen` and `edit_screen` with `allowWrites`.
 * Transport-free, so tests can use an in-memory client.
 */
export function createServer({
  catalogs,
  store,
  version = '0.0.0',
  allowWrites = false,
  previewHtml,
  browser,
}: ServerOptions): McpServer {
  const ds = describeCatalogs(catalogs);
  const several = new Set(catalogs.map((catalog) => catalog.designSystem.name)).size > 1;
  const choose = (designSystem: string | undefined) => chooseCatalog(catalogs, designSystem);
  const writeFlow = allowWrites ? ` ${WRITE_FLOW}` : '';
  const previewFlow = previewHtml === undefined ? '' : ` ${PREVIEW_FLOW}`;
  const browserFlow = browser === undefined ? '' : ` ${BROWSER_FLOW}`;
  const server = new McpServer(
    { name: 'screen-builder', version },
    {
      instructions: several
        ? `Screens designed in Screen Builder with components of several design systems: ${ds}. Each screen names its design system (list_screens, get_screen); pass it as designSystem to list_components and get_component. ${STACKS} ${FLOW}${writeFlow}${previewFlow}${browserFlow}`
        : `Screens designed in Screen Builder with ${ds} components, ready to implement. ${STACKS} ${FLOW}${writeFlow}${previewFlow}${browserFlow}`,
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
      description: `Lists the screens designed in Screen Builder: file name, title, layout, design system and issue count (checked against the screen's own catalog)${allowWrites ? ' and version' : ''}. Start here. ${FLOW}`,
      annotations: readOnly,
    },
    async () => json(await listScreens(store)),
  );

  server.registerTool(
    'get_screen',
    {
      title: 'Get a screen',
      description: `Returns one saved screen, plus any issues it has. As JSON (the default) the spec is a tree of components of the design system the spec names (${ds}): regions of the layout hold nodes, and each node has a component, props and slots (text or child nodes). As Markdown it is the same tree as a short nested list, easier to read, and it describes each @stack in words ("a vertical stack, 16px gap"). As TSX it is a starting React component with the real imports and the layout as a CSS grid; events, data and routing are left to connect. Implement it with these exact components and props, and keep the TSX's spacing values (pixel gaps, wrap, align) as they are.${allowWrites ? " The result has the screen's version, which edit_screen and save_screen need to change it." : ''}`,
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
            ? toTsx(screen.value.spec, catalogImports(own.value), catalogStack(own.value))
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

  if (previewHtml !== undefined) {
    registerPreview(server, previewHtml);
  }

  if (browser !== undefined) {
    registerBrowserTools(server, browser);
  }

  if (allowWrites) {
    registerWriteTools(server);
  }

  return server;

  function registerBrowserTools(target: McpServer, tools: BrowserTools) {
    const name = z.string().describe('File name from list_screens, e.g. "login"');

    target.registerTool(
      'screenshot_screen',
      {
        title: 'Screenshot a screen',
        description:
          'Returns a picture (PNG) of a saved screen, drawn with its real components in headless Chromium at a page width. Use it to look at a screen; use get_screen to implement one.',
        inputSchema: { name, width: widthField },
        annotations: readOnly,
      },
      async (args) => {
        const at = args.width ?? DEFAULT_WIDTH;
        const screen = await getScreen(store, args.name);
        if (!screen.ok) return result(screen);
        const { spec, version } = screen.value;
        const picture = await tools.captureDesign({ name: args.name, spec, version }, at);
        if (!picture.ok) return failure(picture.error);
        const size = pngSize(picture.value);
        return {
          content: [
            image(picture.value),
            {
              type: 'text',
              text: `${args.name} at ${at}px wide: ${size.width}x${size.height} px.`,
            },
          ],
        };
      },
    );

    target.registerTool(
      'compare_screen',
      {
        title: 'Compare a screen with a running app',
        description:
          'Takes a picture of a saved screen and of a running app page (an http or https URL, such as http://localhost:5173/login) at the same width, and compares them. Returns pass or fail, the share of pixels that differ, the differing regions as x, y, width, height, and an image with the screen on the left, the app on the right and the regions outlined in red. Call it after implementing a screen and fix the outlined regions. The page must show the screen without signing in.',
        inputSchema: {
          name,
          url: z
            .url({ protocol: /^https?$/, error: 'url must be an http or https URL' })
            .describe('The running app page, e.g. "http://localhost:5173/login"'),
          width: widthField,
        },
        annotations: { readOnlyHint: true, openWorldHint: true },
      },
      async (args) => {
        const at = args.width ?? DEFAULT_WIDTH;
        const screen = await getScreen(store, args.name);
        if (!screen.ok) return result(screen);
        const { spec, version } = screen.value;
        const design = await tools.captureDesign({ name: args.name, spec, version }, at);
        if (!design.ok) return failure(design.error);
        const built = await tools.captureUrl(args.url, at);
        if (!built.ok) return failure(built.error);
        const comparison = compareImages(design.value, built.value);
        const percent = (share: number) => `${(share * 100).toFixed(2)}%`;
        const regions = comparison.regions.map(({ x, y, width, height }) => ({
          x,
          y,
          width,
          height,
        }));
        const lines = [
          `${comparison.pass ? 'Pass' : 'FAIL'}: ${percent(comparison.share)} of pixels differ (limit ${percent(comparison.threshold)}), ${args.name} at ${at}px against ${args.url}.`,
          ...regions.map(
            (box) => `Region x=${box.x} y=${box.y} width=${box.width} height=${box.height}`,
          ),
          comparison.pass
            ? 'The app matches the saved screen.'
            : 'Look at the outlined regions in the image: the screen is on the left, the app on the right.',
        ];
        return {
          content: [{ type: 'text', text: lines.join('\n') }, image(comparison.sideBySide)],
          structuredContent: {
            pass: comparison.pass,
            share: comparison.share,
            threshold: comparison.threshold,
            width: at,
            regions,
          },
        };
      },
    );
  }

  function registerPreview(target: McpServer, html: string) {
    registerAppResource(
      target,
      'Screen preview',
      PREVIEW_URI,
      { description: 'Shows a saved screen with its real components. Used by preview_screen.' },
      async () => ({ contents: [{ uri: PREVIEW_URI, mimeType: RESOURCE_MIME_TYPE, text: html }] }),
    );
    registerAppTool(
      target,
      'preview_screen',
      {
        title: 'Preview a screen',
        description:
          'Shows a saved screen, drawn with its real components, in hosts that can display it (such as Claude Desktop). Always returns the screen as a Markdown outline too. Use it to show a person a screen; use get_screen to implement one.',
        inputSchema: { name: z.string().describe('File name from list_screens, e.g. "login"') },
        annotations: readOnly,
        _meta: { ui: { resourceUri: PREVIEW_URI } },
      },
      async ({ name }) => {
        const screen = await getScreen(store, name);
        if (!screen.ok) {
          return result(screen);
        }
        const { spec, version, issues } = screen.value;
        return {
          content: [{ type: 'text', text: toMarkdown(spec, issues) }],
          structuredContent: { name, spec, version },
        };
      },
    );
  }

  function registerWriteTools(target: McpServer) {
    const draftField = z
      .boolean()
      .optional()
      .describe(
        'true to save even when the screen has issues (a work in progress). Without it, issues refuse the write and are returned.',
      );

    target.registerTool(
      'save_screen',
      {
        title: 'Save a screen',
        description: `Creates a screen, or replaces one whole. Without version it only creates: it is refused if the screen exists. With the version get_screen returned it replaces the screen, and is refused with a conflict if the screen changed since. The spec is checked against the catalog it names (${ds}); if it has issues nothing is written and they are returned, unless draft is true. Returns { version, issues }. To change part of a screen use edit_screen instead: it costs fewer tokens and can't drop nodes by accident.`,
        inputSchema: {
          name: z
            .string()
            .describe('File name: lowercase letters, digits and dashes, e.g. "invite-form"'),
          spec: z.unknown().describe('The whole screen spec, in the format get_screen returns'),
          version: z
            .string()
            .optional()
            .describe('The version get_screen returned, to replace a screen. Leave out to create.'),
          draft: draftField,
        },
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      },
      async (args) => result(await saveScreen(store, catalogs, args)),
    );

    target.registerTool(
      'edit_screen',
      {
        title: 'Edit a screen',
        description: `Changes part of a saved screen with edit commands, applied in order as one change. Commands: addNode { container: { region } or { nodeId, slot }, node, index? }, removeNode, shiftNode, moveNode, setProp (leave value out to remove the prop), setSlotText, addSlotText, setSlotItemText, removeSlotItem, setLayout, setName, and batch. Node ids may be left out of an added node: the result lists the ids it got (createdIds). Needs the version get_screen returned; refused with a conflict if the screen changed since. A command that can't apply (unknown node id, region or slot, bad index) stops the edit, names its step, and writes nothing. The result is checked against the screen's catalog (${ds}): with issues nothing is written and they are returned, unless draft is true. Returns { version, issues, createdIds? }.`,
        inputSchema: {
          name: z.string().describe('File name from list_screens, e.g. "login"'),
          version: z.string().describe('The version get_screen returned'),
          commands: z.array(commandSchema).min(1).describe('The edits, applied in order'),
          draft: draftField,
        },
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      },
      async (args) => result(await editScreen(store, catalogs, args)),
    );
  }
}

function image(png: Uint8Array): { type: 'image'; data: string; mimeType: string } {
  return { type: 'image', data: Buffer.from(png).toString('base64'), mimeType: 'image/png' };
}

/** Width and height from a PNG's header (IHDR starts at byte 16). */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function failure(message: string): CallToolResult {
  return { ...text(message), isError: true };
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
