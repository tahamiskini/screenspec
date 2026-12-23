import { describe, expect, it } from 'vitest';
import { RunRecordSchema } from './run-record.ts';
import { looksRight, toVisual, visualFiles, withVisual } from './visual-score.ts';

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
    const visual = toVisual(
      {
        share: 0.02,
        pass: false,
        regions: [
          { x: 0, y: 0, width: 20, height: 10 },
          { x: 50, y: 0, width: 5, height: 5 },
        ] as never,
        contentArea: 1000,
      },
      1280,
    );
    expect(visual).toEqual({ share: 0.02, pass: false, regions: 2, largest: 0.2, width: 1280 });
    const record = withVisual(base, visual);
    expect(RunRecordSchema.parse(JSON.parse(JSON.stringify(record))).visual).toEqual(visual);
  });

  it.each([
    {
      name: 'a small difference',
      visual: { share: 0.001, pass: true, largest: 0.002 },
      right: true,
    },
    {
      name: 'a field at half its width',
      visual: { share: 0.003, pass: true, largest: 0.036 },
      right: false,
    },
    { name: 'too many pixels', visual: { share: 0.02, pass: false, largest: 0.005 }, right: false },
    { name: 'an old record', visual: { share: 0.001, pass: true }, right: true },
  ])('$name looks right: $right', ({ visual, right }) => {
    expect(looksRight({ ...visual, regions: 1, width: 1280 })).toBe(right);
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
