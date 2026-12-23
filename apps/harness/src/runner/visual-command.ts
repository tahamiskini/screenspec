import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RunRecord } from '../run-record.ts';
import { withVisual } from '../visual-score.ts';
import { checkProject } from './checks.ts';
import { loadScreens } from './load-screens.ts';
import { REPO_ROOT } from './paths.ts';
import { readRecords, writeReport } from './report-command.ts';
import { withTargets } from './target.ts';
import { scoreVisual } from './visual.ts';
import { createWorkspace, removeWorkspace, templateFor } from './workspace.ts';

/**
 * `pnpm harness visual`: for each saved run that ended `ok` and has a `Screen.tsx`, builds it again in a
 * temporary copy of the design system's template, takes the visual score, writes it into `run.json` and
 * the pictures into the run's folder, then rewrites `report.md`. No model is called. Returns the exit code.
 */
export async function visualCommand(out: string): Promise<number> {
  const folder = path.resolve(REPO_ROOT, out);
  const records = await readRecords(folder);
  if (records.length === 0) {
    console.error(`No runs found in ${path.join(folder, 'runs')}.`);
    return 1;
  }
  const names = [...new Set(records.map((record) => record.screen))];
  const screens = await withTargets(
    await loadScreens(names, path.join(REPO_ROOT, 'screens'), path.join(REPO_ROOT, 'catalogs')),
  );
  const present = new Set(await readdir(path.join(folder, 'runs')));
  for (const record of records) {
    const result = await visualOne(folder, record, screens, present);
    console.log(`${record.id}: ${result}`);
  }
  console.log(`\nReport: ${await writeReport(folder)}`);
  return 0;
}

async function visualOne(
  folder: string,
  record: RunRecord,
  screens: Awaited<ReturnType<typeof loadScreens>>,
  present: ReadonlySet<string>,
): Promise<string> {
  const screen = screens.get(record.screen);
  if (!screen || !present.has(record.id)) return 'skipped';
  if (record.status !== 'ok') return `skipped (status ${record.status})`;
  const run = path.join(folder, 'runs', record.id);
  const source = await readFile(path.join(run, 'Screen.tsx'), 'utf8').catch(() => undefined);
  if (source === undefined) return 'skipped (no Screen.tsx)';
  const template = templateFor(screen.spec.designSystem.name);
  if (!template) return `no visual score: no template for ${screen.spec.designSystem.name}`;

  let workspace: string | undefined;
  try {
    workspace = await createWorkspace(template);
    await mkdir(path.join(workspace, 'src'), { recursive: true });
    await writeFile(path.join(workspace, 'src/Screen.tsx'), source);
    const checks = await checkProject(workspace);
    if (!checks.outcome.build) return 'no visual score: the screen does not build';
    const outcome = await scoreVisual(path.join(workspace, 'dist'), screen, run);
    await writeFile(
      path.join(run, 'run.json'),
      `${JSON.stringify(withVisual(record, outcome.visual), null, 2)}\n`,
    );
    if (!outcome.visual) return outcome.note;
    return `visual ${(outcome.visual.share * 100).toFixed(2)}% differs, ${outcome.visual.pass ? 'pass' : 'FAIL'}, ${outcome.visual.regions} regions`;
  } catch (error) {
    return `no visual score: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    if (workspace) await removeWorkspace(workspace);
  }
}
