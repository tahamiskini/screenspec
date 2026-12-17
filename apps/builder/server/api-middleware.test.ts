import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMemoryStore } from '@screen-builder/screens-store';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { handleScreens } from '../src/dev-api.ts';
import { emptySpec } from '../src/testing/mantine.ts';
import { createApiMiddleware } from './api-middleware.ts';

const store = createMemoryStore();
const errors: unknown[] = [];
let server: Server;
let base: string;

beforeAll(async () => {
  const screens = createApiMiddleware(
    (method, url, body) => handleScreens(store, method, url, body),
    (error) => errors.push(error),
  );
  const boom = createApiMiddleware(
    () => Promise.reject(new Error('bug')),
    (error) => errors.push(error),
  );
  server = createServer((req, res) => {
    // Connect strips the mount path before the middleware sees the URL; so do we
    if (req.url?.startsWith('/boom')) {
      req.url = req.url.slice('/boom'.length);
      boom(req, res);
      return;
    }
    req.url = req.url?.replace(/^\/api\/screens/, '') ?? '';
    screens(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

const save = (headers: Record<string, string>, body = JSON.stringify(emptySpec('Login'))) =>
  fetch(`${base}/api/screens/login`, { method: 'PUT', headers, body });

describe('the write guard on the dev API', () => {
  it('saves a screen sent as JSON from the server’s own origin', async () => {
    const response = await save({ 'content-type': 'application/json', origin: base });
    expect(response.status).toBe(200);
    expect((await store.list()).map((screen) => screen.name)).toEqual(['login']);
  });

  it.each([
    ['another origin', { 'content-type': 'application/json', origin: 'https://evil.test' }],
    ['no origin', { 'content-type': 'application/json' }],
    ['a form content type', { 'content-type': 'application/x-www-form-urlencoded', origin: base }],
    ['no content type', { origin: base }],
  ])('refuses a write with %s, and saves nothing', async (_name, headers) => {
    const before = (await store.list()).map((screen) => screen.title);
    const response = await save(headers, JSON.stringify(emptySpec('Hijacked')));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'forbidden', message: expect.any(String) });
    expect((await store.list()).map((screen) => screen.title)).toEqual(before);
  });

  it('still answers reads from any origin the page could not read anyway', async () => {
    const response = await fetch(`${base}/api/screens`, {
      headers: { origin: 'https://evil.test' },
    });
    expect(response.status).toBe(200);
  });

  it('answers a handler that throws with 500 and reports it', async () => {
    const response = await fetch(`${base}/boom/x`);
    expect(response.status).toBe(500);
    expect(errors).toEqual([expect.objectContaining({ message: 'bug' })]);
  });
});
