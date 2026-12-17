import { describe, expect, it } from 'vitest';
import {
  type AgentDocsOptions,
  agentDocsBlock,
  BLOCK_END,
  BLOCK_START,
  upsertBlock,
} from './agent-docs.ts';

const options: AgentDocsOptions = {
  designSystems: [{ name: 'mantine', version: '9.9.0' }],
  catalogs: 'catalogs',
  screens: 'screens',
  mcpServer: 'packages/mcp-server/src/main.ts',
};
const block = agentDocsBlock(options);
const stale = `${BLOCK_START}\nold text\n${BLOCK_END}`;

describe('agentDocsBlock', () => {
  it('is marked, and names the command, the flow and the design system', () => {
    expect(block.startsWith(`${BLOCK_START}\n`)).toBe(true);
    expect(block.endsWith(BLOCK_END)).toBe(true);
    expect(block).toContain(
      'claude mcp add screen-builder -- node packages/mcp-server/src/main.ts --catalogs catalogs --screens screens',
    );
    for (const tool of ['list_screens', 'get_screen', 'get_component', 'validate_spec']) {
      expect(block).toContain(`\`${tool}\``);
    }
    expect(block).toContain('mantine 9.9.0');
    expect(block).not.toContain('\r');
  });

  it('says writing is off, and how to turn it on', () => {
    expect(block).toContain('--allow-writes');
    for (const tool of ['edit_screen', 'save_screen']) {
      expect(block).toContain(`\`${tool}\``);
    }
    // The command it tells people to run stays read-only.
    expect(block).not.toMatch(/claude mcp add[^\n]*--allow-writes/);
  });

  it('mentions --browser with --preview, the Chromium install and the compare step', () => {
    expect(block).toContain('`--browser`');
    expect(block).toContain('needs `--preview`');
    expect(block).toContain('pnpm exec playwright install chromium');
    expect(block).toContain('`compare_screen`');
    expect(block).toContain('outlined regions');
    expect(block).not.toMatch(/claude mcp add[^\n]*--browser/);
  });

  it('mentions --preview and the build, without adding it to the command', () => {
    expect(block).toContain('pnpm build:preview');
    expect(block).toContain('--preview apps/builder/dist-preview/preview.html');
    expect(block).toContain('`preview_screen`');
    expect(block).not.toMatch(/claude mcp add[^\n]*--preview/);
  });

  it('names every design system when there are several', () => {
    const several = agentDocsBlock({
      ...options,
      designSystems: [
        { name: 'mantine', version: '9.9.0' },
        { name: 'shop', version: '2.0.0' },
      ],
    });
    expect(several).toContain('real mantine 9.9.0, shop 2.0.0 components');
    expect(several).toContain('pass `designSystem`');
    expect(several).toContain('The design systems are mantine 9.9.0, shop 2.0.0.');
    expect(block).not.toContain('pass `designSystem`');
  });

  it('quotes paths that need it', () => {
    const quoted = agentDocsBlock({ ...options, screens: 'my screens' });
    expect(quoted).toContain("--screens 'my screens'");
  });
});

describe('upsertBlock', () => {
  it.each([
    ['no file', '', `${block}\n`],
    ['no markers, with a final newline', '# Notes\n', `# Notes\n\n${block}\n`],
    ['no markers, without a final newline', '# Notes', `# Notes\n\n${block}\n`],
    ['an existing block', `${stale}\n`, `${block}\n`],
    [
      'a block in the middle of other text',
      `# Top\n\nbefore\n\n${stale}\n\nafter  \n- keep me\n`,
      `# Top\n\nbefore\n\n${block}\n\nafter  \n- keep me\n`,
    ],
    ['markers sharing a line with text', `a ${stale} b`, `a ${block} b`],
  ])('%s', (_label, input, expected) => {
    expect(upsertBlock(input, block)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ['appended', '# Notes\r\nline\r\n'],
    ['replaced', `# Notes\r\n${stale.replaceAll('\n', '\r\n')}\r\nafter\r\n`],
  ])('keeps CRLF line endings when the block is %s', (_label, input) => {
    const result = upsertBlock(input, block);
    expect(result.ok).toBe(true);
    const text = result.ok ? result.value : '';
    expect(text.replaceAll('\r\n', '')).not.toContain('\n');
    expect(text).toContain(block.replaceAll('\n', '\r\n'));
  });

  it.each([
    ['no file', ''],
    ['no markers', '# Notes\n'],
    ['an old block', `intro\n${stale}\noutro\n`],
    ['CRLF', '# Notes\r\n'],
  ])('is idempotent for %s', (_label, input) => {
    const once = upsertBlock(input, block);
    expect(once.ok).toBe(true);
    const text = once.ok ? once.value : '';
    expect(upsertBlock(text, block)).toEqual({ ok: true, value: text });
  });

  it.each([
    ['a start without an end', `${BLOCK_START}\nx\n`],
    ['an end without a start', `x\n${BLOCK_END}\n`],
    ['the end before the start', `${BLOCK_END}\n${BLOCK_START}\n`],
  ])('refuses %s', (_label, input) => {
    const result = upsertBlock(input, block);
    expect(!result.ok && result.error).toMatch(/matching/);
  });
});
