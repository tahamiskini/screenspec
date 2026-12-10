import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { stableStringify, summarize } from '@screen-builder/catalog';
import type { StorybookResult } from '@screen-builder/storybook-source';
import { catalogFolder, runExtract } from './extract.ts';
import { SOURCES } from './sources.ts';
import { loadStorybook } from './storybook.ts';

const USAGE = `Usage: screen-builder extract --ds <${Object.keys(SOURCES).join('|')}> [--storybook <dir>] [--out catalogs]`;

function extractCommand(args: string[]): number {
  const { values } = parseArgs({
    args,
    options: {
      ds: { type: 'string' },
      storybook: { type: 'string' },
      out: { type: 'string', default: 'catalogs' },
    },
  });
  const registered = values.ds ? SOURCES[values.ds] : undefined;
  if (!registered) {
    console.error(USAGE);
    return 2;
  }

  const storybookDir = values.storybook ? path.resolve(values.storybook) : registered.storybook;
  let storybook: StorybookResult | undefined;
  if (storybookDir) {
    const loaded = loadStorybook(storybookDir);
    if (!loaded.ok) {
      console.error(loaded.error);
      return 1;
    }
    storybook = loaded.value;
  }

  const result = runExtract(registered.source, storybook);
  if (!result.ok) {
    console.error(result.error);
    return 1;
  }
  const output = result.value;
  const folder = path.resolve(values.out, catalogFolder(output));
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'raw.json'), stableStringify(summarize(output.raw)));
  writeFileSync(path.join(folder, 'catalog.json'), stableStringify(output.catalog));

  const components = Object.keys(output.catalog.components);
  console.log(`Wrote ${path.relative(process.cwd(), folder)} (${components.join(', ')})`);
  for (const [reason, count] of Object.entries(output.report.dropped)) {
    console.log(`  dropped ${count} props: ${reason}`);
  }
  for (const skip of output.skipped) {
    const where = [skip.story, skip.arg].filter(Boolean).join(' › ');
    console.log(
      `  skipped story value: ${skip.file}${where ? ` › ${where}` : ''} (${skip.reason})`,
    );
  }

  let failed = false;
  if (output.report.unused.length > 0) {
    failed = true;
    console.error(`\nCuration rules that matched nothing (fix the curation file):`);
    for (const rule of output.report.unused) {
      console.error(`  ${rule.path}: ${rule.message}`);
    }
  }
  if (output.exampleIssues.length > 0) {
    failed = true;
    console.error(`\nStory examples the catalog doesn't allow (fix the story or the curation):`);
    for (const { component, example, issue } of output.exampleIssues) {
      console.error(`  ${component} › ${example} › ${issue.path}: ${issue.message}`);
    }
  }
  return failed ? 1 : 0;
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
