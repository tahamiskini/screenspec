import { createMemoryStore } from '@screen-builder/screens-store';
import { describe, expect, it } from 'vitest';
import { type Capture, handleCompare } from './compare-api.ts';

const spec = {
  specVersion: 1,
  designSystem: { name: 'mantine', version: '9.9.0' },
  name: 'Login',
  layout: 'single-column',
  regions: { main: [] },
};

const fixture = async (name: string) =>
  new Uint8Array(
    await (await import('node:fs/promises')).readFile(
      new URL(`../../../packages/screenshot/fixtures/${name}.png`, import.meta.url),
    ),
  );

/** Pictures from fixture files, and a record of what was asked for. */
function fakeCapture(options: { built?: string; designError?: string; builtError?: string } = {}) {
  const calls: string[] = [];
  const capture: Capture = {
    async design(screen, previewUrl, width) {
      calls.push(`design ${screen.name} ${previewUrl} ${width}`);
      return options.designError
        ? { ok: false, error: options.designError }
        : { ok: true, value: await fixture('base') };
    },
    async url(url, width) {
      calls.push(`url ${url} ${width}`);
      return options.builtError
        ? { ok: false, error: options.builtError }
        : { ok: true, value: await fixture(options.built ?? 'base') };
    },
    async close() {},
  };
  return { capture, calls };
}

function env(capture: Capture) {
  return { store: createMemoryStore({ login: JSON.stringify(spec) }), capture };
}

const post = (capture: Capture, name: string, body: unknown, host = 'localhost:5185') =>
  handleCompare(env(capture), 'POST', `/${name}`, body, host);

describe('handleCompare', () => {
  it('draws the design from the dev server’s own preview.html and answers a pass', async () => {
    const { capture, calls } = fakeCapture();
    const response = await post(capture, 'login', {
      url: 'http://localhost:5190/login',
      width: 768,
    });

    expect(calls).toEqual([
      'design login http://localhost:5185/preview.html 768',
      'url http://localhost:5190/login 768',
    ]);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      pass: true,
      share: 0,
      width: 768,
      regions: [],
      design: expect.any(String),
      built: expect.any(String),
      diff: expect.any(String),
    });
  });

  it('answers a fail with the regions and sizes', async () => {
    const response = await post(fakeCapture({ built: 'block' }).capture, 'login', {
      url: 'https://example.test/login',
    });

    expect(response.status).toBe(200);
    const body = response.body as {
      pass: boolean;
      width: number;
      regions: unknown[];
      size: unknown;
    };
    expect(body.pass).toBe(false);
    expect(body.width).toBe(1280);
    expect(body.regions.length).toBeGreaterThan(0);
    expect(body.size).toEqual({ width: expect.any(Number), height: expect.any(Number) });
  });

  it.each([
    ['a file: URL', { url: 'file:///etc/passwd', width: 1280 }],
    ['a data: URL', { url: 'data:text/html,hi', width: 1280 }],
    ['no URL', { width: 1280 }],
    ['a width that is not offered', { url: 'http://localhost:5190/', width: 500 }],
    ['no body', undefined],
  ])('refuses %s with 400 before taking a picture', async (_name, body) => {
    const { capture, calls } = fakeCapture();
    const response = await post(capture, 'login', body);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'invalid_request', message: expect.any(String) });
    expect(calls).toEqual([]);
  });

  it('answers 404 for a screen that is not saved', async () => {
    const response = await post(fakeCapture().capture, 'nope', { url: 'http://localhost:5190/' });
    expect(response.status).toBe(404);
  });

  it.each([
    [
      'Chromium is missing',
      { designError: 'Chromium is not installed. Run `pnpm exec playwright install chromium`.' },
      'Chromium is not installed. Run `pnpm exec playwright install chromium`.',
    ],
    [
      'the URL is unreachable',
      { builtError: "Can't open http://localhost:1/: nothing is listening there." },
      "Can't open http://localhost:1/: nothing is listening there.",
    ],
  ])('answers 422 with the message when %s', async (_name, options, message) => {
    const response = await post(fakeCapture(options).capture, 'login', {
      url: 'http://localhost:1/',
    });

    expect(response.status).toBe(422);
    expect(response.body).toEqual({ code: 'capture_failed', message });
  });

  it('only answers POST', async () => {
    const response = await handleCompare(
      env(fakeCapture().capture),
      'GET',
      '/login',
      undefined,
      'localhost:5185',
    );
    expect(response.status).toBe(405);
  });
});
