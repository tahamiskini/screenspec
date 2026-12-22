import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { captureDesign, compareImages, openBrowser } from '@screen-builder/screenshot';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LoadedScreen } from './run-one.ts';
import { takeScreenshots } from './screenshot.ts';
import { VISUAL_WIDTH } from './visual.ts';

// Draws the screen's name in a box that touches the page's edges, so any padding or offset shows
const PREVIEW = `<body style="margin:0"><div style="height:200px;background:#123"></div><script>
document.querySelector('div').textContent = window.__SCREEN_BUILDER_CAPTURE__.name;
document.documentElement.dataset.captureReady = '';
</script></body>`;

const screen = { name: 'login', spec: {} } as LoadedScreen;

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), 'harness-pictures-'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

describe('takeScreenshots', () => {
  it('gives the baseline the same picture the visual score compares with', async (context) => {
    const browser = await openBrowser();
    if (!browser.ok) return context.skip();
    try {
      const preview = path.join(folder, 'preview.html');
      await writeFile(preview, PREVIEW);
      await takeScreenshots([screen], folder, preview);
      const design = await captureDesign(browser.value, {
        preview,
        screen: { name: screen.name, spec: screen.spec, version: 'harness' },
        width: VISUAL_WIDTH,
      });
      if (!design.ok) throw new Error(design.error);
      const given = await readFile(path.join(folder, 'login.png'));
      expect(compareImages(design.value, given).share).toBe(0);
    } finally {
      await browser.value.close();
    }
  });

  it('stops when the preview file is missing', async () => {
    await expect(
      takeScreenshots([screen], folder, path.join(folder, 'missing.html')),
    ).rejects.toThrow('pnpm build:preview');
  });
});
