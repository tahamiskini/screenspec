import type { Comparison } from '@screen-builder/screenshot';
import type { RunRecord, Visual } from './run-record.ts';

/** The part of a comparison a run record keeps. */
export function toVisual(
  comparison: Pick<Comparison, 'share' | 'pass' | 'regions'>,
  width: number,
): Visual {
  return {
    share: comparison.share,
    pass: comparison.pass,
    regions: comparison.regions.length,
    width,
  };
}

/** A record with its visual score set, or removed when `visual` is undefined. Nothing else changes. */
export function withVisual(record: RunRecord, visual: Visual | undefined): RunRecord {
  const { visual: _old, ...rest } = record;
  return visual ? { ...rest, visual } : rest;
}

/** The files a run's visual check writes into its folder, for one page width. */
export function visualFiles(width: number) {
  const stem = `visual-${width}`;
  return {
    design: `${stem}-design.png`,
    built: `${stem}-built.png`,
    diff: `${stem}-diff.png`,
    sideBySide: `${stem}-side-by-side.png`,
  } as const;
}
