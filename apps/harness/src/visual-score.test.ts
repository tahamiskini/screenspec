import { describe, expect, it } from 'vitest';
import { RunRecordSchema } from './run-record.ts';
import { toVisual, visualFiles, withVisual } from './visual-score.ts';

const base = RunRecordSchema.parse({
  id: 'login-mcp-1',
  screen: 'login',
  condition: 'mcp',
  repeat: 1,
  designSystem: 'mantine',
  model: 'm',
  fakeAgent: false,
  startedAt: '2026-12-17T10:00:00.000Z',
  status: 'ok',
  costUsd: 0,
  turns: 0,
  durationMs: 0,
  built: true,
  scores: { components: 100, props: 100, invalidProps: 100, spacing: 100 },
});

describe('visual in a run record', () => {
  it('parses old records with no visual score', () => {
    expect(base.visual).toBeUndefined();
  });

  it('keeps the share, the verdict, the region count and the width', () => {
    const visual = toVisual({ share: 0.02, pass: false, regions: [{}, {}] as never }, 1280);
    expect(visual).toEqual({ share: 0.02, pass: false, regions: 2, width: 1280 });
    const record = withVisual(base, visual);
    expect(RunRecordSchema.parse(JSON.parse(JSON.stringify(record))).visual).toEqual(visual);
  });

  it('replaces and removes a score without touching the rest', () => {
    const first = withVisual(base, { share: 0.5, pass: false, regions: 3, width: 1280 });
    const second = withVisual(first, { share: 0, pass: true, regions: 0, width: 1280 });
    expect(second.visual).toEqual({ share: 0, pass: true, regions: 0, width: 1280 });
    expect(withVisual(second, undefined)).toEqual(base);
  });

  it('names the pictures by width', () => {
    expect(visualFiles(1280).sideBySide).toBe('visual-1280-side-by-side.png');
  });
});
