import type { Comparison } from '@screen-builder/screenshot';
import type { RunRecord, Visual } from './run-record.ts';

/** The part of a comparison a run record keeps. */
export function toVisual(
  comparison: Pick<Comparison, 'share' | 'pass' | 'regions' | 'contentArea'>,
  width: number,
): Visual {
  const [box] = comparison.regions;
  return {
    share: comparison.share,
    pass: comparison.pass,
    regions: comparison.regions.length,
    largest: box ? Math.min(1, (box.width * box.height) / comparison.contentArea) : 0,
    width,
  };
}

/** The largest region that may differ, as a share of the content. */
const LARGEST_REGION = 0.01;

/**
 * Whether a run's page looks right. The share of differing pixels alone is too kind: a field at half its width
 * changes only its thin border. So no single region may be large either (ADR 37, decision 6).
 */
export function looksRight({ pass, largest = 0 }: Visual): boolean {
  return pass && largest <= LARGEST_REGION;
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
