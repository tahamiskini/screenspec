import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { formatPlan, planRuns } from '../plan.ts';
import type { RunOptions } from '../run-args.ts';
import { loadRecording } from './figma-server.ts';
import { loadScreens } from './load-screens.ts';
import { REPO_ROOT } from './paths.ts';
import { writeReport } from './report-command.ts';
import { executeRun } from './run-one.ts';
import { takeScreenshots } from './screenshot.ts';
import type { FigmaStorybook } from './servers.ts';
import { startStorybook } from './storybook-server.ts';
import { withTargets } from './target.ts';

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

  const loaded = await loadScreens(options.screens, screensDir, catalogsDir);
  // Before any model call, so a missing recording or Storybook costs nothing
  const needsFigma = !options.fakeAgent && options.conditions.includes('figma-storybook');
  const recordings = needsFigma
    ? new Map(
        await Promise.all(
          options.screens.map(async (name) => [name, await loadRecording(name)] as const),
        ),
      )
    : undefined;
  const screens = await withTargets(loaded);
  const out = path.resolve(REPO_ROOT, options.out);
  await mkdir(out, { recursive: true });
  console.log(
    `${formatPlan(options, runs)}${options.fakeAgent ? '\nFake agent: writing the reference export, no model calls.' : ''}\n`,
  );

  if (!options.fakeAgent && options.conditions.includes('baseline')) {
    await takeScreenshots(screens.values(), path.join(out, 'screenshots'));
  }

  const storybook = recordings ? await startStorybook() : undefined;
  const figma: FigmaStorybook | undefined =
    recordings && storybook ? { recordings, storybookUrl: storybook.url } : undefined;
  const mcpScreens = await mkdtemp(path.join(os.tmpdir(), 'harness-screens-'));
  try {
    for (const name of options.screens) {
      await cp(
        path.join(screensDir, `${name}.screen.json`),
        path.join(mcpScreens, `${name}.screen.json`),
      );
    }
    const context = {
      options,
      screens,
      out,
      mcp: { catalogs: catalogsDir, screens: mcpScreens },
      ...(figma ? { figma } : {}),
    };
    for (const [index, run] of runs.entries()) {
      const record = await executeRun(context, run);
      const scores = record.scores;
      console.log(
        `[${index + 1}/${runs.length}] ${run.id}: ${record.status}, ${record.built ? 'builds' : 'does not build'}, components ${scores.components.toFixed(0)}, props ${scores.props.toFixed(0)}, invalid props ${scores.invalidProps.toFixed(0)}, spacing ${scores.spacing.toFixed(0)}${record.visual ? `, visual ${(record.visual.share * 100).toFixed(2)}%` : ''}${record.behaviour ? `, behaviour ${record.behaviour.passed}/${record.behaviour.total}` : ''}, off-catalog ${record.offCatalog}, $${record.costUsd.toFixed(2)}${record.error ? ` (${record.error})` : ''}`,
      );
    }
  } finally {
    await storybook?.close();
    await rm(mcpScreens, { recursive: true, force: true });
  }

  const report = await writeReport(out);
  console.log(`\nReport: ${report}`);
  return 0;
}
