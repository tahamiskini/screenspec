import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readCatalogFolder } from '@screen-builder/screens-store';
import { afterAll, describe, expect, it } from 'vitest';
import { checkUpgrade, formatUpgrade } from './upgrade.ts';

const ROOT = path.join(import.meta.dirname, '../../..');
const FIXTURE = path.join(ROOT, 'packages/cli/fixtures/upgrade');
const MAIN = path.join(ROOT, 'packages/cli/src/main.ts');

function catalog(id: string) {
  const loaded = readCatalogFolder(path.join(FIXTURE, 'catalogs', id));
  if (!loaded.ok) {
    throw new Error(loaded.error);
  }
  return loaded.value;
}

function cli(args: string[], cwd = ROOT) {
  const run = spawnSync(process.execPath, [MAIN, ...args], { cwd, encoding: 'utf8' });
  return { code: run.status, out: run.stdout, err: run.stderr };
}

const fixtureArgs = [
  '--catalogs',
  path.join(FIXTURE, 'catalogs'),
  '--screens',
  path.join(FIXTURE, 'screens'),
];

describe('checkUpgrade', () => {
  it('finds the screen that uses the removed variant', async () => {
    const report = await checkUpgrade(
      path.join(FIXTURE, 'screens'),
      catalog('acme@1.0.0'),
      catalog('acme@2.0.0'),
    );
    expect(report.unaffected).toEqual(['settings']);
    expect(report.skipped).toEqual([]);
    expect(report.broken.map((screen) => screen.name)).toEqual(['signup']);
    expect(report.broken[0]?.issues).toMatchObject([
      { path: 'regions.main[0].slots.children[0].props.variant', code: 'invalid_value' },
    ]);
  });

  it('breaks nothing when a catalog is compared with itself', async () => {
    const same = catalog('acme@1.0.0');
    const report = await checkUpgrade(path.join(FIXTURE, 'screens'), same, same);
    expect(report.broken).toEqual([]);
    expect(report.unaffected).toEqual(['settings', 'signup']);
  });

  it('skips screens that already had issues against the old catalog', async () => {
    const report = await checkUpgrade(
      path.join(FIXTURE, 'screens'),
      catalog('acme@2.0.0'),
      catalog('acme@1.0.0'),
    );
    expect(report.skipped).toEqual([
      { name: 'signup', reason: 'already has issues against the old catalog' },
    ]);
    expect(report.unaffected).toEqual(['settings']);
  });
});

describe('formatUpgrade', () => {
  it('lists the catalog changes, then the broken screens with their issues', async () => {
    const report = await checkUpgrade(
      path.join(FIXTURE, 'screens'),
      catalog('acme@1.0.0'),
      catalog('acme@2.0.0'),
    );
    const lines = formatUpgrade(report);
    expect(lines.slice(0, 7)).toEqual([
      'Catalog changes: acme@1.0.0 → acme@2.0.0',
      '  Button',
      '    ~ prop variant: values added subtle; removed outline',
      '  Card',
      '    + prop shadow: enum(none|sm|md)',
      '',
      'Screens against acme@2.0.0:',
    ]);
    expect(lines[7]).toBe('  signup: 1 issue');
    expect(lines[8]).toMatch(
      /^ {4}regions\.main\[0\]\.slots\.children\[0\]\.props\.variant: .*subtle/,
    );
    expect(lines.at(-1)).toBe('1 saved screen would break.');
  });
});

describe('diff command', () => {
  it('exits 1 when a screen breaks', () => {
    const run = cli(['diff', 'acme@1.0.0', 'acme@2.0.0', ...fixtureArgs]);
    expect(run.code).toBe(1);
    expect(run.out).toContain('signup: 1 issue');
    expect(run.out).toContain('ok: settings');
  });

  it('accepts catalog folders and exits 0 when nothing breaks', () => {
    const folder = path.join(FIXTURE, 'catalogs/acme@1.0.0');
    const run = cli(['diff', folder, folder, ...fixtureArgs]);
    expect(run.code).toBe(0);
    expect(run.out).toContain('no changes');
  });

  it.each([
    ['too few catalogs', ['diff', 'acme@1.0.0']],
    ['an unknown flag', ['diff', 'a', 'b', '--nope']],
  ])('exits 2 for %s', (_label, args) => {
    expect(cli(args).code).toBe(2);
  });

  it('exits 1 for a catalog that does not exist', () => {
    const run = cli(['diff', 'acme@1.0.0', 'acme@9.9.9', ...fixtureArgs]);
    expect(run.code).toBe(1);
    expect(run.err).toContain('No catalog acme@9.9.9');
  });
});

describe('agent-docs command', () => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'agent-docs-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));
  const catalogsFolder = path.join(FIXTURE, 'catalogs');
  const docs = (file: string, ...more: string[]) =>
    cli(['agent-docs', '--file', file, '--catalogs', catalogsFolder, ...more], scratch);

  it('creates the file, changes nothing on a second run, and --check agrees', () => {
    const file = path.join(scratch, 'AGENTS.md');
    expect(docs(file).code).toBe(0);
    const first = readFileSync(file, 'utf8');
    expect(first).toContain('acme 1.0.0, acme 2.0.0');
    expect(first).toContain(`--catalogs ${catalogsFolder}`);
    expect(first).toContain(`node ${MAIN.replace('cli/src/main.ts', 'mcp-server/src/main.ts')}`);
    expect(docs(file).out).toContain('already up to date');
    expect(readFileSync(file, 'utf8')).toBe(first);
    expect(docs(file, '--check').code).toBe(0);
  });

  it('keeps the text around an old block and --check fails without writing', () => {
    const file = path.join(scratch, 'CLAUDE.md');
    const old =
      '# Mine\n\n<!-- screen-builder:start -->\nold\n<!-- screen-builder:end -->\n\nTail\n';
    writeFileSync(file, old);
    expect(docs(file, '--check').code).toBe(1);
    expect(readFileSync(file, 'utf8')).toBe(old);
    expect(docs(file).code).toBe(0);
    const updated = readFileSync(file, 'utf8');
    expect(updated.startsWith('# Mine\n\n')).toBe(true);
    expect(updated.endsWith('\n\nTail\n')).toBe(true);
    expect(updated).not.toContain('\nold\n');
  });

  it('--check fails for a missing file without creating it', () => {
    const file = path.join(scratch, 'missing.md');
    expect(docs(file, '--check').code).toBe(1);
    expect(() => readFileSync(file)).toThrow();
  });
});
