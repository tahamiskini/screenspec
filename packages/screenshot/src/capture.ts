import { pathToFileURL } from 'node:url';
import { err, ok, type Result } from '@screen-builder/catalog';
import type { Spec } from '@screen-builder/spec';
import type { Browser, Page } from 'playwright';

/** The page widths a picture can be taken at: the builder's device widths (ADR 28). */
export const WIDTHS = [375, 768, 1280] as const;

/** One of {@link WIDTHS}. */
export type Width = (typeof WIDTHS)[number];

/** The fixed viewport height; a full-page picture grows past it. */
const VIEWPORT_HEIGHT = 800;

const MISSING_CHROMIUM = 'Chromium is not installed. Run `pnpm exec playwright install chromium`.';

/** A headless Chromium from {@link openBrowser}. Close it when done. */
export interface ScreenBrowser {
  close(): Promise<void>;
}

/** The Playwright browser behind each {@link ScreenBrowser}, so callers never need Playwright's types. */
const engines = new WeakMap<ScreenBrowser, Browser>();

/** The Playwright browser of a handle, for this package only. */
export function engine(browser: ScreenBrowser): Browser {
  const found = engines.get(browser);
  if (!found) throw new Error('Not a browser from openBrowser()');
  return found;
}

/** What {@link captureDesign} draws. */
export interface DesignCapture {
  /** The built preview file (`pnpm build:preview`): a file path or an http(s) URL of `preview.html`. */
  readonly preview: string;
  /** The screen, as the `preview_screen` tool returns it. */
  readonly screen: { readonly name: string; readonly spec: Spec; readonly version: string };
  readonly width: Width;
}

/**
 * Starts headless Chromium. Playwright loads on the first call, so importing this package stays cheap. An
 * error value says what to do when Chromium is not installed.
 */
export async function openBrowser(): Promise<Result<ScreenBrowser, string>> {
  let browser: Browser;
  try {
    const { chromium } = await import('playwright');
    browser = await chromium.launch();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/Executable doesn't exist|playwright install/i.test(message)) return err(MISSING_CHROMIUM);
    return err(`Could not start Chromium: ${message.split('\n')[0]}`);
  }
  const handle: ScreenBrowser = { close: () => browser.close() };
  engines.set(handle, browser);
  return ok(handle);
}

/** Opens a page at the viewport every picture uses. */
export async function openPage(browser: Browser, width: Width) {
  const context = await browser.newContext({
    viewport: { width, height: VIEWPORT_HEIGHT },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  return { page: await context.newPage(), close: () => context.close() };
}

/** Waits for web fonts, then takes the full-page picture. */
async function shoot(page: Page): Promise<Uint8Array> {
  await page.evaluate('document.fonts.ready');
  return page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', type: 'png' });
}

/** A full-page PNG of `url` at `width`. An unreachable URL is an error value. */
export async function captureUrl(
  handle: ScreenBrowser,
  url: string,
  width: Width,
): Promise<Result<Uint8Array, string>> {
  const { page, close } = await openPage(engine(handle), width);
  try {
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const reason = /ERR_CONNECTION_REFUSED/.test(message)
        ? 'nothing is listening there. Is the app running?'
        : (message.split('\n')[0] ?? message);
      return err(`Can't open ${url}: ${reason}`);
    }
    return ok(await shoot(page));
  } finally {
    await close();
  }
}

/** The preview as a URL: an http(s), file or data URL stays, a file path becomes a file:// URL. */
function previewUrl(preview: string): string {
  return /^(https?|file|data):/.test(preview) ? preview : pathToFileURL(preview).href;
}

/**
 * A full-page PNG of a saved screen, drawn by the preview file with no host: the screen is handed over in
 * `window.__SCREEN_BUILDER_CAPTURE__` before the page loads, and the page says when it is drawn or why it
 * can't be. An error page is never photographed.
 */
export async function captureDesign(
  handle: ScreenBrowser,
  { preview, screen, width }: DesignCapture,
): Promise<Result<Uint8Array, string>> {
  const { page, close } = await openPage(engine(handle), width);
  try {
    // Scripts are strings, so this package needs no DOM types. JSON text is a JavaScript literal
    await page.addInitScript({
      content: `window.__SCREEN_BUILDER_CAPTURE__ = ${JSON.stringify(screen)};`,
    });
    try {
      await page.goto(previewUrl(preview), { waitUntil: 'networkidle', timeout: 30_000 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return err(`Can't open the preview file ${preview}: ${message.split('\n')[0]}`);
    }
    try {
      await page.waitForFunction(
        'document.documentElement.dataset.captureReady !== undefined || document.documentElement.dataset.captureError !== undefined',
        undefined,
        { timeout: 20_000 },
      );
    } catch {
      return err(cantShow('it did not finish drawing in 20 seconds'));
    }
    const failure = (await page.evaluate('document.documentElement.dataset.captureError')) as
      | string
      | undefined;
    if (failure !== undefined) return err(cantShow(failure));
    return ok(await shoot(page));
  } finally {
    await close();
  }
}

function cantShow(reason: string): string {
  return `The preview file can't show this screen: ${reason}. Rebuild it with \`pnpm build:preview\`.`;
}
