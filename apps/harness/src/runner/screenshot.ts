import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** The browser window the baseline screenshot is taken in. */
export const VIEWPORT = { width: 1280, height: 900 } as const;

/** The message when the builder is not running. */
export function unreachableMessage(builderUrl: string): string {
  return `The builder is not reachable at ${builderUrl}. Start it with \`pnpm dev\` (or pass --builder-url), then run the harness again.`;
}

/** Whether the builder answers at `builderUrl`. */
export async function builderIsReachable(builderUrl: string): Promise<boolean> {
  try {
    const response = await fetch(builderUrl, { signal: AbortSignal.timeout(5000) });
    return response.ok;
  } catch {
    return false;
  }
}

/** Takes a full-page screenshot of each screen's live view and saves it as `<folder>/<name>.png`. */
export async function takeScreenshots(
  builderUrl: string,
  names: readonly string[],
  folder: string,
): Promise<void> {
  const { chromium } = await import('playwright');
  await mkdir(folder, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: VIEWPORT });
    for (const name of names) {
      await page.goto(`${builderUrl.replace(/\/$/, '')}/view/${encodeURIComponent(name)}`, {
        waitUntil: 'networkidle',
      });
      await writeFile(path.join(folder, `${name}.png`), await page.screenshot({ fullPage: true }));
    }
  } finally {
    await browser.close();
  }
}
