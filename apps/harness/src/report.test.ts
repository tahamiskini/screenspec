import { describe, expect, it } from 'vitest';
import { compareConditions, groupRuns, median, stat } from './aggregate.ts';
import { formatReport } from './report.ts';
import type { RunRecord } from './run-record.ts';

function record(
  overrides: Partial<Omit<RunRecord, 'scores'>> & { scores?: Partial<RunRecord['scores']> },
): RunRecord {
  const { scores, ...rest } = overrides;
  return {
    id: 'login-mcp-1',
    screen: 'login',
    condition: 'mcp',
    repeat: 1,
    designSystem: 'mantine',
    model: 'claude-sonnet-5-5',
    fakeAgent: false,
    startedAt: '2026-12-15T10:00:00.000Z',
    status: 'ok',
    costUsd: 0.4,
    turns: 10,
    durationMs: 60_000,
    built: true,
    scores: { components: 100, props: 100, invalidProps: 100, spacing: 100, ...scores },
    offCatalog: 0,
    ...rest,
  };
}

const records: RunRecord[] = [
  record({ id: 'login-mcp-1' }),
  record({ id: 'login-mcp-2', repeat: 2, costUsd: 0.6, turns: 14, scores: { props: 80 } }),
  record({
    id: 'login-baseline-1',
    condition: 'baseline',
    costUsd: 0.5,
    built: false,
    status: 'timeout',
    scores: { components: 0, props: 0, invalidProps: 0, spacing: 0 },
  }),
  record({ id: 'team-members-mcp-1', screen: 'team-members', scores: { spacing: 50 } }),
];

describe('stat', () => {
  it.each([
    { values: [], expected: { mean: 0, min: 0, max: 0 } },
    { values: [4], expected: { mean: 4, min: 4, max: 4 } },
    { values: [1, 2, 6], expected: { mean: 3, min: 1, max: 6 } },
  ])('$values', ({ values, expected }) => {
    expect(stat(values)).toEqual(expected);
  });
});

describe('median', () => {
  it.each([
    { values: [], expected: 0 },
    { values: [5], expected: 5 },
    { values: [9, 1, 5], expected: 5 },
    { values: [4, 1, 2, 10], expected: 3 },
  ])('$values', ({ values, expected }) => {
    expect(median(values)).toBe(expected);
  });
});

describe('groupRuns', () => {
  it('groups by screen then condition, with means and ranges', () => {
    const groups = groupRuns(records);
    expect(groups.map((g) => `${g.screen}/${g.condition}/${g.runs}/${g.built}`)).toEqual([
      'login/mcp/2/2',
      'login/baseline/1/0',
      'team-members/mcp/1/1',
    ]);
    expect(groups[0]?.props).toEqual({ mean: 90, min: 80, max: 100 });
    expect(groups[0]?.costUsd.mean).toBeCloseTo(0.5);
    expect(groups[0]?.turns.mean).toBe(12);
  });
});

describe('several conditions', () => {
  const visual = (pass: boolean) => ({ share: pass ? 0 : 0.2, pass, regions: 0, width: 1280 });
  const several = [
    record({ visual: visual(true), behaviour: { passed: 5, total: 5, failures: [] } }),
    record({ id: 'login-mcp-spec-1', condition: 'mcp-spec', built: false }),
    record({
      id: 'login-figma-storybook-1',
      condition: 'figma-storybook',
      visual: visual(false),
      behaviour: { passed: 4, total: 5, failures: ['Clear empties every field: step 4'] },
    }),
  ];

  it('gives each condition a column, with the visual passes and the behaviour checks', () => {
    const text = formatReport(several);
    expect(text).toContain('## Conditions compared');
    expect(text).toContain('| Measure         | mcp   | mcp-spec | figma-storybook |');
    expect(text).toContain('| visual pass (%) | 100.0 | 0.0      | 0.0             |');
    expect(text).toContain('| behaviour (%)   | 100.0 | n/a      | 80.0            |');
    expect(text).toMatch(/\| login +\| figma-storybook .*\| 4\/5 +\|/);
  });
});

describe('compareConditions', () => {
  it('averages over all runs of each condition, and leaves a missing condition undefined', () => {
    const rows = Object.fromEntries(compareConditions(records).map((row) => [row.name, row]));
    expect(rows['builds (%)']?.values).toEqual({ mcp: 100, baseline: 0 });
    expect(rows.props?.values.mcp).toBeCloseTo(93.33, 1);
    expect(
      compareConditions([record({})]).find((row) => row.name === 'props')?.values.baseline,
    ).toBeUndefined();
  });
});

/** The report with table padding collapsed, so cases can name cells without counting spaces. */
const flat = (text: string) => text.replace(/ {2,}/g, ' ');

describe('formatReport', () => {
  it('writes the header, both tables and the total cost', () => {
    const text = flat(formatReport(records));
    expect(text).toContain('- Date: 2026-12-15');
    expect(text).toContain('- Model: claude-sonnet-5-5');
    expect(text).toContain('- Runs: 4 (1 did not finish: login-baseline-1 timeout)');
    expect(text).toContain('- Total cost: $1.90');
    expect(text).toContain(
      '| login | mcp | 2 | 2/2 | 100 | 90 (80-100) | 100 | 100 | 0.0 | — | $0.50 | 12 (10-14) | 60 s |',
    );
    expect(text).toContain(
      '| login | baseline | 1 | 0/1 | 0 | 0 | 0 | 0 | 0.0 | — | $0.50 | 10 | 60 s |',
    );
    expect(text).toContain('| builds (%) | 100.0 | 0.0 | +100.0 |');
  });

  it('shows the mean off-catalog count as its own column', () => {
    const text = flat(
      formatReport([
        record({ offCatalog: 2 }),
        record({ id: 'login-mcp-2', repeat: 2, offCatalog: 4 }),
      ]),
    );
    expect(text).toContain('| Off-catalog |');
    expect(text).toContain('| login | mcp | 2 | 2/2 | 100 | 100 | 100 | 100 | 3.0 (2.0-4.0) |');
  });

  it('shows the median visual share and the passes, and a dash where nothing was scored', () => {
    const visual = (share: number, pass: boolean) => ({ share, pass, regions: 1, width: 1280 });
    const rows = [
      record({ id: 'login-mcp-1', visual: visual(0.002, true) }),
      record({ id: 'login-mcp-2', repeat: 2, visual: visual(0.03, false) }),
      record({ id: 'login-mcp-3', repeat: 3, visual: visual(0.004, true) }),
      record({ id: 'login-mcp-4', repeat: 4 }),
      record({ id: 'team-members-mcp-1', screen: 'team-members' }),
    ];
    expect(groupRuns(rows)[0]?.visual).toEqual({ scored: 3, passed: 2, share: 0.004 });
    expect(groupRuns(rows)[1]?.visual).toBeUndefined();
    const text = flat(formatReport(rows));
    expect(text).toContain('| Visual |');
    expect(text).toContain('| 0.0 | 0.40% (2/3 pass) | $0.40 |');
    expect(text).toContain('| team-members | mcp | 1 | 1/1 | 100 | 100 | 100 | 100 | 0.0 | — |');
  });

  it('pads table columns to one width, as Biome formats Markdown', () => {
    const lines = formatReport(records)
      .split('\n')
      .filter((line) => line.startsWith('| Measure') || line.startsWith('| builds'));
    expect(lines.map((line) => line.length)).toEqual([lines[0]?.length, lines[0]?.length]);
    expect(formatReport(records)).toMatch(/\| -{7,} \| -{5} \|/);
  });

  it('says so when there are no runs, and marks a fake agent', () => {
    expect(formatReport([])).toContain('No runs found.');
    expect(formatReport([record({ fakeAgent: true })])).toContain('fake agent');
  });

  it('is the same text for the same records', () => {
    expect(formatReport(records)).toBe(formatReport([...records]));
  });
});
