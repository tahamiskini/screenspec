import { describe, expect, it } from 'vitest';
import { rescoreRun } from './rescore.ts';
import type { RunRecord } from './run-record.ts';
import { designSystems, readGoldenTsx, readScreen } from './testing/design-systems.ts';

const spec = readScreen('login');
const catalog = designSystems.mantine?.catalog as never;

const old: RunRecord = {
  id: 'login-mcp-1',
  screen: 'login',
  condition: 'mcp',
  repeat: 1,
  designSystem: 'mantine',
  model: 'm',
  fakeAgent: false,
  startedAt: '2026-12-15T00:00:00.000Z',
  status: 'ok',
  costUsd: 0.42,
  turns: 7,
  durationMs: 1234,
  built: true,
  scores: { components: 10, props: 10, invalidProps: 10, spacing: 0 },
  offCatalog: 3,
};

describe('rescoreRun', () => {
  it('rewrites the scores and keeps the build outcome, cost, turns and time', () => {
    const result = rescoreRun(old, spec, catalog, readGoldenTsx('login'));
    expect(result?.record).toEqual({
      ...old,
      scores: { components: 100, props: 100, invalidProps: 100, spacing: 100 },
      offCatalog: 0,
    });
    expect(result?.score).toMatchObject({ components: 100, parseProblems: [] });
    expect(result?.spec.regions).not.toEqual({});
  });

  it('keeps a failed build at zero, without rebuilding', () => {
    const result = rescoreRun({ ...old, built: false }, spec, catalog, readGoldenTsx('login'));
    expect(result?.record.built).toBe(false);
    expect(result?.record.scores).toEqual({ components: 0, props: 0, invalidProps: 0, spacing: 0 });
    expect(result?.score).toMatchObject({ components: 100 });
  });

  it.each(['agent-error', 'timeout', 'crash'] as const)('leaves a %s run as it is', (status) => {
    expect(rescoreRun({ ...old, status }, spec, catalog, readGoldenTsx('login'))).toBeUndefined();
  });
});
