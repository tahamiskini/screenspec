/** Adds the captions and writes demo.mp4 and demo.gif. */
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { CAPTION_HEIGHT, FPS, FRAMES, SCENES, SITE_URL, WORK } from './config.ts';

const run = promisify(execFile);
const ffmpeg = (...args: string[]) => run('ffmpeg', ['-v', 'error', '-y', ...args]);
const OUT = path.join(WORK, 'out');
const PARTS = path.join(WORK, 'parts');
mkdirSync(OUT, { recursive: true });
mkdirSync(PARTS, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: CAPTION_HEIGHT } });
await page.goto(`${SITE_URL}/stage.html?scene=7`);
for (const { id, caption, note } of SCENES) {
  await page.evaluate(
    ({ caption, note }) => {
      document.body.innerHTML = `<div style="height:120px;display:flex;align-items:center;gap:40px;padding:0 40px;background:#1d1c19;color:#fff;white-space:nowrap"><b id="c" style="font:600 60px Plex;letter-spacing:-.5px"></b><span id="n" style="margin-left:auto;font:600 27px Plex;color:#1d1c19;background:#ffd84d;padding:8px 18px;border-radius:4px"></span></div>`;
      const [c, n] = [document.getElementById('c'), document.getElementById('n')];
      if (!c || !n) return;
      c.textContent = caption;
      if (note) n.textContent = note;
      else n.remove();
      if (!note) (c.parentElement as HTMLElement).style.justifyContent = 'center';
    },
    { caption, note },
  );
  await page.evaluate(() => document.fonts.ready);
  const wide = await page.evaluate(() => document.body.firstElementChild?.scrollWidth ?? 0);
  if (wide > 1920) throw new Error(`${id}: the caption and its note don't fit (${wide} px)`);
  await page.screenshot({ path: path.join(PARTS, `${id}.png`) });
}
await browser.close();

const seconds = async (file: string) =>
  Number(
    (
      await run('ffprobe', [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        file,
      ])
    ).stdout,
  );

/**
 * One numbered link per video frame, repeating a still for as long as it shows. ffmpeg's own list of
 * pictures with durations counts in 1/25 s, which makes 30 fps movement uneven.
 */
function numberFrames(id: string): string {
  const folder = path.join(PARTS, `${id}-frames`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder);
  let time = 0;
  let count = 0;
  const entries = readFileSync(path.join(FRAMES, id, 'frames.txt'), 'utf8').matchAll(
    /file '(.+)'\nduration (.+)/g,
  );
  for (const [, file = '', duration] of entries) {
    time += Number(duration);
    while (count < Math.round(time * FPS))
      symlinkSync(file, path.join(folder, `${String(count++).padStart(5, '0')}.jpg`));
  }
  return path.join(folder, '%05d.jpg');
}

await Promise.all(
  SCENES.map(({ id }) =>
    ffmpeg(
      ...['-framerate', String(FPS), '-i', numberFrames(id)],
      ...['-framerate', String(FPS), '-i', path.join(PARTS, `${id}.png`)],
      '-filter_complex',
      `[0:v]format=gbrp,setsar=1[a];[1:v]format=gbrp,setsar=1[b];[a][b]vstack,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`,
      ...['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-threads', '3'],
      ...['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'],
      path.join(PARTS, `${id}.mp4`),
    ),
  ),
);

let at = 0;
const starts: Record<string, number> = {};
for (const { id } of SCENES) {
  starts[id] = at;
  const length = await seconds(path.join(PARTS, `${id}.mp4`));
  console.log(`${id}: starts at ${at.toFixed(1)} s, ${length.toFixed(1)} s`);
  at += length;
}
writeFileSync(path.join(OUT, 'starts.json'), JSON.stringify({ starts, total: at }, null, 2));
const list = path.join(PARTS, 'list.txt');
writeFileSync(list, SCENES.map(({ id }) => `file '${path.join(PARTS, `${id}.mp4`)}'`).join('\n'));
const silent = path.join(OUT, 'demo.mp4');
await ffmpeg(
  '-f',
  'concat',
  '-safe',
  '0',
  '-i',
  list,
  '-c',
  'copy',
  '-movflags',
  '+faststart',
  silent,
);

// The GIF: finish the design, the agent builds, the page matches
const { pageAt } = JSON.parse(readFileSync(path.join(WORK, 'site/run.json'), 'utf8'));
const cuts = [
  { id: '3-design', from: 1.9, to: 5.2 },
  { id: '4-agent', from: 1.5, to: 3.9 },
  { id: '4-agent', from: pageAt - 1.8, to: pageAt + 2.2 },
  { id: '5-match', from: 1.7, to: 6 },
];
const inputs = cuts.flatMap(({ id, from, to }) => [
  ...['-ss', String(from), '-to', String(to), '-i', path.join(PARTS, `${id}.mp4`)],
]);
await ffmpeg(
  ...inputs,
  '-filter_complex',
  `${cuts.map((_, index) => `[${index}:v]`).join('')}concat=n=${cuts.length},fps=12,scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
  ...['-loop', '0', path.join(OUT, 'demo.gif')],
);
for (const file of ['demo.mp4', 'demo.gif']) {
  const full = path.join(OUT, file);
  console.log(
    `${file}: ${(await seconds(full)).toFixed(1)} s, ${(statSync(full).size / 1e6).toFixed(1)} MB`,
  );
}
