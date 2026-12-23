/** Scenes 1, 2, 4, 5 and 7: the stage page, stepped through time. `node scene-stage.ts 4` records one. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SITE, SITE_URL } from './config.ts';
import { type Recorder, record } from './recorder.ts';

declare global {
  interface Window {
    ready?: boolean;
    seek(time: number): void;
  }
}

const IDS: Record<string, string> = {
  1: '1-result',
  2: '2-screenshot',
  4: '4-agent',
  5: '5-match',
  7: '7-end',
};

/** Moves the stage from `from` to `to` seconds. */
const play = (r: Recorder, from: number, to: number) =>
  r.timeline(from, to, (time) => r.page.evaluate((t) => window.seek(t), time));

const scenes: Record<string, (r: Recorder) => Promise<void>> = {
  1: async (r) => {
    await play(r, 0, 0.8);
    await r.hold(4.7);
  },
  2: async (r) => {
    await play(r, 0, 6.4);
    await r.hold(3.6);
  },
  4: async (r) => {
    const { pageAt } = JSON.parse(readFileSync(path.join(SITE, 'run.json'), 'utf8'));
    await play(r, 0, pageAt + 0.6);
    // The page is live: use it with the real mouse and keyboard
    const app = r.page.frameLocator('#built');
    await r.hold(0.8);
    await r.click(app.getByLabel('Full name'), 0.7);
    await r.type('Katherine Johnson', 0.06);
    await r.click(app.getByRole('combobox', { name: 'Role' }), 0.5);
    await r.hold(0.3);
    await r.click(app.getByRole('option', { name: 'Editor' }), 0.4);
    await r.click(app.getByRole('checkbox'), 0.5);
    await r.hold(1.2);
  },
  5: async (r) => {
    await play(r, 0, 7.2);
    await r.hold(2.6);
  },
  7: async (r) => {
    await play(r, 0, 1.2);
    await r.hold(5.3);
  },
};

await Promise.all(
  (process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenes)).map(async (scene) => {
    const r = await record(IDS[scene] ?? scene, { scale: 1 });
    r.page.on('pageerror', (error) => console.error(scene, error.message));
    await r.page.goto(`${SITE_URL}/stage.html?scene=${scene}`);
    await r.page.waitForFunction(() => window.ready === true);
    await r.page.waitForTimeout(500);
    await scenes[scene]?.(r);
    await r.finish();
  }),
);
