import type { Result } from '@screen-builder/catalog';
import { err } from '@screen-builder/catalog';
import type { ScreensStore } from '@screen-builder/screens-store';
import {
  captureDesign,
  captureUrl,
  compareImages,
  openBrowser,
  type ScreenBrowser,
  type Width,
} from '@screen-builder/screenshot';
import type { Spec } from '@screen-builder/spec';
import { z } from 'zod';
import { COMPARE_WIDTHS, type CompareError, type CompareResponse } from '../src/compare-api.ts';
import type { ApiResponse } from '../src/dev-api.ts';

/** A saved screen as the preview page wants it. */
export interface ScreenToCapture {
  readonly name: string;
  readonly spec: Spec;
  readonly version: string;
}

/** The two pictures the compare route needs. Tests pass fakes; the dev server passes {@link createCapture}. */
export interface Capture {
  /** The screen drawn by the page at `previewUrl` (the dev server's own `/preview.html`). */
  design(
    screen: ScreenToCapture,
    previewUrl: string,
    width: Width,
  ): Promise<Result<Uint8Array, string>>;
  /** The page at `url`. */
  url(url: string, width: Width): Promise<Result<Uint8Array, string>>;
  /** Closes the browser, if one was started. */
  close(): Promise<void>;
}

/** Everything the handler reads or runs. */
export interface CompareEnv {
  readonly store: ScreensStore;
  readonly capture: Capture;
}

/**
 * Playwright-backed {@link Capture}: Chromium starts on the first picture, is reused, and closes with
 * `close()` (called when the dev server closes).
 */
export function createCapture(): Capture {
  let opening: Promise<Result<ScreenBrowser, string>> | undefined;
  const browser = () => {
    opening ??= openBrowser();
    return opening;
  };
  return {
    async design(screen, preview, width) {
      const opened = await browser();
      return opened.ok
        ? captureDesign(opened.value, { preview, screen, width })
        : err(opened.error);
    },
    async url(url, width) {
      const opened = await browser();
      return opened.ok ? captureUrl(opened.value, url, width) : err(opened.error);
    },
    async close() {
      const opened = await opening;
      if (opened?.ok) await opened.value.close();
    },
  };
}

const widthSchema = z.union(
  COMPARE_WIDTHS.map((width) => z.literal(width)) as [
    z.ZodLiteral<375>,
    z.ZodLiteral<768>,
    z.ZodLiteral<1280>,
  ],
);

const bodySchema = z.object({
  url: z
    .string({ error: 'Give the URL of your running app.' })
    .regex(/^https?:\/\/\S+$/, 'The URL must start with http:// or https://.'),
  width: widthSchema.default(1280),
});

function problem(status: number, code: CompareError['code'], message: string): ApiResponse {
  return { status, body: { code, message } satisfies CompareError };
}

const base64 = (png: Uint8Array) => Buffer.from(png).toString('base64');

/**
 * Handles `POST /api/compare/<name>` (ADR 35). `path` is the part after `/api/compare`; `host` is the
 * request's `Host`, which names the dev server whose `/preview.html` draws the design. Capture failures
 * (no Chromium, an unreachable URL, a screen the preview can't draw) are 422 with the message.
 */
export async function handleCompare(
  env: CompareEnv,
  method: string,
  path: string,
  body: unknown,
  host: string | undefined,
): Promise<ApiResponse> {
  const name = decodeURIComponent(path.replace(/^\/+/, '').replace(/\/+$/, ''));
  if (name === '' || method !== 'POST') {
    return problem(405, 'invalid_request', 'Use POST /api/compare/<screen name>.');
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return problem(400, 'invalid_request', parsed.error.issues[0]?.message ?? 'Invalid request.');
  }
  if (!host) return problem(400, 'invalid_request', 'The request has no Host header.');
  const { url, width } = parsed.data;

  const loaded = await env.store.load(name);
  if (!loaded.ok) {
    return problem(
      loaded.error.code === 'not_found' ? 404 : 422,
      'not_found',
      loaded.error.message,
    );
  }
  const screen = { name, spec: loaded.value.spec, version: loaded.value.version };

  const design = await env.capture.design(screen, `http://${host}/preview.html`, width);
  if (!design.ok) return problem(422, 'capture_failed', design.error);
  const built = await env.capture.url(url, width);
  if (!built.ok) return problem(422, 'capture_failed', built.error);

  const comparison = compareImages(design.value, built.value);
  const response: CompareResponse = {
    pass: comparison.pass,
    share: comparison.share,
    threshold: comparison.threshold,
    regions: comparison.regions,
    width,
    size: { width: comparison.width, height: comparison.height },
    designSize: comparison.designSize,
    builtSize: comparison.builtSize,
    design: base64(design.value),
    built: base64(built.value),
    diff: base64(comparison.diff),
  };
  return { status: 200, body: response };
}
