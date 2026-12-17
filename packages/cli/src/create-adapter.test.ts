import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readDesignSystem } from '@screen-builder/adapter-generic';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAdapter, formatCreated, TODO_FILE } from './create-adapter.ts';
import { REPO_ROOT } from './sources.ts';

const KITE = path.join(REPO_ROOT, 'fixtures/kite-ui');

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'create-adapter-'));
  mkdirSync(path.join(root, 'catalogs'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const options = (name: string, folder = KITE) => ({
  root,
  catalogsDir: path.join(root, 'catalogs'),
  name,
  folder,
});

describe('createAdapter', () => {
  it('writes the folder, a file that parses, the generated files and a TODO.md', () => {
    const created = createAdapter(options('kite'));
    if (!created.ok) throw new Error(created.error);
    const dir = path.join(root, 'design-systems/kite');

    expect(created.value.packageName).toBe('kite-ui');
    expect(created.value.components).toContain('Button');
    for (const file of [
      'design-system.json',
      'package.json',
      'tsconfig.json',
      'props.ts',
      'components.ts',
      TODO_FILE,
    ]) {
      expect(existsSync(path.join(dir, file)), file).toBe(true);
    }
    const file = readDesignSystem(dir);
    if (!file.ok) throw new Error(file.error);
    expect(file.value.components.map((entry) => entry.name)).toEqual(created.value.components);
    expect(file.value.source).toEqual({ kind: 'folder', path: KITE });
    expect(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))).toMatchObject({
      name: '@screen-builder/design-system-kite',
      dependencies: { 'kite-ui': `link:${KITE}` },
    });
    expect(readFileSync(path.join(dir, TODO_FILE), 'utf8')).toContain('decisions still open');
  });

  it('prints the next commands and does not install or extract', () => {
    const created = createAdapter(options('kite'));
    if (!created.ok) throw new Error(created.error);
    const text = formatCreated('kite', created.value, root).join('\n');
    expect(text).toContain('pnpm install');
    expect(text).toContain('pnpm cli extract --ds kite');
    expect(text).toContain('pnpm cli check --ds kite');
    expect(existsSync(path.join(root, 'node_modules'))).toBe(false);
    expect(existsSync(path.join(root, 'catalogs/kite@0.1.0'))).toBe(false);
  });

  it.each(['Kite', '1kite', 'ki te', 'kite_ui', ''])('refuses the name %j', (name) => {
    const created = createAdapter(options(name));
    expect(created).toMatchObject({ ok: false });
    expect(existsSync(path.join(root, 'design-systems'))).toBe(false);
  });

  it('refuses a taken name, by folder and by catalog', () => {
    expect(createAdapter(options('kite')).ok).toBe(true);
    expect(createAdapter(options('kite'))).toMatchObject({
      ok: false,
      error: expect.stringContaining('already exists'),
    });
    mkdirSync(path.join(root, 'catalogs/mantine@9.9.0'), { recursive: true });
    writeFileSync(path.join(root, 'catalogs/mantine@9.9.0/catalog.json'), '{}');
    expect(createAdapter(options('mantine'))).toMatchObject({
      ok: false,
      error: expect.stringContaining('already a design system'),
    });
  });

  it('refuses a folder that is not there', () => {
    expect(createAdapter(options('kite', path.join(root, 'missing')))).toMatchObject({
      ok: false,
      error: expect.stringContaining('is not a folder'),
    });
  });
});
