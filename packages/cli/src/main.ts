import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type ParseArgsOptionsConfig, parseArgs } from 'node:util';
import { stableStringify, summarize } from '@screen-builder/catalog';
import type { StorybookResult } from '@screen-builder/storybook-source';
import { catalogFolder, runExtract } from './extract.ts';
import { exportScreen, type Folders, schemaFor, validateScreen } from './screens.ts';
import { SOURCES } from './sources.ts';
import { loadStorybook } from './storybook.ts';

const USAGE = `Usage:
  screen-builder extract --ds <${Object.keys(SOURCES).join('|')}> [--storybook <dir>] [--out catalogs]
  screen-builder export <screen> --format markdown|tsx|json [--screens screens] [--catalogs catalogs] [--out <file>]
  screen-builder validate <screen> [--screens screens] [--catalogs catalogs]
  screen-builder schema --catalog <name@version> [--catalogs catalogs] [--out <file>]`;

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

/** Prints a failure on one line to stderr and returns the exit code. */
function fail(message: string, code = 1): number {
  console.error(message);
  return code;
}

/** Prints text, or writes it to `out` and says where. */
function emit(text: string, out: string | undefined): number {
  if (!out) {
    process.stdout.write(text);
    return 0;
  }
  const file = path.resolve(out);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`Wrote ${path.relative(process.cwd(), file) || file}`);
  return 0;
}

/** Parses flags, or returns undefined after printing usage. */
function parse(args: string[], options: ParseArgsOptionsConfig) {
  try {
    return parseArgs({ args, options, allowPositionals: true });
  } catch (error) {
    console.error(`${(error as Error).message}\n${USAGE}`);
    return undefined;
  }
}

const FOLDER_OPTIONS = {
  screens: { type: 'string', default: 'screens' },
  catalogs: { type: 'string', default: 'catalogs' },
} as const;

function folders(values: { screens?: unknown; catalogs?: unknown }): Folders {
  return { screens: String(values.screens), catalogs: String(values.catalogs) };
}

async function exportCommand(args: string[]): Promise<number> {
  const parsed = parse(args, {
    ...FOLDER_OPTIONS,
    format: { type: 'string' },
    out: { type: 'string' },
  });
  const [screen] = parsed?.positionals ?? [];
  if (!parsed || !screen || parsed.positionals.length > 1 || !parsed.values.format) {
    return fail(USAGE, 2);
  }
  const result = await exportScreen(folders(parsed.values), screen, String(parsed.values.format));
  return result.ok
    ? emit(result.value, parsed.values.out as string | undefined)
    : fail(result.error);
}

async function validateCommand(args: string[]): Promise<number> {
  const parsed = parse(args, FOLDER_OPTIONS);
  const [screen] = parsed?.positionals ?? [];
  if (!parsed || !screen || parsed.positionals.length > 1) {
    return fail(USAGE, 2);
  }
  const result = await validateScreen(folders(parsed.values), screen);
  if (!result.ok) {
    return fail(result.error);
  }
  console.log(result.value.lines.join('\n'));
  return result.value.clean ? 0 : 1;
}

function schemaCommand(args: string[]): number {
  const parsed = parse(args, {
    catalog: { type: 'string' },
    catalogs: { type: 'string', default: 'catalogs' },
    out: { type: 'string' },
  });
  if (!parsed?.values.catalog || parsed.positionals.length > 0) {
    return fail(USAGE, 2);
  }
  const result = schemaFor(String(parsed.values.catalogs), String(parsed.values.catalog));
  return result.ok
    ? emit(result.value, parsed.values.out as string | undefined)
    : fail(result.error);
}

const COMMANDS: Readonly<Record<string, (args: string[]) => number | Promise<number>>> = {
  extract: extractCommand,
  export: exportCommand,
  validate: validateCommand,
  schema: schemaCommand,
};

const [command = '', ...rest] = process.argv.slice(2);
const run = COMMANDS[command];
if (run) {
  process.exitCode = await run(rest);
} else {
  console.error(USAGE);
  process.exitCode = 2;
}
