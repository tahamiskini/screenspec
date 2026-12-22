import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { exportScreen, type Folders, schemaFor, validateScreen } from './screens.ts';

const ROOT = path.join(import.meta.dirname, '../../..');
const folders: Folders = {
  screens: path.join(ROOT, 'screens'),
  catalogs: path.join(ROOT, 'catalogs'),
};
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

describe('exportScreen', () => {
  it.each(['login', 'shadcn-login', 'team-members'])(
    '%s as TSX equals the builder golden file',
    async (name) => {
      const result = await exportScreen(folders, name, 'tsx');
      expect(result).toEqual({
        ok: true,
        value: read(`apps/builder/src/__golden__/tsx/${name}.tsx`),
      });
    },
  );

  // The demo app holds the export as it is, so its typecheck compiles it against the real library
  it.each([
    ['mui-login', 'apps/demo/src/MuiLoginScreen.tsx'],
    ['mui-settings', 'apps/demo/src/MuiSettingsScreen.tsx'],
  ])('%s as TSX equals the demo page', async (name, file) => {
    expect(await exportScreen(folders, name, 'tsx')).toEqual({ ok: true, value: read(file) });
  });

  it('exports Markdown with the screen title', async () => {
    const result = await exportScreen(folders, 'login', 'markdown');
    expect(result.ok && result.value).toContain('# Login');
  });

  it('exports the spec as JSON that round-trips', async () => {
    const result = await exportScreen(folders, 'login', 'json');
    expect(result.ok && JSON.parse(result.value)).toEqual(
      JSON.parse(read('screens/login.screen.json')),
    );
  });

  it.each([
    ['an unknown screen', 'nope', 'json', /no screen "nope".*Saved screens: .*login/i],
    ['an unknown format', 'login', 'pdf', /Unknown format "pdf"/],
    ['a bad screen name', '../x', 'json', /name/i],
  ])('reports %s', async (_label, screen, format, message) => {
    const result = await exportScreen(folders, screen, format);
    expect(!result.ok && result.error).toMatch(message);
  });

  it('reports a missing catalog', async () => {
    const result = await exportScreen(
      { ...folders, catalogs: path.join(ROOT, 'nowhere') },
      'login',
      'tsx',
    );
    expect(!result.ok && result.error).toMatch(/No catalog mantine@9\.9\.0/);
  });
});

describe('validateScreen', () => {
  it('reports no issues for a clean screen', async () => {
    expect(await validateScreen(folders, 'login')).toEqual({
      ok: true,
      value: { lines: ['login: no issues'], clean: true },
    });
  });
});

describe('schemaFor', () => {
  it('writes the JSON Schema for a catalog', () => {
    const result = schemaFor(folders.catalogs, 'mantine@9.9.0');
    expect(result.ok && JSON.parse(result.value).$schema).toContain('json-schema.org');
  });

  it.each(['mantine', '../mantine@9.9.0', 'mantine@0.0.0'])('rejects %s', (id) => {
    expect(schemaFor(folders.catalogs, id).ok).toBe(false);
  });
});
