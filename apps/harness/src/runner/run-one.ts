import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import type { Spec } from '@screen-builder/spec';
import type { PlannedRun } from '../plan.ts';
import { referenceTsx } from '../reference-tsx.ts';
import { recordScores, scoreFile } from '../rescore.ts';
import type { RunOptions } from '../run-args.ts';
import type { RunRecord, RunStatus } from '../run-record.ts';
import { scoreCode } from '../score-code.ts';
import { promptFor, type Task } from '../task.ts';
import type { DesignSystemNames } from '../types.ts';
import { withVisual } from '../visual-score.ts';
import { type AgentOutcome, runAgent } from './agent.ts';
import { scoreBehaviour } from './behaviour.ts';
import { checkProject } from './checks.ts';
import { type FigmaStorybook, type McpFolders, serversFor } from './servers.ts';
import { scoreVisual } from './visual.ts';
import { createWorkspace, removeWorkspace, templateFor } from './workspace.ts';

/** A saved screen with the catalog it names. */
export interface LoadedScreen {
  readonly name: string;
  readonly spec: Spec;
  readonly catalog: Catalog;
  /** What the design system has beyond the catalog; without it nothing counts as off-catalog. */
  readonly names?: DesignSystemNames;
  /** What the task asks beyond building the saved screen. */
  readonly task: Task;
  /** The picture to compare with, when it is not the saved screen's own. */
  readonly target?: Uint8Array;
}

/** What every run of one `pnpm harness run` shares. */
export interface RunContext {
  readonly options: RunOptions;
  readonly screens: ReadonlyMap<string, LoadedScreen>;
  /** The results folder. */
  readonly out: string;
  /** Where the MCP server's catalogs and the run set's screens are. */
  readonly mcp: McpFolders;
  /** Set when the run set has the `figma-storybook` condition. */
  readonly figma?: FigmaStorybook;
}

function fakeOutcome(started: number): AgentOutcome {
  return { status: 'ok', costUsd: 0, turns: 0, durationMs: Date.now() - started };
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Does one run: a fresh app from the template, the agent (or the fake), then the runner's own
 * `typecheck` and `build`, the parse and the score. Saves everything under `<out>/runs/<id>/` and returns
 * the record. A failure of any step is recorded, not thrown.
 */
export async function executeRun(context: RunContext, run: PlannedRun): Promise<RunRecord> {
  const { options } = context;
  const screen = context.screens.get(run.screen);
  const folder = path.join(context.out, 'runs', run.id);
  const startedAt = new Date().toISOString();
  const started = Date.now();
  await mkdir(folder, { recursive: true });

  const base = {
    id: run.id,
    screen: run.screen,
    condition: run.condition,
    repeat: run.repeat,
    designSystem: screen?.spec.designSystem.name ?? 'unknown',
    model: options.model,
    fakeAgent: options.fakeAgent,
    startedAt,
  };
  const failed = (status: RunStatus, error: string): RunRecord => ({
    ...base,
    status,
    error,
    costUsd: 0,
    turns: 0,
    durationMs: Date.now() - started,
    built: false,
    scores: { components: 0, props: 0, invalidProps: 0, spacing: 0 },
    offCatalog: 0,
  });

  let workspace: string | undefined;
  let record: RunRecord;
  try {
    if (!screen) throw new Error(`Screen ${run.screen} is not loaded`);
    const template = templateFor(screen.spec.designSystem.name);
    if (!template) throw new Error(`No template for ${screen.spec.designSystem.name}`);
    workspace = await createWorkspace(template);
    if (screen.task.start !== undefined) {
      await writeFile(path.join(workspace, 'src/Screen.tsx'), screen.task.start);
    }

    const figmaUrl =
      run.condition === 'figma-storybook'
        ? context.figma?.recordings.get(run.screen)?.url
        : undefined;
    const outcome = options.fakeAgent
      ? await writeReference(workspace, screen, started)
      : await runAgent({
          cwd: workspace,
          prompt: promptFor(run.screen, {
            task: screen.task,
            ...(figmaUrl === undefined ? {} : { figmaUrl }),
          }),
          servers: serversFor(run.condition, run.screen, context),
          noTsx: run.condition === 'mcp-spec',
          model: options.model,
          maxTurns: options.maxTurns,
          timeoutMs: options.timeoutMin * 60_000,
          transcript: path.join(folder, 'transcript.jsonl'),
          ...(run.condition === 'baseline'
            ? { screenshot: path.join(context.out, 'screenshots', `${run.screen}.png`) }
            : {}),
        });

    const checks = await checkProject(workspace);
    await writeFile(path.join(folder, 'typecheck.log'), checks.typecheckLog);
    await writeFile(path.join(folder, 'build.log'), checks.buildLog);

    const source = await readFile(path.join(workspace, 'src/Screen.tsx'), 'utf8');
    await writeFile(path.join(folder, 'Screen.tsx'), source);
    const scored = scoreCode(screen.spec, screen.catalog, source, checks.outcome, screen.names);
    await writeJson(path.join(folder, 'spec.json'), scored.extracted);
    await writeJson(path.join(folder, 'score.json'), scoreFile(scored));

    const built = checks.outcome.typecheck && checks.outcome.build;
    // The visual score is extra: a missing preview file or Chromium leaves it out and the run stands
    const visual = built
      ? await scoreVisual(path.join(workspace, 'dist'), screen, folder)
      : undefined;
    if (visual?.note) console.warn(`${run.id}: ${visual.note}`);
    // An app that doesn't build does nothing right
    const total = screen.task.behaviour.length;
    const behaviour = built
      ? await scoreBehaviour(path.join(workspace, 'dist'), screen.task)
      : total > 0
        ? { passed: 0, total, failures: ['the app does not build'] }
        : undefined;

    record = withVisual(
      {
        ...base,
        status: outcome.status,
        ...(outcome.error ? { error: outcome.error } : {}),
        costUsd: outcome.costUsd,
        turns: outcome.turns,
        durationMs: outcome.durationMs,
        built,
        ...recordScores(scored),
        ...(behaviour ? { behaviour } : {}),
      },
      visual?.visual,
    );
  } catch (error) {
    record = failed('crash', error instanceof Error ? error.message : String(error));
    await writeFile(path.join(folder, 'error.txt'), `${record.error}\n`);
  } finally {
    if (workspace) await removeWorkspace(workspace);
  }
  await writeJson(path.join(folder, 'run.json'), record);
  return record;
}

async function writeReference(
  workspace: string,
  screen: LoadedScreen,
  started: number,
): Promise<AgentOutcome> {
  await writeFile(
    path.join(workspace, 'src/Screen.tsx'),
    screen.task.reference ?? referenceTsx(screen.spec, screen.catalog),
  );
  return fakeOutcome(started);
}
