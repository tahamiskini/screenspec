import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createFileStore, readCatalog } from '@screen-builder/screens-store';
import { formatPlan, planRuns } from '../plan.ts';
import type { RunOptions } from '../run-args.ts';
import { loadDesignSystemNames } from './design-system-names.ts';
import { REPO_ROOT } from './paths.ts';
import { writeReport } from './report-command.ts';
import { executeRun, type LoadedScreen } from './run-one.ts';
import { builderIsReachable, takeScreenshots, unreachableMessage } from './screenshot.ts';

async function loadScreens(
  names: readonly string[],
  screensDir: string,
  catalogsDir: string,
): Promise<Map<string, LoadedScreen>> {
  const store = createFileStore({ dir: screensDir });
  const screens = new Map<string, LoadedScreen>();
  for (const name of names) {
    const loaded = await store.load(name);
    if (!loaded.ok) throw new Error(`Screen ${name}: ${loaded.error.message}`);
    const { spec } = loaded.value;
    const id = `${spec.designSystem.name}@${spec.designSystem.version}`;
    const catalog = readCatalog(catalogsDir, id);
    if (!catalog.ok) throw new Error(`Screen ${name}: ${catalog.error}`);
    const names = await loadDesignSystemNames(catalogsDir, id, spec.designSystem.name);
    screens.set(name, { name, spec, catalog: catalog.value, ...(names ? { names } : {}) });
  }
  return screens;
}

/**
 * `pnpm harness run`. Returns the process exit code. A real run first prints its plan and stops unless
 * `--yes` was given; `--fake-agent` is free and runs at once.
 */
export async function runCommand(options: RunOptions): Promise<number> {
  const screensDir = path.join(REPO_ROOT, 'screens');
  const catalogsDir = path.join(REPO_ROOT, 'catalogs');
  const runs = planRuns(options);

  if (!options.fakeAgent && !options.yes) {
    console.log(
      `${formatPlan(options, runs)}\n\nThis calls a model and costs money. Run again with --yes to start.`,
    );
    return 0;
  }

  const screens = await loadScreens(options.screens, screensDir, catalogsDir);
  const out = path.resolve(REPO_ROOT, options.out);
  await mkdir(out, { recursive: true });
  console.log(
    `${formatPlan(options, runs)}${options.fakeAgent ? '\nFake agent: writing the reference export, no model calls.' : ''}\n`,
  );

  if (!options.fakeAgent && options.conditions.includes('baseline')) {
    if (!(await builderIsReachable(options.builderUrl))) {
      console.error(unreachableMessage(options.builderUrl));
      return 1;
    }
    await takeScreenshots(options.builderUrl, options.screens, path.join(out, 'screenshots'));
  }

  const mcpScreens = await mkdtemp(path.join(os.tmpdir(), 'harness-screens-'));
  try {
    for (const name of options.screens) {
      await cp(
        path.join(screensDir, `${name}.screen.json`),
        path.join(mcpScreens, `${name}.screen.json`),
      );
    }
    const context = { options, screens, out, mcp: { catalogs: catalogsDir, screens: mcpScreens } };
    for (const [index, run] of runs.entries()) {
      const record = await executeRun(context, run);
      const scores = record.scores;
      console.log(
        `[${index + 1}/${runs.length}] ${run.id}: ${record.status}, ${record.built ? 'builds' : 'does not build'}, components ${scores.components.toFixed(0)}, props ${scores.props.toFixed(0)}, invalid props ${scores.invalidProps.toFixed(0)}, spacing ${scores.spacing.toFixed(0)}, off-catalog ${record.offCatalog}, $${record.costUsd.toFixed(2)}${record.error ? ` (${record.error})` : ''}`,
      );
    }
  } finally {
    await rm(mcpScreens, { recursive: true, force: true });
  }

  const report = await writeReport(out);
  console.log(`\nReport: ${report}`);
  return 0;
}
