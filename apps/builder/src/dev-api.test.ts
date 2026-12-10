import { createMemoryStore } from '@screen-builder/screens-store';
import { describe, expect, it } from 'vitest';
import { emptySpec } from './catalog.ts';
import { handleScreens } from './dev-api.ts';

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
