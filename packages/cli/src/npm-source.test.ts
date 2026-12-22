import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PnpmRunner } from '@screen-builder/adapter-generic/npm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNpmAdapter, formatCreated } from './create-adapter.ts';
import { fetchGitSources } from './fetch.ts';
import { REPO_ROOT } from './sources.ts';

const KITE = path.join(REPO_ROOT, 'fixtures/kite-ui');
const NOW = new Date('2026-12-17T12:00:00.000Z');
const LOCKFILE = 'lockfileVersion: 9\n';
const WORKSPACE = 'packages:\n  - "design-systems/*"\n';

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'npm-source-'));
  mkdirSync(path.join(root, 'catalogs'));
  mkdirSync(path.join(root, 'design-systems'));
  writeFileSync(path.join(root, 'pnpm-lock.yaml'), LOCKFILE);
  writeFileSync(path.join(root, 'pnpm-workspace.yaml'), WORKSPACE);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** A pnpm whose registry holds kite-ui 0.1.0 (old) and 0.2.0 (three hours old), without a network. */
function fakePnpm(fail?: string): PnpmRunner {
  return async (args, { cwd }) => {
    if (args[0] === 'config') return { code: 0, stdout: 'undefined\n', stderr: '' };
    if (args[0] === 'view') {
      return {
        code: 0,
        stdout: JSON.stringify({
          time: { '0.1.0': '2026-11-01T00:00:00.000Z', '0.2.0': '2026-12-17T09:00:00.000Z' },
          versions: ['0.1.0', '0.2.0'],
          'dist-tags': { latest: '0.2.0' },
        }),
        stderr: '',
      };
    }
    if (fail) return { code: 1, stdout: '', stderr: fail };
    const version = args[1]?.replace(/^.*@/, '') ?? '';
    const library = path.join(root, 'node_modules/.pnpm/kite-ui', 'node_modules/kite-ui');
    cpSync(KITE, library, {
      recursive: true,
      filter: (source) => !source.includes('node_modules'),
    });
    symlinkSync(path.join(KITE, 'node_modules'), path.join(library, 'node_modules'));
    const manifest = JSON.parse(readFileSync(path.join(library, 'package.json'), 'utf8'));
    writeFileSync(path.join(library, 'package.json'), JSON.stringify({ ...manifest, version }));
    const pkg = JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8'));
    writeFileSync(
      path.join(cwd, 'package.json'),
      JSON.stringify({ ...pkg, dependencies: { ...pkg.dependencies, 'kite-ui': version } }),
    );
    mkdirSync(path.join(cwd, 'node_modules'), { recursive: true });
    symlinkSync(library, path.join(cwd, 'node_modules/kite-ui'), 'dir');
    writeFileSync(path.join(root, 'pnpm-lock.yaml'), `${LOCKFILE}kite: ${version}\n`);
    return { code: 0, stdout: 'Done', stderr: '' };
  };
}

const options = (extra: { version?: string } = {}, runner = fakePnpm()) => ({
  root,
  catalogsDir: path.join(root, 'catalogs'),
  name: 'kite',
  package: 'kite-ui',
  npm: { runner, now: () => NOW },
  ...extra,
});

describe('createNpmAdapter', () => {
  it('installs the newest version old enough, and writes the folder with an npm source', async () => {
    const created = await createNpmAdapter(options());
    if (!created.ok) throw new Error(created.error);
    expect(created.value).toMatchObject({ version: '0.1.0', packageName: 'kite-ui' });
    expect(created.value.components).toContain('Button');
    const dir = path.join(root, 'design-systems/kite');
    expect(JSON.parse(readFileSync(path.join(dir, 'design-system.json'), 'utf8')).source).toEqual({
      kind: 'npm',
      package: 'kite-ui',
      version: '0.1.0',
    });
    expect(
      JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).dependencies['kite-ui'],
    ).toBe('0.1.0');
    for (const file of ['props.ts', 'components.ts', 'TODO.md', 'tsconfig.json']) {
      expect(existsSync(path.join(dir, file))).toBe(true);
    }
    expect(existsSync(path.join(root, '.screen-builder/snapshots/kite'))).toBe(false);
    expect(formatCreated('kite', created.value, root).join('\n')).toContain(
      'pnpm cli extract --ds kite',
    );
  });

  it('refuses a version that is too new, and cleans up after a failed install', async () => {
    const tooNew = await createNpmAdapter(options({ version: '0.2.0' }));
    expect(tooNew.ok).toBe(false);
    expect(!tooNew.ok && tooNew.error).toContain('too new');
    const failed = await createNpmAdapter(
      options(
        {},
        fakePnpm('[ERR_PNPM_FETCH_401] GET https://npm.acme.example/kite-ui: Unauthorized - 401'),
      ),
    );
    expect(!failed.ok && failed.error).toContain('npm login --registry https://npm.acme.example');
    expect(existsSync(path.join(root, 'design-systems/kite'))).toBe(false);
    expect(readFileSync(path.join(root, 'pnpm-lock.yaml'), 'utf8')).toBe(LOCKFILE);
  });

  it('refuses a name that is taken, before installing', async () => {
    mkdirSync(path.join(root, 'design-systems/kite'));
    const created = await createNpmAdapter(options());
    expect(!created.ok && created.error).toContain('already exists');
  });
});

describe('fetch for an npm source', () => {
  it('says whether the package is installed, and tells a fresh checkout to run pnpm install', async () => {
    const created = await createNpmAdapter(options());
    expect(created.ok).toBe(true);
    const present = await fetchGitSources(root, { ds: 'kite' });
    expect(present).toEqual({
      ok: true,
      value: [
        { name: 'kite', status: 'present', message: 'kite: npm kite-ui@0.1.0 is installed.' },
      ],
    });
    rmSync(path.join(root, 'design-systems/kite/node_modules'), { recursive: true });
    const missing = await fetchGitSources(root, { ds: 'kite' });
    expect(missing.ok && missing.value[0]).toMatchObject({ status: 'failed' });
    expect(missing.ok && missing.value[0]?.message).toContain('pnpm install');
  });
});
