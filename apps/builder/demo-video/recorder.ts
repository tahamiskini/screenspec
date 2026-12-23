import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type Browser, chromium, type Locator, type Page } from '@playwright/test';
import { FPS, FRAMES, PICTURE } from './config.ts';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * Records a page frame by frame: each step moves the page on, takes a picture and says how long it shows.
 * The result has an even frame rate on any machine, and waiting that is not recorded leaves no trace, so
 * scenes that cut waiting say so in their note.
 */
export interface Recorder {
  readonly page: Page;
  /** Shows the page as it is now for `seconds`, as one still. */
  hold(seconds: number): Promise<void>;
  /** Records the page as it changes by itself, for `seconds`. */
  roll(seconds: number): Promise<void>;
  /** Calls `step` with the scene time from `from` to `to`, once per frame. */
  timeline(from: number, to: number, step: (time: number) => Promise<void>): Promise<void>;
  /** Moves the visible cursor and the real mouse. */
  moveTo(target: Locator | Point, seconds?: number): Promise<void>;
  click(target?: Locator | Point, seconds?: number): Promise<void>;
  /** Presses on the cursor's place, moves to the target and lets go. */
  dragTo(target: Point, seconds: number): Promise<void>;
  type(text: string, perKey?: number): Promise<void>;
  finish(): Promise<void>;
}

const CURSOR = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l15.5 11.2-6.8 1.1 4 7.3-3 1.6-3.9-7.4L4.900 20.500z" fill="#1d1c19" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export async function record(
  scene: string,
  options: { readonly scale: number; readonly start?: Point },
): Promise<Recorder> {
  const folder = path.join(FRAMES, scene);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const browser: Browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: PICTURE.width / options.scale, height: PICTURE.height / options.scale },
    deviceScaleFactor: options.scale,
  });
  page.setDefaultTimeout(10_000);

  const list: string[] = [];
  let at: Point = options.start ?? { x: 700, y: 420 };
  let pressed = 0;
  let count = 0;

  const drawCursor = () =>
    page.evaluate(
      ({ x, y, pressed, svg }) => {
        let cursor = document.getElementById('demo-cursor');
        if (!cursor) {
          cursor = document.createElement('div');
          cursor.id = 'demo-cursor';
          cursor.style.cssText =
            'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:0;height:0';
          cursor.innerHTML = `<i style="position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;background:#ffd84d;border:2px solid #1d1c19;box-sizing:border-box"></i><span style="position:absolute;left:-5px;top:-3px;filter:drop-shadow(0 1px 2px #0006)">${svg}</span>`;
          document.documentElement.append(cursor);
        }
        cursor.style.transform = `translate(${x}px, ${y}px)`;
        const ring = cursor.firstElementChild as HTMLElement;
        ring.style.opacity = String(pressed * 0.75);
        ring.style.transform = `scale(${1.25 - pressed * 0.4})`;
      },
      { ...at, pressed, svg: CURSOR },
    );

  let cursorShown = options.start !== undefined;
  const snap = async (seconds: number) => {
    if (cursorShown) await drawCursor();
    const file = path.join(folder, `${String(count++).padStart(5, '0')}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 94 });
    list.push(`file '${file}'\nduration ${seconds.toFixed(5)}`);
  };
  const frame = () => snap(1 / FPS);

  const resolve = async (target: Locator | Point): Promise<Point> => {
    if ('x' in target) return target;
    const box = await target.boundingBox();
    if (!box) throw new Error(`${scene}: the target is not on the page`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  const glide = async (to: Point, seconds: number) => {
    const from = at;
    const steps = Math.max(1, Math.round(seconds * FPS));
    for (let step = 1; step <= steps; step++) {
      const t = ease(step / steps);
      at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      await page.mouse.move(at.x, at.y);
      await frame();
    }
  };

  const press = async (down: boolean) => {
    for (const value of down ? [0.5, 1] : [0.6, 0.25, 0]) {
      pressed = value;
      await frame();
    }
  };

  return {
    page,
    hold: async (seconds) => {
      await page.waitForTimeout(250);
      await snap(seconds);
    },
    roll: async (seconds) => {
      for (let i = 0; i < Math.round(seconds * FPS); i++) await frame();
    },
    timeline: async (from, to, step) => {
      for (let i = 0; i < Math.round((to - from) * FPS); i++) {
        await step(from + i / FPS);
        await frame();
      }
    },
    moveTo: async (target, seconds = 0.7) => {
      cursorShown = true;
      await glide(await resolve(target), seconds);
    },
    click: async (target, seconds = 0.7) => {
      cursorShown = true;
      if (target) await glide(await resolve(target), seconds);
      await press(true);
      await page.mouse.click(at.x, at.y);
      await press(false);
    },
    dragTo: async (target, seconds) => {
      await page.mouse.down();
      await press(true);
      await glide(target, seconds);
      await page.waitForTimeout(150);
      await snap(0.35);
      await page.mouse.up();
      await press(false);
      await page.waitForTimeout(150);
    },
    type: async (text, perKey = 0.07) => {
      for (const letter of text) {
        await page.keyboard.type(letter);
        await snap(perKey);
      }
    },
    finish: async () => {
      // ffmpeg's concat list needs the last file twice for its duration to count
      const last = list.at(-1)?.split('\n')[0] ?? '';
      writeFileSync(path.join(folder, 'frames.txt'), `${[...list, last].join('\n')}\n`);
      const total = list.reduce((sum, line) => sum + Number(line.split('duration ')[1]), 0);
      console.log(`${scene}: ${total.toFixed(1)} s, ${count} pictures`);
      await browser.close();
    },
  };
}
