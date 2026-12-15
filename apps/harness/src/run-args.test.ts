import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, DEFAULT_SCREENS, parseReportArgs, parseRunArgs } from './run-args.ts';

const TODAY = '2026-12-15';

describe('parseRunArgs', () => {
  it('has defaults for everything', () => {
    expect(parseRunArgs([], TODAY)).toEqual({
      ok: true,
      value: {
        screens: DEFAULT_SCREENS,
        conditions: ['mcp', 'baseline'],
        repeats: 3,
        model: DEFAULT_MODEL,
        maxTurns: 40,
        timeoutMin: 10,
        builderUrl: 'http://localhost:5180',
        out: 'harness-results/2026-12-15',
        fakeAgent: false,
        yes: false,
      },
    });
  });

  it('never lists test-shadcn by default', () => {
    expect(DEFAULT_SCREENS).not.toContain('test-shadcn');
  });

  it.each([
    {
      name: 'a list of screens and conditions',
      args: ['--screens', 'login, team-members', '--conditions', 'mcp'],
      expected: { screens: ['login', 'team-members'], conditions: ['mcp'] },
    },
    {
      name: 'numbers and flags',
      args: ['--repeats', '1', '--max-turns', '5', '--timeout-min', '0.5', '--fake-agent', '--yes'],
      expected: { repeats: 1, maxTurns: 5, timeoutMin: 0.5, fakeAgent: true, yes: true },
    },
    {
      name: 'an output folder',
      args: ['--out', '/tmp/x', '--model', 'm', '--builder-url', 'http://localhost:5184'],
      expected: { out: '/tmp/x', model: 'm', builderUrl: 'http://localhost:5184' },
    },
  ])('reads $name', ({ args, expected }) => {
    const result = parseRunArgs(args, TODAY);
    expect(result.ok && result.value).toMatchObject(expected);
  });

  it.each([
    { name: 'an unknown condition', args: ['--conditions', 'neither'], message: '--conditions' },
    { name: 'zero repeats', args: ['--repeats', '0'], message: '--repeats' },
    { name: 'a text repeat count', args: ['--repeats', 'many'], message: '--repeats' },
    { name: 'a bad screen name', args: ['--screens', '../x'], message: '--screens' },
    { name: 'a bad URL', args: ['--builder-url', 'nope'], message: '--builderUrl' },
    { name: 'an unknown flag', args: ['--wat'], message: 'wat' },
  ])('rejects $name', ({ args, message }) => {
    const result = parseRunArgs(args, TODAY);
    expect(!result.ok && result.error).toContain(message);
  });
});

describe('parseReportArgs', () => {
  it.each([
    { args: [], expected: 'harness-results/2026-12-15' },
    { args: ['--out', 'somewhere'], expected: 'somewhere' },
  ])('reads $args', ({ args, expected }) => {
    expect(parseReportArgs(args, TODAY)).toEqual({ ok: true, value: expected });
  });
});
