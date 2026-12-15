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
      body: { issues: [], version: expect.stringMatching(/^[0-9a-f]{16}$/) },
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

describe('saving over a change made elsewhere', () => {
  const version = async (store: ReturnType<typeof createMemoryStore>) =>
    ((await handleScreens(store, 'GET', '/login', undefined)).body as { version: string }).version;

  it('saves when If-Match is the version on disk, and answers 409 when it is not', async () => {
    const store = createMemoryStore();
    await handleScreens(store, 'PUT', '/login', emptySpec('Login'));
    const loaded = await version(store);

    // Someone else (an agent over MCP) saves in between.
    await store.save('login', emptySpec('Changed elsewhere'));

    const refused = await handleScreens(store, 'PUT', '/login', emptySpec('Mine'), {
      ifMatch: loaded,
    });
    expect(refused).toEqual({
      status: 409,
      body: { code: 'conflict', message: expect.any(String), currentVersion: await version(store) },
    });
    const kept = await handleScreens(store, 'GET', '/login', undefined);
    expect(kept.body).toMatchObject({ spec: { name: 'Changed elsewhere' } });

    const retried = await handleScreens(store, 'PUT', '/login', emptySpec('Mine'), {
      ifMatch: await version(store),
    });
    expect(retried.status).toBe(200);
  });

  it('answers 409 to a create-only save of a screen that exists', async () => {
    const store = createMemoryStore();
    expect(
      (await handleScreens(store, 'PUT', '/login', emptySpec('Login'), { createOnly: true }))
        .status,
    ).toBe(200);
    expect(
      (await handleScreens(store, 'PUT', '/login', emptySpec('Again'), { createOnly: true }))
        .status,
    ).toBe(409);
  });

  it('overwrites without conditions, as before', async () => {
    const store = createMemoryStore();
    await handleScreens(store, 'PUT', '/login', emptySpec('Login'));
    expect((await handleScreens(store, 'PUT', '/login', emptySpec('Other'))).status).toBe(200);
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
    expect((await handleScreens(store, 'PUT', '/login', emptySpec('Login'))).body).toMatchObject({
      issues: [],
    });
    expect((await handleScreens(store, 'PUT', '/home', acmeSpec)).body).toMatchObject({
      issues: [],
    });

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
