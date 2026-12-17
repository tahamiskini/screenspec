import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.ts';

describe('parseConfig', () => {
  it.each([
    [
      '--catalog',
      ['--catalog', 'catalogs/mantine@9.9.0', '--screens', 'screens'],
      {
        catalogDir: '/repo/catalogs/mantine@9.9.0',
        screensDir: '/repo/screens',
        allowWrites: false,
        browser: false,
      },
    ],
    [
      '--catalogs',
      ['--catalogs', 'catalogs', '--screens', 'screens'],
      {
        catalogsDir: '/repo/catalogs',
        screensDir: '/repo/screens',
        allowWrites: false,
        browser: false,
      },
    ],
  ])('resolves %s and the screens folder against the working directory', (_flag, argv, value) => {
    expect(parseConfig(argv, '/repo')).toEqual({ ok: true, value });
  });

  it('turns writes on with --allow-writes, and off without it', () => {
    const argv = ['--catalogs', 'catalogs', '--screens', 'screens'];
    const on = parseConfig([...argv, '--allow-writes'], '/repo');
    expect(on.ok && on.value.allowWrites).toBe(true);
    const off = parseConfig(argv, '/repo');
    expect(off.ok && off.value.allowWrites).toBe(false);
  });

  it('resolves --preview against the working directory, and has no preview without it', () => {
    const argv = ['--catalogs', 'catalogs', '--screens', 'screens'];
    const on = parseConfig([...argv, '--preview', 'dist-preview/preview.html'], '/repo');
    expect(on.ok && on.value.previewFile).toBe('/repo/dist-preview/preview.html');
    const off = parseConfig(argv, '/repo');
    expect(off.ok && 'previewFile' in off.value).toBe(false);
  });

  it('turns the browser tools on with --browser and --preview', () => {
    const argv = ['--catalogs', 'catalogs', '--screens', 'screens', '--preview', 'p.html'];
    const on = parseConfig([...argv, '--browser'], '/repo');
    expect(on.ok && on.value.browser).toBe(true);
    const off = parseConfig(argv, '/repo');
    expect(off.ok && off.value.browser).toBe(false);
  });

  it('refuses --browser without --preview, and says why', () => {
    const result = parseConfig(
      ['--catalogs', 'catalogs', '--screens', 'screens', '--browser'],
      '/repo',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('--browser needs --preview');
  });

  it('refuses --preview without a file', () => {
    expect(parseConfig(['--catalogs', 'c', '--screens', 's', '--preview'], '/repo').ok).toBe(false);
    expect(parseConfig(['--catalogs', 'c', '--screens', 's', '--preview', ''], '/repo').ok).toBe(
      false,
    );
  });

  it('refuses a value for --allow-writes', () => {
    const parsed = parseConfig(
      ['--catalogs', 'c', '--screens', 's', '--allow-writes=yes'],
      '/repo',
    );
    expect(parsed.ok).toBe(false);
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
