import { describe, expect, it } from 'vitest';
import { createPnpmInstaller, sanitizeOutput } from './install.ts';

describe('sanitizeOutput', () => {
  it('removes lines with credentials and blank lines, and keeps the last 60', () => {
    const lines = [
      'Progress: resolved 1',
      '//registry.example.com/:_authToken=npm_secret',
      'always-auth: _auth=abc',
      '  ',
      'Done',
      'The _password setting is wrong',
      'ERR_PNPM_FETCH_401 at https://registry.example.com',
    ];
    expect(sanitizeOutput(lines.join('\n'))).toEqual([
      'Progress: resolved 1',
      'Done',
      'ERR_PNPM_FETCH_401 at https://registry.example.com',
    ]);
    const many = Array.from({ length: 100 }, (_, index) => `line ${index}`);
    expect(sanitizeOutput(many.join('\n'))).toHaveLength(60);
    expect(sanitizeOutput(many.join('\n')).at(-1)).toBe('line 99');
  });

  it('is case-insensitive about the credential names', () => {
    expect(sanitizeOutput('NPM_CONFIG__AUTHTOKEN=x\n_AUTH=y\nok')).toEqual(['ok']);
  });
});

describe('createPnpmInstaller', () => {
  it('runs pnpm install for the workspace package in the repository, without a shell', async () => {
    const calls: unknown[] = [];
    const install = createPnpmInstaller(async (file, args, options) => {
      calls.push([file, args, options.cwd]);
      return { code: 0, output: 'Done in 1s\n_authToken=secret' };
    });
    expect(
      await install({ root: '/repo', packageName: '@screen-builder/design-system-acme' }),
    ).toEqual({
      ok: true,
      lines: ['Done in 1s'],
    });
    expect(calls).toEqual([
      [
        'pnpm',
        [
          'install',
          '--filter',
          '@screen-builder/design-system-acme',
          '--no-frozen-lockfile',
          '--config.strict-dep-builds=false',
        ],
        '/repo',
      ],
    ]);
  });

  it('reports a failure with the sanitized output', async () => {
    const install = createPnpmInstaller(async () => ({
      code: 1,
      output: 'ERR_PNPM_NO_MATCHING_VERSION\n//r/:_authToken=x',
    }));
    expect(await install({ root: '/repo', packageName: 'p' })).toEqual({
      ok: false,
      lines: ['ERR_PNPM_NO_MATCHING_VERSION'],
    });
  });
});
