import { mkdir, mkdtemp, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { acmeCatalog, acmeSpec, fixtureCatalog, loginSpec } from '@screen-builder/spec/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createCatalogsValidator,
  listCatalogIds,
  readCatalog,
  readCatalogFolder,
} from './catalogs.ts';
import type { Validator } from './store.ts';

let dir: string;

async function writeCatalog(id: string, catalog: unknown) {
  await mkdir(path.join(dir, id), { recursive: true });
  await writeFile(path.join(dir, id, 'catalog.json'), JSON.stringify(catalog));
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'catalogs-'));
  await writeCatalog('mantine@9.9.0', fixtureCatalog);
  await writeCatalog('acme@1.0.0', acmeCatalog);
  await writeCatalog('old@0.1.0', { ...acmeCatalog, irVersion: 1 });
  await mkdir(path.join(dir, 'empty@1.0.0'));
});

describe('readCatalog', () => {
  it('reads a catalog by id', () => {
    const result = readCatalog(dir, 'acme@1.0.0');
    expect(result.ok && result.value.designSystem.name).toBe('acme');
  });

  it('returns the cached catalog until the file changes', async () => {
    const first = readCatalog(dir, 'acme@1.0.0');
    const second = readCatalog(dir, 'acme@1.0.0');
    expect(first.ok && second.ok && first.value === second.value).toBe(true);

    const file = path.join(dir, 'acme@1.0.0', 'catalog.json');
    await writeFile(file, JSON.stringify({ ...acmeCatalog, types: {} }));
    await utimes(file, new Date(), new Date(Date.now() + 5000));
    const third = readCatalog(dir, 'acme@1.0.0');
    expect(third.ok && first.ok && third.value !== first.value).toBe(true);
  });

  it.each([
    ['a missing catalog', 'nope@1.0.0', /No catalog nope@1\.0\.0 at .*\(not found\)/],
    ['an id that escapes the folder', '../etc@1', /is not a catalog id/],
    ['an old catalog format', 'old@0.1.0', /uses catalog format 1/],
  ])('reports %s', (_label, id, message) => {
    const result = readCatalog(dir, id);
    expect(!result.ok && result.error).toMatch(message);
  });
});

describe('readCatalogFolder', () => {
  it('reads a folder given by path', () => {
    expect(readCatalogFolder(path.join(dir, 'mantine@9.9.0')).ok).toBe(true);
  });
});

describe('listCatalogIds', () => {
  it('lists folders that hold a catalog, sorted', () => {
    expect(listCatalogIds(dir)).toEqual(['acme@1.0.0', 'mantine@9.9.0', 'old@0.1.0']);
  });

  it('is empty for a folder that does not exist', () => {
    expect(listCatalogIds(path.join(dir, 'nowhere'))).toEqual([]);
  });
});

describe('createCatalogsValidator', () => {
  let validate: Validator;
  beforeAll(() => {
    validate = createCatalogsValidator(dir);
  });

  it('checks each spec against the catalog it names', () => {
    expect(validate(loginSpec())).toEqual([]);
    expect(validate(acmeSpec)).toEqual([]);
    const wrong = {
      ...acmeSpec,
      regions: { main: [{ id: 'n1', component: 'Button' }] },
    };
    expect(validate(wrong).map((issue) => issue.code)).toEqual(['unknown_component']);
  });

  it('reports one designSystem issue for a catalog that is missing', () => {
    const issues = validate({ ...acmeSpec, designSystem: { name: 'acme', version: '2.0.0' } });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ path: 'designSystem', code: 'catalog_mismatch' });
    expect(issues[0]?.message).toContain('acme@2.0.0');
  });

  it('reports shape problems before looking for a catalog', () => {
    expect(validate({ nonsense: true }).map((issue) => issue.code)).toContain('invalid_shape');
  });
});
