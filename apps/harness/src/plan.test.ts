import { describe, expect, it } from 'vitest';
import { estimateCost, formatPlan, planRuns } from './plan.ts';
import { parseRunArgs } from './run-args.ts';

describe('planRuns', () => {
  it('is screens x conditions x repeats, in that order, with ids', () => {
    const runs = planRuns({
      screens: ['login', 'team-members'],
      conditions: ['mcp', 'baseline'],
      repeats: 2,
    });
    expect(runs.map((run) => run.id)).toEqual([
      'login-mcp-1',
      'login-mcp-2',
      'login-baseline-1',
      'login-baseline-2',
      'team-members-mcp-1',
      'team-members-mcp-2',
      'team-members-baseline-1',
      'team-members-baseline-2',
    ]);
    expect(runs[2]).toEqual({
      id: 'login-baseline-1',
      screen: 'login',
      condition: 'baseline',
      repeat: 1,
    });
  });
});

describe('estimateCost', () => {
  it.each([
    { runs: 0, low: 0, high: 0 },
    { runs: 10, low: 3.5, high: 6.5 },
    { runs: 30, low: 10.5, high: 19.5 },
  ])('$runs runs', ({ runs, low, high }) => {
    const cost = estimateCost(runs);
    expect(cost.low).toBeCloseTo(low);
    expect(cost.high).toBeCloseTo(high);
  });
});

describe('formatPlan', () => {
  it('says the number of runs, the model and the cost range', () => {
    const parsed = parseRunArgs([], '2026-12-15');
    if (!parsed.ok) throw new Error(parsed.error);
    const text = formatPlan(parsed.value, planRuns(parsed.value));
    expect(text).toContain('30 runs');
    expect(text).toContain('claude-sonnet-5-5');
    expect(text).toContain('$10.50 to $19.50');
  });
});
