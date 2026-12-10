import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { stableStringify, summarize } from '@screen-builder/catalog';
import { catalogFolder, runExtract } from './extract.ts';
import { SOURCES } from './sources.ts';

const USAGE = `Usage: screen-builder extract --ds <${Object.keys(SOURCES).join('|')}> [--out catalogs]`;

function extractCommand(args: string[]): number {
  const { values } = parseArgs({
    args,
    options: { ds: { type: 'string' }, out: { type: 'string', default: 'catalogs' } },
  });
  const source = values.ds ? SOURCES[values.ds] : undefined;
  if (!source) {
    console.error(USAGE);
    return 2;
  }

  const output = runExtract(source);
  const folder = path.resolve(values.out, catalogFolder(output));
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'raw.json'), stableStringify(summarize(output.raw)));
  writeFileSync(path.join(folder, 'catalog.json'), stableStringify(output.catalog));

  const { unused, dropped } = output.report;
  const components = Object.keys(output.catalog.components);
  console.log(`Wrote ${path.relative(process.cwd(), folder)} (${components.join(', ')})`);
  for (const [reason, count] of Object.entries(dropped)) {
    console.log(`  dropped ${count} props: ${reason}`);
  }
  if (unused.length > 0) {
    console.error(`\nCuration rules that matched nothing (fix the curation file):`);
    for (const rule of unused) {
      console.error(`  ${rule.path}: ${rule.message}`);
    }
    return 1;
  }
  return 0;
}

const COMMANDS: Readonly<Record<string, (args: string[]) => number>> = { extract: extractCommand };

const [command = '', ...rest] = process.argv.slice(2);
const run = COMMANDS[command];
if (run) {
  process.exitCode = run(rest);
} else {
  console.error(USAGE);
  process.exitCode = 2;
}
