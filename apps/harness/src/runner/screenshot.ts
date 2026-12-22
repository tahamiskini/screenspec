import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { captureDesign, openBrowser } from '@screen-builder/screenshot';
import { PREVIEW_FILE } from './paths.ts';
import type { LoadedScreen } from './run-one.ts';
import { VISUAL_WIDTH } from './visual.ts';

/**
 * Saves the picture each baseline agent is given as `<folder>/<name>.png`. It is the design picture the
 * visual score compares with, taken the same way, so an agent that copies it exactly scores 0%. Throws when
 * a picture can't be taken: a baseline run without one measures nothing.
 */
export async function takeScreenshots(
  screens: Iterable<LoadedScreen>,
  folder: string,
  preview = PREVIEW_FILE,
): Promise<void> {
  if (!existsSync(preview)) {
    throw new Error(
      `The baseline needs a picture of each screen, and ${preview} is missing. Run \`pnpm build:preview\`.`,
    );
  }
  const browser = await openBrowser();
  if (!browser.ok) throw new Error(browser.error);
  try {
    await mkdir(folder, { recursive: true });
    for (const { name, spec } of screens) {
      const picture = await captureDesign(browser.value, {
        preview,
        screen: { name, spec, version: 'harness' },
        width: VISUAL_WIDTH,
      });
      if (!picture.ok) throw new Error(`Screen ${name}: ${picture.error}`);
      await writeFile(path.join(folder, `${name}.png`), picture.value);
    }
  } finally {
    await browser.value.close();
  }
}
