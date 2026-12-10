import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.ts';

describe('parseConfig', () => {
  it('resolves both folders against the working directory', () => {
    expect(
      parseConfig(['--catalog', 'catalogs/mantine@9.9.0', '--screens', 'screens'], '/repo'),
    ).toEqual({
      ok: true,
      value: { catalogDir: '/repo/catalogs/mantine@9.9.0', screensDir: '/repo/screens' },
    });
  });

  it.each([
    [['--screens', 'screens'], '--catalog is required'],
    [['--catalog', 'c', '--screens', 's', '--port', '1'], "Unknown option '--port'"],
  ])('explains a bad command line: %j', (argv, message) => {
    const parsed = parseConfig(argv, '/repo');
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.error).toContain(message);
    expect(!parsed.ok && parsed.error).toContain('Usage:');
  });
});
