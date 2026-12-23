/** Prepares what the stage page shows, all of it from the real runs: pictures, the agent's log, the comparison. */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { BUILDER_URL, SCREENS, SITE, SITE_URL, WORK } from './config.ts';

const ROOT = path.join(WORK, 'demo/screenspec');
const RUN = path.join(ROOT, 'harness-results/demo/runs/team-members-mcp-1');
const SPEED = 1.5;

mkdirSync(path.join(SITE, 'shots'), { recursive: true });
mkdirSync(path.join(SITE, 'fonts'), { recursive: true });
copyFileSync(path.join(import.meta.dirname, 'stage.html'), path.join(SITE, 'stage.html'));
const fonts = path.join(ROOT, 'node_modules/.pnpm');
for (const [family, weights] of [
  ['sans', [400, 600, 700]],
  ['mono', [400, 600]],
] as const) {
  const name = `ibm-plex-${family}`;
  for (const weight of weights)
    copyFileSync(
      path.join(
        execFileSync('sh', ['-c', `ls -d ${fonts}/@fontsource+${name}@*`], {
          encoding: 'utf8',
        }).trim(),
        `node_modules/@fontsource/${name}/files/${name}-latin-${weight}-normal.woff2`,
      ),
      path.join(SITE, 'fonts', `${family}-${weight}.woff2`),
    );
}

// The agent's log: which tool it used and when, from the transcript the run saved
interface Block {
  type: string;
  name?: string;
  id?: string;
  tool_use_id?: string;
  text?: string;
  input?: Record<string, string>;
  content?: string | { text: string }[];
}
interface Line {
  type: string;
  timestamp?: string;
  duration_ms?: number;
  message?: { content: string | Block[] };
}
const record = JSON.parse(readFileSync(path.join(RUN, 'run.json'), 'utf8'));
const started = Date.parse(record.startedAt);
const lines: Line[] = readFileSync(path.join(RUN, 'transcript.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const events: { at: number; title: string; detail?: string; mcp?: boolean }[] = [];
const cut: string[] = [];
let spec = '';
let specAt = 0;
let written = '';
let writeAt = 0;
const results = new Map<string, { text: string; at: number }>();
const seconds = (line: Line) => (Date.parse(line.timestamp ?? '') - started) / 1000;
const blocks = (line: Line) =>
  Array.isArray(line.message?.content) ? (line.message.content as Block[]) : [];
for (const line of lines)
  for (const block of blocks(line))
    if (block.type === 'tool_result' && block.tool_use_id) {
      const { content } = block;
      const text =
        typeof content === 'string' ? content : (content ?? []).map((c) => c.text).join('');
      results.set(block.tool_use_id, { text, at: seconds(line) });
    }
for (const line of lines)
  for (const block of blocks(line)) {
    if (line.type !== 'assistant') continue;
    const at = seconds(line);
    if (block.type === 'text' && block.text)
      events.push({
        at,
        title: 'Done',
        detail: `${block.text.split('. I didn')[0]?.replace(/`/g, '')}.`,
      });
    if (block.type !== 'tool_use') continue;
    const input = block.input ?? {};
    const result = results.get(block.id ?? '');
    const file = path.basename(input.file_path ?? '');
    if (block.name?.startsWith('mcp__screen-builder__')) {
      const tool = block.name.replace('mcp__screen-builder__', '');
      if (tool === 'get_screen') {
        spec = result?.text ?? '';
        specAt = result?.at ?? at;
      }
      events.push({
        at,
        mcp: true,
        title: `screen-builder: ${tool}`,
        detail: `${input.name}, as ${input.format}: ${spec.split('\n').length} lines received`,
      });
    } else if (block.name === 'Write') {
      written = input.content ?? '';
      writeAt = at;
      events.push({
        at,
        title: `Write src/${file}`,
        detail: `${written.split('\n').length} lines`,
      });
    } else if (block.name === 'Read') events.push({ at, title: `Read src/${file}` });
    else if (block.name === 'Glob') events.push({ at, title: 'List the project files' });
    else if (result?.text.includes('hook error')) cut.push(input.command ?? '');
    else events.push({ at, title: input.command ?? block.name ?? '', detail: 'passes' });
  }
if (cut.length) console.log(`Left out of the log (blocked by the test's rules): ${cut.join('; ')}`);
const typecheck = events.find((event) => event.title === 'npm run typecheck');
if (typecheck && !record.built)
  throw new Error('The run did not build; do not show it as passing.');
const total = events.at(-1)?.at ?? 0;
writeFileSync(
  path.join(SITE, 'run.json'),
  JSON.stringify({
    speed: SPEED,
    prompt: `Implement the \`${record.screen}\` screen as \`src/Screen.tsx\`.`,
    events,
    spec,
    specAt,
    written,
    writeAt,
    seconds: total,
    pageAt: 1.9 + total / SPEED + 1.6,
  }),
);

// The comparison, run now against both pages
const command = (page: string) =>
  `pnpm cli compare team-members --url ${SITE_URL.replace('127.0.0.1', 'localhost')}/${page}/`;
const compare = (page: string) => {
  const { stdout } = spawnSync('sh', ['-c', command(page)], { cwd: ROOT, encoding: 'utf8' });
  return stdout.split('\n').find((line) => line.startsWith('1280px')) ?? '';
};
const baseline = compare('baseline');
const mcp = compare('mcp');
// The two pictures the comparison itself measured
for (const side of ['design', 'built'])
  copyFileSync(
    path.join(ROOT, `screenshots/team-members-1280-${side}.png`),
    path.join(SITE, `shots/${side}.png`),
  );
if (!mcp.includes('pass')) throw new Error(`The page does not match: ${mcp}`);
console.log(mcp, '\n', baseline);
writeFileSync(
  path.join(SITE, 'compare.json'),
  JSON.stringify({ command: command('mcp'), mcp, baseline }),
);

// Pictures of the design on the canvas and of the finished page, for the opening
cpSync(path.join(WORK, 'tm.json'), path.join(SCREENS, 'team-members-design.screen.json'));
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1456, height: 900 },
  deviceScaleFactor: 1.5,
});
await page.goto(BUILDER_URL);
await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
await page.getByRole('option', { name: /team-members-design/ }).click();
await page.frameLocator('iframe.canvas-frame').getByText('Send invite').waitFor();
await page.waitForTimeout(800);
const frame = await page.locator('iframe.canvas-frame').boundingBox();
if (!frame) throw new Error('No canvas');
console.log('canvas', frame);
await page.screenshot({
  path: path.join(SITE, 'shots/canvas.png'),
  clip: { ...frame, height: Math.min(frame.height, frame.width * 0.84) },
});
const shot = async (url: string, file: string, width: number, height: number) => {
  await page.setViewportSize({ width, height });
  await page.goto(url);
  await page.getByText('Send invite').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SITE, 'shots', file) });
};
await shot(
  `${SITE_URL}/mcp/index.html`,
  'page.png',
  Math.round(frame.width),
  Math.round(frame.width * 0.84),
);
await browser.close();
execFileSync('rm', [path.join(SCREENS, 'team-members-design.screen.json')]);
