/**
 * Optional: makes the voice-over with ElevenLabs and writes demo-voice.mp4. Asks for the API key without
 * showing it and keeps it in memory only. A scene's text is sent once; delete its file in `voice/` to redo it.
 * `--voice <id>` picks another voice.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs, promisify } from 'node:util';
import { SCENES, WORK } from './config.ts';

const run = promisify(execFile);
const OUT = path.join(WORK, 'out');
const VOICE = path.join(WORK, 'voice');
/** Silence before each scene's first word. */
const LEAD = 0.3;
/** The most a clip may be sped up to fit its scene. */
const MAX_SPEED = 1.15;

const { values } = parseArgs({
  options: { voice: { type: 'string', default: 'JBFqnCBsd6RMkjVDRZzb' } },
});

function askForKey(): Promise<string> {
  if (!process.stdin.isTTY) throw new Error('Run this in a terminal, so the key can be typed in.');
  process.stdout.write('ElevenLabs API key (not shown): ');
  const lines = createInterface({ input: process.stdin, terminal: true });
  // Readline would show what is typed
  Object.assign(lines, { _writeToOutput: () => {} });
  return new Promise((resolve) => {
    lines.once('line', (line) => {
      lines.close();
      process.stdout.write('\n');
      resolve(line.trim());
    });
  });
}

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

mkdirSync(VOICE, { recursive: true });
const clip = (id: string) => path.join(VOICE, `${id}.mp3`);
const missing = SCENES.filter(({ id }) => !existsSync(clip(id)));
if (missing.length > 0) {
  const letters = missing.reduce((sum, { voice }) => sum + voice.length, 0);
  console.log(`${missing.length} clips to make, ${letters} characters of your ElevenLabs credits.`);
  const key = await askForKey();
  for (const { id, voice } of missing) {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(values.voice)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: { 'xi-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ text: voice, model_id: 'eleven_multilingual_v2' }),
      },
    );
    if (!response.ok)
      throw new Error(`ElevenLabs refused ${id}: ${response.status} ${await response.text()}`);
    writeFileSync(clip(id), Buffer.from(await response.arrayBuffer()));
    console.log(`${id}: made`);
  }
}

const { starts, total } = JSON.parse(readFileSync(path.join(OUT, 'starts.json'), 'utf8'));
const filters: string[] = [];
for (const [index, { id }] of SCENES.entries()) {
  const end = starts[SCENES[index + 1]?.id ?? ''] ?? total;
  const room = end - starts[id] - LEAD - 0.1;
  const speed = Math.max(1, (await seconds(clip(id))) / room);
  if (speed > MAX_SPEED)
    throw new Error(`${id}: the voice is too long for the scene. Shorten its text in config.ts.`);
  const delay = Math.round((starts[id] + LEAD) * 1000);
  filters.push(`[${index + 1}:a]atempo=${speed.toFixed(3)},adelay=${delay}:all=1[a${index}]`);
}
const output = path.join(OUT, 'demo-voice.mp4');
await run('ffmpeg', [
  ...['-v', 'error', '-y', '-i', path.join(OUT, 'demo.mp4')],
  ...SCENES.flatMap(({ id }) => ['-i', clip(id)]),
  '-filter_complex',
  `${filters.join(';')};${SCENES.map((_, index) => `[a${index}]`).join('')}amix=inputs=${SCENES.length}:normalize=0,loudnorm=I=-16:TP=-1.5,apad[out]`,
  ...[
    '-map',
    '0:v',
    '-map',
    '[out]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '48000',
  ],
  ...['-t', String(total), '-movflags', '+faststart', output],
]);
console.log(`Written: ${output}`);
