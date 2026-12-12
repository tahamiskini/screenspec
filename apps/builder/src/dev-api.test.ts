import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCatalogsValidator, createMemoryStore } from '@screen-builder/screens-store';
import { acmeCatalog, acmeSpec } from '@screen-builder/spec/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleScreens } from './dev-api.ts';
import { catalog, emptySpec } from './testing/mantine.ts';

describe('handleScreens', () => {
  it('saves, lists and loads a screen', async () => {
    const store = createMemoryStore();
    expect(await handleScreens(store, 'PUT', '/login', emptySpec('Login'))).toEqual({
      status: 200,
      body: { issues: [] },
    });
    const list = await handleScreens(store, 'GET', '', undefined);
    expect(list.body).toEqual([expect.objectContaining({ name: 'login', title: 'Login' })]);
    const loaded = await handleScreens(store, 'GET', '/login', undefined);
    expect(loaded.status).toBe(200);
  });

  it.each<[string, string, string, unknown, number]>([
    ['a missing screen', 'GET', '/nope', undefined, 404],
    ['a bad name', 'GET', '/..%2Fsecrets', undefined, 400],
    ['a body that is not JSON', 'PUT', '/login', undefined, 400],
    ['a body that is not a spec', 'PUT', '/login', { hello: 1 }, 422],
    ['an unsupported method', 'DELETE', '/login', undefined, 405],
    ['a write to the list', 'PUT', '', {}, 405],
  ])('answers %s with %s', async (_case, method, path, body, status) => {
    expect((await handleScreens(createMemoryStore(), method, path, body)).status).toBe(status);
  });
});

describe('saving with several catalogs', () => {
  let store: ReturnType<typeof createMemoryStore>;

  beforeAll(async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'dev-api-'));
    for (const [id, content] of [
      ['mantine@9.9.0', catalog],
      ['acme@1.0.0', acmeCatalog],
    ] as const) {
      await mkdir(path.join(dir, id));
      await writeFile(path.join(dir, id, 'catalog.json'), JSON.stringify(content));
    }
    store = createMemoryStore({}, createCatalogsValidator(dir));
  });

  it('checks each spec against the catalog it names', async () => {
    expect((await handleScreens(store, 'PUT', '/login', emptySpec('Login'))).body).toEqual({
      issues: [],
    });
    expect((await handleScreens(store, 'PUT', '/home', acmeSpec)).body).toEqual({ issues: [] });

    // A Mantine component in an acme screen is wrong for acme, not for Mantine.
    const wrong = { ...acmeSpec, regions: { main: [{ id: 'n1', component: 'Button' }] } };
    const saved = await handleScreens(store, 'PUT', '/wrong', wrong);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      issues: [{ code: 'unknown_component', path: 'regions.main[0].component' }],
    });
  });

  it('saves a spec whose catalog does not exist, with one designSystem issue', async () => {
    const spec = { ...acmeSpec, designSystem: { name: 'acme', version: '2.0.0' } };
    const saved = await handleScreens(store, 'PUT', '/gone', spec);

    expect(saved.status).toBe(200);
    const { issues } = saved.body as { issues: { path: string; message: string }[] };
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toBe('designSystem');
    expect(issues[0]?.message).toContain('acme@2.0.0');
    // It was written, and loads with the same issue.
    const loaded = await handleScreens(store, 'GET', '/gone', undefined);
    expect(loaded.body).toMatchObject({ spec, issues });
    expect((await handleScreens(store, 'GET', '', undefined)).body).toContainEqual(
      expect.objectContaining({ name: 'gone', issueCount: 1 }),
    );
  });
});
