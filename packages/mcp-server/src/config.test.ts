import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.ts';

describe('parseConfig', () => {
  it.each([
    [
      '--catalog',
      ['--catalog', 'catalogs/mantine@9.9.0', '--screens', 'screens'],
      { catalogDir: '/repo/catalogs/mantine@9.9.0', screensDir: '/repo/screens' },
    ],
    [
      '--catalogs',
      ['--catalogs', 'catalogs', '--screens', 'screens'],
      { catalogsDir: '/repo/catalogs', screensDir: '/repo/screens' },
    ],
  ])('resolves %s and the screens folder against the working directory', (_flag, argv, value) => {
    expect(parseConfig(argv, '/repo')).toEqual({ ok: true, value });
  });

  it.each([
    [['--screens', 'screens'], '--catalogs (or --catalog) is required'],
    [['--catalogs', 'c'], '--screens is required'],
    [['--catalogs', 'c', '--catalog', 'd', '--screens', 's'], 'either --catalogs or --catalog'],
    [['--catalog', 'c', '--screens', 's', '--port', '1'], "Unknown option '--port'"],
  ])('explains a bad command line: %j', (argv, message) => {
    const parsed = parseConfig(argv, '/repo');
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.error).toContain(message);
    expect(!parsed.ok && parsed.error).toContain('Usage:');
  });
});
