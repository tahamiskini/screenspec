import { compareConditions, groupRuns, type Stat, type VisualStat } from './aggregate.ts';
import type { RunRecord } from './run-record.ts';

const number = (value: number, digits = 0) => value.toFixed(digits);

function range({ mean, min, max }: Stat, digits = 0): string {
  return min === max
    ? number(mean, digits)
    : `${number(mean, digits)} (${number(min, digits)}-${number(max, digits)})`;
}

/** A Markdown table with padded columns, the way Biome formats one, so a written report passes lint. */
function table(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const widths = header.map((cell, column) =>
    Math.max(3, cell.length, ...rows.map((row) => row[column]?.length ?? 0)),
  );
  const line = (cells: readonly string[]) =>
    `| ${cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(' | ')} |`;
  return [line(header), line(widths.map((width) => '-'.repeat(width))), ...rows.map(line)];
}

/** The visual column of a group: median share and passes, or a dash when no run has a score. */
function visualCell(visual: VisualStat | undefined): string {
  if (!visual) return '—';
  return `${number(visual.share * 100, 2)}% (${visual.passed}/${visual.scored} pass)`;
}

const optional = (value: number | undefined, digits: number) =>
  value === undefined ? 'n/a' : number(value, digits);

/**
 * The Markdown report of a set of runs: date, models, run count, a table per screen and condition (mean
 * and range of each score, with the mean cost, turns and time), the MCP-versus-baseline summary, and the
 * total cost. The same records always give the same text.
 */
export function formatReport(records: readonly RunRecord[]): string {
  if (records.length === 0) return '# Accuracy harness report\n\nNo runs found.\n';
  const dates = records.map((record) => record.startedAt.slice(0, 10)).sort();
  const models = [...new Set(records.map((record) => record.model))].sort();
  const fake = records.some((record) => record.fakeAgent);
  const failed = records.filter((record) => record.status !== 'ok');
  const total = records.reduce((sum, record) => sum + record.costUsd, 0);

  const groups = groupRuns(records).map((group) => [
    group.screen,
    group.condition,
    String(group.runs),
    `${group.built}/${group.runs}`,
    range(group.components),
    range(group.props),
    range(group.invalidProps),
    range(group.spacing),
    range(group.offCatalog, 1),
    visualCell(group.visual),
    `$${number(group.costUsd.mean, 2)}`,
    range(group.turns),
    `${range(group.seconds)} s`,
  ]);

  const comparison = compareConditions(records).map((row) => {
    const delta =
      row.mcp !== undefined && row.baseline !== undefined ? row.mcp - row.baseline : undefined;
    const digits = row.name === 'cost' ? 2 : 1;
    return [
      row.name === 'builds' ? 'builds (%)' : row.name,
      optional(row.mcp, digits),
      optional(row.baseline, digits),
      delta === undefined ? 'n/a' : `${delta > 0 ? '+' : ''}${number(delta, digits)}`,
    ];
  });

  return [
    '# Accuracy harness report',
    '',
    `- Date: ${dates[0]}${dates.at(-1) !== dates[0] ? ` to ${dates.at(-1)}` : ''}`,
    `- Model: ${models.join(', ')}${fake ? ' (fake agent: the reference export, not a model)' : ''}`,
    `- Runs: ${records.length}${failed.length > 0 ? ` (${failed.length} did not finish: ${failed.map((record) => `${record.id} ${record.status}`).join(', ')})` : ''}`,
    `- Total cost: $${number(total, 2)}`,
    '',
    '## By screen and condition',
    '',
    'Scores are 0-100: mean, with the range when runs differ. A run that did not build scores 0. Off-catalog is a count, not a score: components and props the design system has but the catalog lacks. Visual is the median share of the content that differs from the saved screen at 1280 px, with the runs that pass; a dash means no run was scored (not built, no template or no Chromium). Code scores stay the main measure.',
    '',
    ...table(
      [
        'Screen',
        'Condition',
        'Runs',
        'Builds',
        'Components',
        'Props',
        'Invalid props',
        'Spacing',
        'Off-catalog',
        'Visual',
        'Cost',
        'Turns',
        'Time',
      ],
      groups,
    ),
    '',
    '## MCP versus baseline',
    '',
    'Means over every run of each condition.',
    '',
    ...table(['Measure', 'MCP', 'Baseline', 'Difference'], comparison),
    '',
  ].join('\n');
}
