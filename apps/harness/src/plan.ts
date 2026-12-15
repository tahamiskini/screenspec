import type { RunOptions } from './run-args.ts';
import type { Condition } from './run-record.ts';

/** One run: a screen, a condition and which repeat it is. */
export interface PlannedRun {
  /** For example `login-mcp-1`. */
  readonly id: string;
  readonly screen: string;
  readonly condition: Condition;
  readonly repeat: number;
}

/** The expected cost of one real run in dollars, as a range: Sonnet 5.5 runs cost $0.02 to $0.10 on 2026-12-15. */
export const COST_PER_RUN = { low: 0.03, high: 0.15 } as const;

/** Screens × conditions × repeats, in the order they run: screen, then condition, then repeat. */
export function planRuns(
  options: Pick<RunOptions, 'screens' | 'conditions' | 'repeats'>,
): PlannedRun[] {
  return options.screens.flatMap((screen) =>
    options.conditions.flatMap((condition) =>
      Array.from({ length: options.repeats }, (_, index) => ({
        id: `${screen}-${condition}-${index + 1}`,
        screen,
        condition,
        repeat: index + 1,
      })),
    ),
  );
}

/** The estimated cost range of `runs` real runs. */
export function estimateCost(runs: number): { readonly low: number; readonly high: number } {
  return { low: runs * COST_PER_RUN.low, high: runs * COST_PER_RUN.high };
}

/** What the runner prints before a real run, so the person can say yes to the cost. */
export function formatPlan(options: RunOptions, runs: readonly PlannedRun[]): string {
  const cost = estimateCost(runs.length);
  return [
    `${runs.length} runs: ${options.screens.join(', ')} x ${options.conditions.join(', ')} x ${options.repeats} repeats`,
    `Model ${options.model}, at most ${options.maxTurns} turns and ${options.timeoutMin} minutes per run`,
    `Estimated cost $${cost.low.toFixed(2)} to $${cost.high.toFixed(2)} (about $${COST_PER_RUN.low} to $${COST_PER_RUN.high} per run)`,
    `Results in ${options.out}`,
  ].join('\n');
}
