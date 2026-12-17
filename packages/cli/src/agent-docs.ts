import { err, ok, type Result } from '@screen-builder/catalog';

/** The line that opens the block `agent-docs` owns. */
export const BLOCK_START = '<!-- screen-builder:start -->';

/** The line that closes the block `agent-docs` owns. */
export const BLOCK_END = '<!-- screen-builder:end -->';

/** What goes into the block. All paths are relative to the folder of the file the block is written to. */
export interface AgentDocsOptions {
  /** The design systems the catalogs describe, e.g. `[{ name: 'mantine', version: '9.9.0' }]`. At least one. */
  readonly designSystems: readonly { readonly name: string; readonly version: string }[];
  /** The folder of catalog folders the server loads, e.g. `catalogs`. */
  readonly catalogs: string;
  /** The screens folder, e.g. `screens`. */
  readonly screens: string;
  /** The MCP server's entry file, e.g. `packages/mcp-server/src/main.ts`. */
  readonly mcpServer: string;
}

/** Quotes a path for a shell command only when it needs it. */
function shellPath(value: string): string {
  return /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
}

/** The marked Markdown block (LF line endings, no trailing newline) that tells an agent how to use Screen Builder. */
export function agentDocsBlock(options: AgentDocsOptions): string {
  const { designSystems } = options;
  const several = designSystems.length > 1;
  const list = designSystems.map(({ name, version }) => `${name} ${version}`).join(', ');
  const command = [
    'claude mcp add screen-builder -- node',
    shellPath(options.mcpServer),
    `--catalogs ${shellPath(options.catalogs)}`,
    `--screens ${shellPath(options.screens)}`,
  ].join(' ');
  return [
    BLOCK_START,
    '## Screen Builder',
    '',
    `Screens for this project are designed in Screen Builder as JSON specs of real ${list} components, and served to coding agents over MCP.`,
    '',
    'Add the MCP server once (from this folder):',
    '',
    '```bash',
    command,
    '```',
    '',
    'To implement a screen:',
    '',
    '1. `list_screens` to see the saved screens.',
    '2. `get_screen` to read one (JSON, Markdown or TSX).',
    `3. \`get_component\` for any component you do not know, before you use it${several ? ' (pass `designSystem`, since several are loaded)' : ''}.`,
    '4. Implement the screen with the real components.',
    '5. `validate_spec` on any spec you changed.',
    '',
    'The server only reads screens. To let an agent change them, add `--allow-writes` to the command above. That adds two tools: `edit_screen` changes part of a screen with edit commands, and `save_screen` creates a screen or replaces one whole. Both need the `version` that `get_screen` returned, refuse a screen with issues unless `draft` is true, and answer `conflict` when the screen changed since: read it again and redo the change.',
    '',
    'To show a screen to a person, run `pnpm build:preview` once and add `--preview apps/builder/dist-preview/preview.html` to the command above. That adds `preview_screen`, which shows the screen in hosts that support MCP Apps, like Claude Desktop.',
    '',
    'To check your work against the saved screen, add `--browser` next to `--preview` (it needs `--preview`) and run `pnpm exec playwright install chromium` once. That adds `screenshot_screen`, which returns a picture of a saved screen, and `compare_screen`, which compares the running app with it. After you implement a screen, start the app and call `compare_screen` with the URL of the page (for example `http://localhost:5173/login`). If it fails, look at the outlined regions in the image and fix them before you say the screen is done.',
    '',
    'Rules:',
    '',
    '- Use only the props and values `get_component` lists. Do not invent props or values.',
    '- Specs are the source of truth for what a screen contains. Ask before changing one.',
    several
      ? `- The design systems are ${list}. Each spec names its own in \`designSystem\`: use that one, and that version.`
      : `- The design system is ${list}. Specs are pinned to that version.`,
    BLOCK_END,
  ].join('\n');
}

/** The line ending the text mostly uses, so a block written into a CRLF file stays CRLF. */
function lineEnding(text: string): '\n' | '\r\n' {
  const crlf = text.match(/\r\n/g)?.length ?? 0;
  const lf = (text.match(/\n/g)?.length ?? 0) - crlf;
  return crlf > lf ? '\r\n' : '\n';
}

/**
 * Puts `block` into `fileText`: replaces the text between the markers (markers included) when the file has
 * them, otherwise appends it after a blank line. Everything outside the block is returned unchanged, and the
 * block takes the file's line endings. Running it again on its own result changes nothing. Returns an error
 * when only one marker is present or they are in the wrong order, because there is no safe place to write.
 */
export function upsertBlock(fileText: string, block: string): Result<string, string> {
  const eol = lineEnding(fileText);
  const text = eol === '\r\n' ? block.replaceAll('\n', '\r\n') : block;

  const start = fileText.indexOf(BLOCK_START);
  const end = fileText.indexOf(BLOCK_END);
  if (start === -1 && end === -1) {
    if (fileText === '') {
      return ok(`${text}${eol}`);
    }
    const gap = fileText.endsWith('\n') ? eol : `${eol}${eol}`;
    return ok(`${fileText}${gap}${text}${eol}`);
  }
  if (start === -1 || end === -1 || end < start) {
    return err(
      `Found ${start === -1 ? BLOCK_END : BLOCK_START} without a matching ${start === -1 ? BLOCK_START : BLOCK_END}. Fix or remove it, then run agent-docs again.`,
    );
  }
  return ok(`${fileText.slice(0, start)}${text}${fileText.slice(end + BLOCK_END.length)}`);
}
