import { CONDITIONS, type Condition, type RunRecord, SCORE_NAMES } from './run-record.ts';

/** Mean and range of a list of numbers. */
export interface Stat {
  readonly mean: number;
  readonly min: number;
  readonly max: number;
}

/** The runs of one screen under one condition, reduced to numbers. */
export interface Group {
  readonly screen: string;
  readonly condition: Condition;
  readonly runs: number;
  /** How many runs built (`typecheck` and `build` passed). */
  readonly built: number;
  readonly components: Stat;
  readonly props: Stat;
  readonly invalidProps: Stat;
  readonly spacing: Stat;
  /** Informational count, not a score. */
  readonly offCatalog: Stat;
  readonly costUsd: Stat;
  readonly turns: Stat;
  readonly seconds: Stat;
  /** Undefined when no run in the group has a visual score. */
  readonly visual: VisualStat | undefined;
}

/** Mean, min and max. An empty list gives zeros. */
export function stat(values: readonly number[]): Stat {
  if (values.length === 0) return { mean: 0, min: 0, max: 0 };
  const sum = values.reduce((total, value) => total + value, 0);
  return { mean: sum / values.length, min: Math.min(...values), max: Math.max(...values) };
}

/** Median of a list of numbers. An empty list gives 0. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** The visual scores of a group's runs: the median share and how many passed, over the runs that have one. */
export interface VisualStat {
  /** Runs with a visual score. */
  readonly scored: number;
  readonly passed: number;
  /** Median share (0 to 1). */
  readonly share: number;
}

/** Groups by screen (in first-seen order) and condition (`mcp` before `baseline`). */
export function groupRuns(records: readonly RunRecord[]): Group[] {
  const screens = [...new Set(records.map((record) => record.screen))];
  return screens.flatMap((screen) =>
    CONDITIONS.flatMap((condition) => {
      const runs = records.filter((r) => r.screen === screen && r.condition === condition);
      if (runs.length === 0) return [];
      const seen = runs.flatMap((run) => (run.visual ? [run.visual] : []));
      const score = (name: (typeof SCORE_NAMES)[number]) => stat(runs.map((r) => r.scores[name]));
      return [
        {
          screen,
          condition,
          runs: runs.length,
          built: runs.filter((run) => run.built).length,
          components: score('components'),
          props: score('props'),
          invalidProps: score('invalidProps'),
          spacing: score('spacing'),
          offCatalog: stat(runs.map((run) => run.offCatalog)),
          costUsd: stat(runs.map((run) => run.costUsd)),
          turns: stat(runs.map((run) => run.turns)),
          seconds: stat(runs.map((run) => run.durationMs / 1000)),
          visual:
            seen.length === 0
              ? undefined
              : {
                  scored: seen.length,
                  passed: seen.filter((visual) => visual.pass).length,
                  share: median(seen.map((visual) => visual.share)),
                },
        },
      ];
    }),
  );
}

/** One row of the MCP-versus-baseline summary: a score averaged over every run of each condition. */
export interface Comparison {
  readonly name: string;
  readonly mcp: number | undefined;
  readonly baseline: number | undefined;
}

/** Builds as a percentage, and the four scores, averaged over all runs of each condition. */
export function compareConditions(records: readonly RunRecord[]): Comparison[] {
  const mean = (condition: Condition, value: (record: RunRecord) => number) => {
    const runs = records.filter((record) => record.condition === condition);
    return runs.length === 0 ? undefined : stat(runs.map(value)).mean;
  };
  const row = (name: string, value: (record: RunRecord) => number): Comparison => ({
    name,
    mcp: mean('mcp', value),
    baseline: mean('baseline', value),
  });
  return [
    row('builds', (record) => (record.built ? 100 : 0)),
    ...SCORE_NAMES.map((score) => row(score, (record) => record.scores[score])),
    row('off-catalog', (record) => record.offCatalog),
    row('cost', (record) => record.costUsd),
    row('turns', (record) => record.turns),
    row('seconds', (record) => record.durationMs / 1000),
  ];
}
