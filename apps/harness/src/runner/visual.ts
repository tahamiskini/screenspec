import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { captureDesign, captureUrl, compareImages, openBrowser } from '@screen-builder/screenshot';
import type { Visual } from '../run-record.ts';
import { toVisual, visualFiles } from '../visual-score.ts';
import { PREVIEW_FILE } from './paths.ts';
import type { LoadedScreen } from './run-one.ts';
import { serveDirectory } from './static-server.ts';

/** The page width the visual score is taken at, in pixels. */
export const VISUAL_WIDTH = 1280;

/** A visual score, or the reason there is none. Never an error: a run without one is still a run. */
export type VisualOutcome =
  | { readonly visual: Visual; readonly note?: undefined }
  | { readonly visual?: undefined; readonly note: string };

/**
 * Takes the visual score of a built app: serves `dist`, photographs it and the saved screen (drawn by the
 * preview file) at {@link VISUAL_WIDTH}, compares them, and writes the four pictures into `folder`. When
 * the preview file or Chromium is missing, or anything fails, returns a note instead of a score.
 */
export async function scoreVisual(
  dist: string,
  screen: LoadedScreen,
  folder: string,
  preview = PREVIEW_FILE,
): Promise<VisualOutcome> {
  if (!existsSync(preview)) {
    return { note: `no visual score: ${preview} is missing. Run \`pnpm build:preview\`.` };
  }
  if (!existsSync(path.join(dist, 'index.html'))) {
    return { note: `no visual score: ${dist} has no index.html (the build made no app)` };
  }
  const browser = await openBrowser();
  if (!browser.ok) return { note: `no visual score: ${browser.error}` };
  let server: Awaited<ReturnType<typeof serveDirectory>> | undefined;
  try {
    server = await serveDirectory(dist);
    const design = await captureDesign(browser.value, {
      preview,
      screen: { name: screen.name, spec: screen.spec, version: 'harness' },
      width: VISUAL_WIDTH,
    });
    if (!design.ok) return { note: `no visual score: ${design.error}` };
    const built = await captureUrl(browser.value, server.url, VISUAL_WIDTH);
    if (!built.ok) return { note: `no visual score: ${built.error}` };
    const comparison = compareImages(design.value, built.value);
    const files = visualFiles(VISUAL_WIDTH);
    await Promise.all([
      writeFile(path.join(folder, files.design), design.value),
      writeFile(path.join(folder, files.built), built.value),
      writeFile(path.join(folder, files.diff), comparison.diff),
      writeFile(path.join(folder, files.sideBySide), comparison.sideBySide),
    ]);
    return { visual: toVisual(comparison, VISUAL_WIDTH) };
  } catch (error) {
    return { note: `no visual score: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    await server?.close();
    await browser.value.close();
  }
}
