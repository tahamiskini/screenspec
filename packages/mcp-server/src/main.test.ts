import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.join(import.meta.dirname, '../../..');
const MAIN = path.join(import.meta.dirname, 'main.ts');

/** Runs the server with these arguments, sends `requests` on stdin, and returns what it wrote. */
function run(
  args: string[],
  requests: unknown[],
): Promise<{ out: string; err: string; code: number | null }> {
  return new Promise((resolve) => {
    const child = spawn('node', [MAIN, ...args], { cwd: ROOT });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('close', (code) => resolve({ out, err, code }));
    for (const request of requests) child.stdin.write(`${JSON.stringify(request)}\n`);
    // Give the server time to answer before the input ends and it exits.
    setTimeout(() => child.stdin.end(), 1500);
  });
}

describe('screen-builder-mcp', () => {
  it('writes only protocol messages to stdout, and its log to stderr, with --catalogs', async () => {
    const { out, err } = await run(
      ['--catalogs', 'catalogs', '--screens', 'screens'],
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test', version: '0.0.0' },
          },
        },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'list_screens', arguments: {} },
        },
      ],
    );

    const lines = out.split('\n').filter(Boolean);
    expect(lines.length).toBe(2);
    for (const line of lines) {
      expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' });
    }
    expect(err).toMatch(/screen-builder MCP: .*mantine 9.9.0/);
  }, 15_000);

  it('with --allow-writes lists the write tools, still writing only protocol messages to stdout', async () => {
    const { out, err } = await run(
      [
        '--catalogs',
        'catalogs',
        '--screens',
        mkdtempSync(path.join(tmpdir(), 'screens-')),
        '--allow-writes',
      ],
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test', version: '0.0.0' },
          },
        },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      ],
    );

    const lines = out.split('\n').filter(Boolean);
    expect(lines.length).toBe(2);
    for (const line of lines) {
      expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' });
    }
    expect(out).toContain('"edit_screen"');
    expect(out).toContain('"save_screen"');
    expect(err).toContain('writes allowed');
  }, 15_000);

  it('with --preview lists preview_screen and serves the file, writing only protocol messages to stdout', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'preview-'));
    const file = path.join(dir, 'preview.html');
    writeFileSync(file, '<!doctype html><title>preview</title>');
    const { out, err } = await run(
      ['--catalogs', 'catalogs', '--screens', 'screens', '--preview', file],
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test', version: '0.0.0' },
          },
        },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'resources/read',
          params: { uri: 'ui://screen-builder/preview.html' },
        },
      ],
    );

    const lines = out.split('\n').filter(Boolean);
    expect(lines.length).toBe(3);
    for (const line of lines) {
      expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' });
    }
    expect(out).toContain('"preview_screen"');
    expect(out).toContain('text/html;profile=mcp-app');
    expect(err).toContain('preview on');
  }, 15_000);

  it('exits with a message on stderr when the --preview file is missing', async () => {
    const { out, err, code } = await run(
      ['--catalogs', 'catalogs', '--screens', 'screens', '--preview', '/nonexistent/preview.html'],
      [],
    );
    expect(code).toBe(1);
    expect(out).toBe('');
    expect(err).toContain("Can't read the preview file");
    expect(err).toContain('pnpm build:preview');
  }, 15_000);

  it('still starts with --catalog for one catalog', async () => {
    const { out, err } = await run(
      ['--catalog', 'catalogs/mantine@9.9.0', '--screens', 'screens'],
      [],
    );
    expect(out).toBe('');
    expect(err).toMatch(/screen-builder MCP: .*mantine 9.9.0/);
  }, 15_000);

  it('exits with a message on stderr when --catalogs holds no catalog', async () => {
    const empty = mkdtempSync(path.join(tmpdir(), 'no-catalogs-'));
    const { out, err, code } = await run(['--catalogs', empty, '--screens', 'screens'], []);
    expect(code).toBe(1);
    expect(out).toBe('');
    expect(err).toContain('No catalogs in');
  }, 15_000);
});
