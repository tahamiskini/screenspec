import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { rescoreRun } from '../rescore.ts';
import type { RunRecord } from '../run-record.ts';
import { loadScreens } from './load-screens.ts';
import { REPO_ROOT } from './paths.ts';
import { readRecords, writeReport } from './report-command.ts';

async function writeJson(file: string, value: unknown): Promise<void> {
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * `pnpm harness rescore`: parses and scores each saved `Screen.tsx` in `out` again against the screens in
 * `screens/`, rewrites `score.json`, `spec.json` and the scores in `run.json`, then `report.md`. Nothing is
 * rebuilt and no model is called; the build outcome, cost, turns and time stay. Returns the exit code.
 */
export async function rescoreCommand(out: string): Promise<number> {
  const folder = path.resolve(REPO_ROOT, out);
  const records = await readRecords(folder);
  if (records.length === 0) {
    console.error(`No runs found in ${path.join(folder, 'runs')}.`);
    return 1;
  }
  const names = [...new Set(records.map((record) => record.screen))];
  const screens = await loadScreens(
    names,
    path.join(REPO_ROOT, 'screens'),
    path.join(REPO_ROOT, 'catalogs'),
  );
  const present = new Set(await readdir(path.join(folder, 'runs')));
  for (const record of records) {
    const result = await rescoreOne(folder, record, screens, present);
    console.log(`${record.id}: ${result}`);
  }
  console.log(`\nReport: ${await writeReport(folder)}`);
  return 0;
}

async function rescoreOne(
  folder: string,
  record: RunRecord,
  screens: Awaited<ReturnType<typeof loadScreens>>,
  present: ReadonlySet<string>,
): Promise<string> {
  const screen = screens.get(record.screen);
  if (!screen || !present.has(record.id)) return 'skipped';
  const run = path.join(folder, 'runs', record.id);
  const source = await readFile(path.join(run, 'Screen.tsx'), 'utf8').catch(() => undefined);
  if (source === undefined) return `kept (status ${record.status}, no Screen.tsx)`;
  const rescored = rescoreRun(record, screen.spec, screen.catalog, source, screen.names);
  if (!rescored) return `kept (status ${record.status})`;
  await writeJson(path.join(run, 'spec.json'), rescored.spec);
  await writeJson(path.join(run, 'score.json'), rescored.score);
  await writeJson(path.join(run, 'run.json'), rescored.record);
  const s = rescored.record.scores;
  return `components ${s.components.toFixed(0)}, props ${s.props.toFixed(0)}, invalid props ${s.invalidProps.toFixed(0)}, spacing ${s.spacing.toFixed(0)}, off-catalog ${rescored.record.offCatalog}`;
}
