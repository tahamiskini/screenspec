import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { formatReport } from '../report.ts';
import { type RunRecord, RunRecordSchema } from '../run-record.ts';
import { REPO_ROOT } from './paths.ts';

/** Reads every `<out>/runs/*\/run.json`. A file that does not parse is reported on stderr and skipped. */
export async function readRecords(out: string): Promise<RunRecord[]> {
  const runs = path.join(out, 'runs');
  const folders = await readdir(runs).catch(() => [] as string[]);
  const records: RunRecord[] = [];
  for (const folder of folders.sort()) {
    const file = path.join(runs, folder, 'run.json');
    try {
      const parsed = RunRecordSchema.safeParse(JSON.parse(await readFile(file, 'utf8')));
      if (parsed.success) records.push(parsed.data);
      else
        console.error(`Skipping ${file}: ${parsed.error.issues[0]?.message ?? 'not a run record'}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error(`Skipping ${file}: ${(error as Error).message}`);
      }
    }
  }
  return records;
}

/** Writes `<out>/report.md` from the runs saved in `out`. Returns its path. */
export async function writeReport(out: string): Promise<string> {
  const file = path.join(out, 'report.md');
  await writeFile(file, formatReport(await readRecords(out)));
  return file;
}

/** `pnpm harness report`. Returns the process exit code. */
export async function reportCommand(out: string): Promise<number> {
  const folder = path.resolve(REPO_ROOT, out);
  const records = await readRecords(folder);
  if (records.length === 0) {
    console.error(`No runs found in ${path.join(folder, 'runs')}.`);
    return 1;
  }
  console.log(`Report: ${await writeReport(folder)}`);
  return 0;
}
