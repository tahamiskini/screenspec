import { err, type Result } from '@screen-builder/catalog';
import {
  captureDesign,
  captureUrl,
  openBrowser,
  type ScreenBrowser,
  type Width,
} from '@screen-builder/screenshot';
import type { Spec } from '@screen-builder/spec';

/** A saved screen as the preview page wants it. */
export interface ScreenToCapture {
  readonly name: string;
  readonly spec: Spec;
  readonly version: string;
}

/**
 * What the server needs from a browser (`--browser`, ADR 35): the two pictures. Tests pass a fake that
 * returns fixture PNGs; `main.ts` passes {@link createBrowserTools}.
 */
export interface BrowserTools {
  /** A PNG of the screen drawn by the preview file at `width`. */
  captureDesign(screen: ScreenToCapture, width: Width): Promise<Result<Uint8Array, string>>;
  /** A PNG of a running app's page at `width`. */
  captureUrl(url: string, width: Width): Promise<Result<Uint8Array, string>>;
  /** Closes the browser if one was started. */
  close(): Promise<void>;
}

/**
 * Playwright-backed {@link BrowserTools}. Chromium starts on the first picture, is reused, and is closed by
 * `close()`. `previewFile` is the built `preview.html` the server was given with `--preview`.
 */
export function createBrowserTools(previewFile: string): BrowserTools {
  let opening: Promise<Result<ScreenBrowser, string>> | undefined;
  const browser = () => {
    opening ??= openBrowser();
    return opening;
  };
  return {
    async captureDesign(screen, width) {
      const opened = await browser();
      if (!opened.ok) return err(opened.error);
      return captureDesign(opened.value, { preview: previewFile, screen, width });
    },
    async captureUrl(url, width) {
      const opened = await browser();
      if (!opened.ok) return err(opened.error);
      return captureUrl(opened.value, url, width);
    },
    async close() {
      const opened = await opening;
      if (opened?.ok) await opened.value.close();
    },
  };
}
