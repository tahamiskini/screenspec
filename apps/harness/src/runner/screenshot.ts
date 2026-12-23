import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { openBrowser } from '@screen-builder/screenshot';
import { PREVIEW_FILE } from './paths.ts';
import type { LoadedScreen } from './run-one.ts';
import { designPicture } from './visual.ts';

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
    for (const screen of screens) {
      const { name } = screen;
      const picture = await designPicture(browser.value, screen, preview);
      if (!picture.ok) throw new Error(`Screen ${name}: ${picture.error}`);
      await writeFile(path.join(folder, `${name}.png`), picture.value);
    }
  } finally {
    await browser.value.close();
  }
}
