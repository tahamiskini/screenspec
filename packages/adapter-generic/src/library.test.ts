import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DesignSystemFile } from '@screen-builder/catalog';
import { afterAll, describe, expect, it } from 'vitest';
import {
  catalogSource,
  cloneFolder,
  folderVersion,
  installedVersion,
  libraryFolder,
  libraryPackage,
  libraryVersion,
  stagedCloneFolder,
} from './library.ts';
import { kite } from './testing/kite.ts';

const root = mkdtempSync(path.join(tmpdir(), 'generic-library-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** A library folder with the given files (path to text) and a package.json. */
function library(
  name: string,
  files: Record<string, string>,
  pkg = { name: 'kite-ui', version: '0.1.0' },
) {
  const dir = path.join(root, name);
  for (const [file, text] of Object.entries({ 'package.json': JSON.stringify(pkg), ...files })) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

const digest = (...parts: string[]) =>
  createHash('sha256').update(parts.join('')).digest('hex').slice(0, 8);

describe('folderVersion', () => {
  it('is the package version and a hash over the TypeScript files, sorted by path', () => {
    const dir = library('hashed', {
      'src/b.ts': 'export const b = 2;',
      'a.tsx': 'export const a = 1;',
      'types/c.d.ts': 'export declare const c: 3;',
    });
    expect(folderVersion(dir)).toBe(
      `0.1.0-${digest(
        'a.tsx\0export const a = 1;\0',
        'src/b.ts\0export const b = 2;\0',
        'types/c.d.ts\0export declare const c: 3;\0',
      )}`,
    );
  });

  it('ignores other files, node_modules and dot-folders', () => {
    const files = { 'index.ts': 'export {};' };
    const plain = folderVersion(library('plain', files));
    const noisy = folderVersion(
      library('noisy', {
        ...files,
        'README.md': 'hello',
        'styles.css': 'a {}',
        'node_modules/dep/index.ts': 'export {};',
        '.turbo/cache.ts': 'export {};',
        'dist/index.js': 'x',
      }),
    );
    expect(noisy).toBe(plain);
  });

  it('changes when a file changes or the version does', () => {
    const base = folderVersion(library('v1', { 'index.ts': 'a' }));
    expect(folderVersion(library('v2', { 'index.ts': 'b' }))).not.toBe(base);
    expect(
      folderVersion(library('v3', { 'index.ts': 'a' }, { name: 'kite-ui', version: '0.2.0' })),
    ).toBe(`0.2.0-${base.split('-')[1]}`);
  });

  it('throws when the folder has no package.json', () => {
    expect(() => folderVersion(path.join(root, 'nowhere'))).toThrow('no package.json');
  });
});

describe('libraryPackage and installedVersion', () => {
  it('reads the name from the folder source, relative to the design system folder', () => {
    const dir = library('lib', {}, { name: '@acme/ui', version: '1.0.0' });
    const file = { ...kite, source: { kind: 'folder' as const, path: '../lib' } };
    expect(libraryPackage(path.join(root, 'design'), file)).toBe('@acme/ui');
    expect(libraryPackage(root, { ...file, source: { kind: 'folder', path: dir } })).toBe(
      '@acme/ui',
    );
  });

  it('is the package of an npm source', () => {
    const file = {
      ...kite,
      source: { kind: 'npm' as const, package: '@acme/ui', version: '2.5.0' },
    };
    expect(libraryPackage(root, file)).toBe('@acme/ui');
  });

  it('reads the installed version of an npm package', () => {
    const dir = path.join(root, 'ds');
    mkdirSync(path.join(dir, 'node_modules/@acme/ui'), { recursive: true });
    writeFileSync(
      path.join(dir, 'node_modules/@acme/ui/package.json'),
      JSON.stringify({ name: '@acme/ui', version: '2.5.0' }),
    );
    expect(installedVersion(dir, '@acme/ui')).toBe('2.5.0');
  });
});

describe('a git source', () => {
  const COMMIT = 'a'.repeat(40);
  const NEXT = 'b'.repeat(40);
  const source = (commit: string) =>
    ({
      ...kite,
      source: { kind: 'git', url: 'https://github.com/acme/ui.git', ref: 'v1.2.0', commit },
    }) satisfies DesignSystemFile;

  /** A repository root with `design-systems/ui` and clones at the given commits (`undefined` for none). */
  function repository(name: string, active?: string, staged?: string) {
    const base = path.join(root, name);
    const dir = path.join(base, 'design-systems', 'ui');
    mkdirSync(dir, { recursive: true });
    for (const [folder, commit] of [
      [cloneFolder(dir), active],
      [stagedCloneFolder(dir), staged],
    ] as const) {
      if (commit === undefined) continue;
      mkdirSync(path.join(folder, '.git'), { recursive: true });
      writeFileSync(path.join(folder, '.git/HEAD'), `${commit}\n`);
      writeFileSync(
        path.join(folder, 'package.json'),
        JSON.stringify({ name: 'ui-lib', version: '1.2.0' }),
      );
    }
    return dir;
  }

  it('reads the library from .screen-builder/sources/<name> next to design-systems/', () => {
    const dir = repository('git-plain', COMMIT);
    expect(cloneFolder(dir)).toBe(path.join(root, 'git-plain', '.screen-builder/sources/ui'));
    expect(libraryFolder(dir, source(COMMIT))).toBe(cloneFolder(dir));
    expect(libraryPackage(dir, source(COMMIT))).toBe('ui-lib');
  });

  it('pins the version to the package version and the first 8 characters of the commit', () => {
    const dir = repository('git-version', COMMIT);
    expect(libraryVersion(dir, source(COMMIT))).toBe('1.2.0-aaaaaaaa');
  });

  it('uses the staged clone when it is the one the file records, and the active one otherwise', () => {
    const dir = repository('git-staged', COMMIT, NEXT);
    expect(libraryFolder(dir, source(NEXT))).toBe(stagedCloneFolder(dir));
    expect(libraryFolder(dir, source(COMMIT))).toBe(cloneFolder(dir));
  });

  it('says to run `pnpm cli fetch` when the clone is missing', () => {
    const dir = repository('git-missing');
    expect(() => libraryFolder(dir, source(COMMIT))).toThrow(
      'The clone of github.com/acme/ui@v1.2.0 is missing: run `pnpm cli fetch --ds ui`.',
    );
  });

  it('says to run `pnpm cli fetch` when the clone is at another commit', () => {
    const dir = repository('git-stale', COMMIT);
    expect(() => libraryFolder(dir, source(NEXT))).toThrow(
      /is at aaaaaaaa, but design-systems\/ui\/design-system.json records bbbbbbbb: run `pnpm cli fetch --ds ui`/,
    );
  });

  it('is described in the catalog as git:<host>/<owner>/<repo>@<tag>, without credentials', () => {
    expect(catalogSource(source(COMMIT))).toBe('git:github.com/acme/ui@v1.2.0');
  });
});
