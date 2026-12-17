import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { folderSourcePaths } from './design-system-folders.ts';

describe('folderSourcePaths', () => {
  let root: string;
  const write = (name: string, text: string) => {
    mkdirSync(path.join(root, 'design-systems', name), { recursive: true });
    writeFileSync(path.join(root, 'design-systems', name, 'design-system.json'), text);
  };

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'screen-builder-folders-'));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('resolves relative folder sources against the design system folder and keeps absolute ones', () => {
    write('a', JSON.stringify({ source: { kind: 'folder', path: '../../../acme-ui' } }));
    write('b', JSON.stringify({ source: { kind: 'folder', path: '/libs/other' } }));
    expect(folderSourcePaths(root)).toEqual([path.resolve(root, '../acme-ui'), '/libs/other']);
  });

  it('skips npm sources, broken JSON and folders without a design-system.json', () => {
    write('npm', JSON.stringify({ source: { kind: 'npm', package: 'x', version: '1.0.0' } }));
    write('broken', '{ nope');
    write('empty-path', JSON.stringify({ source: { kind: 'folder', path: '' } }));
    mkdirSync(path.join(root, 'design-systems', 'stray'), { recursive: true });
    expect(folderSourcePaths(root)).toEqual([]);
  });

  it('finds the clone of a git source in .screen-builder/sources, named after the design system', () => {
    write(
      'hub',
      JSON.stringify({
        source: {
          kind: 'git',
          url: 'https://github.com/a/b.git',
          ref: 'v1',
          commit: 'a'.repeat(40),
        },
      }),
    );
    expect(folderSourcePaths(root)).toEqual([path.join(root, '.screen-builder/sources/hub')]);
  });

  it('finds nothing without a design-systems folder', () => {
    expect(folderSourcePaths(root)).toEqual([]);
  });
});
