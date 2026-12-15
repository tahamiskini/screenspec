import type { Catalog } from '@screen-builder/catalog';
import type { Spec } from '@screen-builder/spec';
import type { RunRecord } from './run-record.ts';
import { type ScoredCode, scoreCode } from './score-code.ts';
import type { DesignSystemNames } from './types.ts';

/** The part of a run record that the score decides: the gated scores and the off-catalog count. */
export function recordScores(scored: ScoredCode): Pick<RunRecord, 'scores' | 'offCatalog'> {
  return {
    scores: {
      components: scored.gated.components,
      props: scored.gated.props,
      invalidProps: scored.gated.invalidProps,
      spacing: scored.gated.spacing,
    },
    offCatalog: scored.score.offCatalog,
  };
}

/** What `score.json` holds. */
export function scoreFile(scored: ScoredCode): Record<string, unknown> {
  return { ...scored.score, parseProblems: scored.parseProblems };
}

/** A run scored again: its new record, `score.json` content and extracted spec. */
export interface Rescored {
  readonly record: RunRecord;
  readonly score: Record<string, unknown>;
  readonly spec: Spec;
}

/**
 * Scores a saved run's `Screen.tsx` again against the current saved screen. The build outcome, cost,
 * turns and time stay as the record has them (nothing is rebuilt). A run that did not end `ok` keeps its
 * failure scores: `undefined` means "leave this run as it is".
 */
export function rescoreRun(
  record: RunRecord,
  expected: Spec,
  catalog: Catalog,
  source: string,
  names?: DesignSystemNames,
): Rescored | undefined {
  if (record.status !== 'ok') return undefined;
  const scored = scoreCode(
    expected,
    catalog,
    source,
    { typecheck: record.built, build: record.built },
    names,
  );
  return {
    record: { ...record, ...recordScores(scored) },
    score: scoreFile(scored),
    spec: scored.extracted,
  };
}
