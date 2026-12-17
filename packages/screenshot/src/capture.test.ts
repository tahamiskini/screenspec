import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { captureDesign, captureUrl, openBrowser, type ScreenBrowser } from './capture.ts';

let browser: ScreenBrowser | undefined;

beforeAll(async () => {
  const opened = await openBrowser();
  if (opened.ok) browser = opened.value;
});
afterAll(() => browser?.close());

const page = (body: string) => `data:text/html,${encodeURIComponent(body)}`;

describe('captureUrl', () => {
  it('takes a full-page PNG at the asked width', async (context) => {
    if (!browser) return context.skip();
    const result = await captureUrl(
      browser,
      page('<body style="margin:0"><div style="height:1500px;background:#eee"></div></body>'),
      375,
    );
    if (!result.ok) throw new Error(result.error);
    const png = PNG.sync.read(Buffer.from(result.value));
    expect(png.width).toBe(375);
    expect(png.height).toBe(1500);
  });

  it('says so when nothing is listening', async (context) => {
    if (!browser) return context.skip();
    const result = await captureUrl(browser, 'http://127.0.0.1:9/', 375);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toContain("Can't open http://127.0.0.1:9/");
  });
});

describe('captureDesign', () => {
  it('hands the screen to the page and returns an error value when the page reports one', async (context) => {
    if (!browser) return context.skip();
    const preview = page(
      `<script>document.documentElement.dataset.captureError = JSON.stringify(window.__SCREEN_BUILDER_CAPTURE__.name)</script>`,
    );
    const result = await captureDesign(browser, {
      preview,
      screen: { name: 'login', spec: {} as never, version: 'v1' },
      width: 768,
    });
    expect(result).toEqual({
      ok: false,
      error:
        'The preview file can\'t show this screen: "login". Rebuild it with `pnpm build:preview`.',
    });
  });
});
