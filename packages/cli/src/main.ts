import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type ParseArgsOptionsConfig, parseArgs } from 'node:util';
import { listCatalogIds, readCatalog } from '@screen-builder/screens-store';
import type { StorybookResult } from '@screen-builder/storybook-source';
import { agentDocsBlock, upsertBlock } from './agent-docs.ts';
import { checkDesignSystem, formatChecks } from './check.ts';
import { createAdapter, createNpmAdapter, formatCreated } from './create-adapter.ts';
import { runExtract, writeCatalog } from './extract.ts';
import { fetchGitSources } from './fetch.ts';
import { pathForDisplay, pathFrom } from './paths.ts';
import {
  exportScreen,
  type Folders,
  resolveCatalog,
  schemaFor,
  validateScreen,
} from './screens.ts';
import { REPO_ROOT, resolveSource, sourceNames } from './sources.ts';
import { loadStorybook } from './storybook.ts';
import { checkUpgrade, formatUpgrade } from './upgrade.ts';
import { parseCompareArgs, parseScreenshotArgs, runCompare, runScreenshot } from './visual.ts';

const USAGE = `Usage:
  screen-builder extract --ds <${sourceNames().join('|')}> [--storybook <dir>] [--out catalogs]
  screen-builder check --ds <name> [--catalogs catalogs]
    (checks a design system folder: its description, imports, catalog and TSX export)
  screen-builder fetch [--ds <name>]
    (clones the git sources of design-systems/ at the commit design-system.json records, into
     .screen-builder/sources/, which git ignores: run it after a fresh checkout. Git signs in with your
     own credential helper or SSH agent; a tag that moved is refused. An npm source has nothing to fetch:
     pnpm install installs it, and fetch only says when that is still to do)
  screen-builder create-adapter <name> --folder <library folder> [--catalogs catalogs]
  screen-builder create-adapter <name> --package <npm package> [--version <exact version>] [--catalogs catalogs]
    (writes design-systems/<name>/ with every component the library exports and a TODO.md of the open
     decisions. --folder reads a library on disk and installs nothing. --package installs it with pnpm and
     your own .npmrc: an exact version old enough for pnpm's minimum release age, install scripts blocked)
  screen-builder export <screen> --format markdown|tsx|json [--screens screens] [--catalogs catalogs] [--out <file>]
  screen-builder validate <screen> [--screens screens] [--catalogs catalogs]
  screen-builder schema --catalog <name@version> [--catalogs catalogs] [--out <file>]
  screen-builder agent-docs [--file AGENTS.md] [--catalogs catalogs] [--screens screens] [--check]
  screen-builder screenshot <screen> [--width 375|768|1280] [--out <file.png>] [--preview <preview.html>] [--screens screens]
    (a PNG of the saved screen, drawn by the built preview file; build it with \`pnpm build:preview\`.
     Needs Chromium: \`pnpm exec playwright install chromium\`)
  screen-builder compare <screen> --url <url> [--width 1280 | 375,768,1280] [--threshold 0.01] [--out screenshots] [--preview <preview.html>] [--screens screens]
    (compares the screen with a running app at <url>: writes design, built, diff and side-by-side PNGs per
     width to <out>/<screen>-<width>-*.png and prints the differing regions; exit 1 when a width fails)
  screen-builder diff <old-catalog> <new-catalog> [--screens screens] [--catalogs catalogs]
    (a catalog is a folder or an id like mantine@9.9.0)`;

async function extractCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      ds: { type: 'string' },
      storybook: { type: 'string' },
      out: { type: 'string', default: 'catalogs' },
    },
  });
  if (!values.ds) {
    console.error(USAGE);
    return 2;
  }
  const resolved = await resolveSource(values.ds);
  if (!resolved.ok) {
    console.error(`${resolved.error}\n${USAGE}`);
    return 2;
  }
  const registered = resolved.value;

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
  const folder = writeCatalog(values.out, output);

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

const MCP_SERVER = path.join(REPO_ROOT, 'packages/mcp-server/src/main.ts');

function agentDocsCommand(args: string[]): number {
  const parsed = parse(args, {
    file: { type: 'string', default: 'AGENTS.md' },
    catalogs: { type: 'string', default: 'catalogs' },
    screens: { type: 'string', default: 'screens' },
    check: { type: 'boolean', default: false },
  });
  if (!parsed || parsed.positionals.length > 0) {
    return fail(USAGE, 2);
  }
  const catalogsDir = path.resolve(String(parsed.values.catalogs));
  const ids = listCatalogIds(catalogsDir);
  if (ids.length === 0) {
    return fail(`No catalogs in ${catalogsDir}. Run \`pnpm extract\` first.`);
  }
  const designSystems = [];
  for (const id of ids) {
    const catalog = readCatalog(catalogsDir, id);
    if (!catalog.ok) {
      return fail(catalog.error);
    }
    designSystems.push(catalog.value.designSystem);
  }
  const file = path.resolve(String(parsed.values.file));
  const from = path.dirname(file);
  const block = agentDocsBlock({
    designSystems,
    catalogs: pathFrom(from, catalogsDir, REPO_ROOT),
    screens: pathFrom(from, path.resolve(String(parsed.values.screens)), REPO_ROOT),
    mcpServer: pathFrom(from, MCP_SERVER, REPO_ROOT),
  });

  const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const updated = upsertBlock(current, block);
  if (!updated.ok) {
    return fail(`${file}: ${updated.error}`);
  }
  const shown = pathForDisplay(file, process.cwd());
  const upToDate = existsSync(file) && updated.value === current;
  if (parsed.values.check) {
    if (upToDate) {
      console.log(`${shown}: Screen Builder block is up to date`);
      return 0;
    }
    return fail(
      `${shown}: Screen Builder block is ${existsSync(file) && current.includes('screen-builder:start') ? 'out of date' : 'missing'}. Run \`pnpm cli agent-docs\`.`,
    );
  }
  if (upToDate) {
    console.log(`${shown}: already up to date`);
    return 0;
  }
  mkdirSync(from, { recursive: true });
  writeFileSync(file, updated.value);
  console.log(`${shown}: ${current === '' ? 'wrote' : 'updated'} the Screen Builder block`);
  return 0;
}

async function diffCommand(args: string[]): Promise<number> {
  const parsed = parse(args, FOLDER_OPTIONS);
  if (parsed?.positionals.length !== 2) {
    return fail(USAGE, 2);
  }
  const [oldArg = '', newArg = ''] = parsed.positionals;
  const { catalogs, screens } = folders(parsed.values);
  const before = resolveCatalog(catalogs, oldArg);
  if (!before.ok) {
    return fail(before.error);
  }
  const after = resolveCatalog(catalogs, newArg);
  if (!after.ok) {
    return fail(after.error);
  }
  const report = await checkUpgrade(screens, before.value, after.value);
  console.log(formatUpgrade(report).join('\n'));
  return report.broken.length > 0 ? 1 : 0;
}

async function checkCommand(args: string[]): Promise<number> {
  const parsed = parse(args, {
    ds: { type: 'string' },
    catalogs: { type: 'string', default: 'catalogs' },
  });
  if (!parsed?.values.ds || parsed.positionals.length > 0) {
    return fail(USAGE, 2);
  }
  const name = String(parsed.values.ds);
  const checked = await checkDesignSystem(REPO_ROOT, name, String(parsed.values.catalogs));
  if (!checked.ok) {
    return fail(checked.error);
  }
  console.log(formatChecks(name, checked.value.results).join('\n'));
  return checked.value.failed ? 1 : 0;
}

async function fetchCommand(args: string[]): Promise<number> {
  const parsed = parse(args, { ds: { type: 'string' } });
  if (!parsed || parsed.positionals.length > 0) return fail(USAGE, 2);
  const fetched = await fetchGitSources(
    REPO_ROOT,
    parsed.values.ds ? { ds: String(parsed.values.ds) } : {},
  );
  if (!fetched.ok) return fail(fetched.error);
  if (fetched.value.length === 0) {
    console.log('No design system in design-systems/ has a git or npm source: nothing to fetch.');
    return 0;
  }
  for (const outcome of fetched.value) {
    (outcome.status === 'failed' ? console.error : console.log)(outcome.message);
  }
  return fetched.value.some((outcome) => outcome.status === 'failed') ? 1 : 0;
}

async function createAdapterCommand(args: string[]): Promise<number> {
  const parsed = parse(args, {
    folder: { type: 'string' },
    package: { type: 'string' },
    version: { type: 'string' },
    catalogs: { type: 'string', default: 'catalogs' },
  });
  const [name] = parsed?.positionals ?? [];
  if (!parsed || !name || parsed.positionals.length > 1) return fail(USAGE, 2);
  if (parsed.values.package !== undefined) {
    if (parsed.values.folder !== undefined) return fail('Use --folder or --package, not both.', 2);
    const created = await createNpmAdapter({
      root: REPO_ROOT,
      catalogsDir: path.resolve(String(parsed.values.catalogs)),
      name,
      package: String(parsed.values.package),
      ...(parsed.values.version ? { version: String(parsed.values.version) } : {}),
    });
    if (!created.ok) return fail(created.error);
    console.log(formatCreated(name, created.value, process.cwd()).join('\n'));
    return 0;
  }
  if (!parsed.values.folder) return fail(USAGE, 2);
  const created = createAdapter({
    root: REPO_ROOT,
    catalogsDir: path.resolve(String(parsed.values.catalogs)),
    name,
    folder: String(parsed.values.folder),
  });
  if (!created.ok) return fail(created.error);
  console.log(formatCreated(name, created.value, process.cwd()).join('\n'));
  return 0;
}

async function screenshotCommand(args: string[]): Promise<number> {
  const parsed = parseScreenshotArgs(args);
  if (!parsed.ok) return fail(`${parsed.error}\n${USAGE}`, 2);
  return runScreenshot(parsed.value);
}

async function compareCommand(args: string[]): Promise<number> {
  const parsed = parseCompareArgs(args);
  if (!parsed.ok) return fail(`${parsed.error}\n${USAGE}`, 2);
  return runCompare(parsed.value);
}

const COMMANDS: Readonly<Record<string, (args: string[]) => number | Promise<number>>> = {
  extract: extractCommand,
  check: checkCommand,
  fetch: fetchCommand,
  'create-adapter': createAdapterCommand,
  export: exportCommand,
  validate: validateCommand,
  schema: schemaCommand,
  'agent-docs': agentDocsCommand,
  diff: diffCommand,
  screenshot: screenshotCommand,
  compare: compareCommand,
};

const [command = '', ...rest] = process.argv.slice(2);
const run = COMMANDS[command];
if (run) {
  process.exitCode = await run(rest);
} else {
  console.error(USAGE);
  process.exitCode = 2;
}
