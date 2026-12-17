import { describe, expect, it } from 'vitest';
import { checkGitRef, checkGitUrl, describeGitUrl, scrubSecrets } from './git-url.ts';

describe('checkGitUrl', () => {
  it.each([
    'https://github.com/acme/ui.git',
    'https://git.example.com:8443/team/ui',
    'ssh://git@github.com/acme/ui.git',
    'git@github.com:acme/ui.git',
    'http://127.0.0.1:8080/ui.git',
    'http://localhost/ui.git',
  ])('accepts %s', (url) => {
    expect(checkGitUrl(url)).toEqual({ ok: true, value: url });
  });

  it.each([
    [
      'https://user:ghp_abcdefghijklmnopqrstuvwxyz0123456789@github.com/a/b.git',
      'credential helper',
    ],
    ['https://ghp_abcdefghijklmnopqrstuvwxyz0123456789@github.com/a/b.git', 'credential helper'],
    ['https://x-access-token:abc@github.com/a/b.git', 'credential helper'],
    ['http://user:pw@127.0.0.1:1/a.git', 'credential helper'],
    ['ssh://git:secret@github.com/a/b.git', 'credential helper'],
  ])('refuses %s and says to use the credential helper', (url, hint) => {
    const result = checkGitUrl(url);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain(hint);
    // the message never repeats what was typed
    expect(result.ok ? '' : result.error).not.toMatch(/ghp_|secret|x-access-token|pw@/);
  });

  it.each([
    '',
    '   ',
    '--upload-pack=touch /tmp/x',
    '-oProxyCommand=x',
    'ext::sh -c touch% /tmp/x',
    'file:///etc/passwd',
    '/home/me/repo',
    '../repo',
    'git://github.com/a/b.git',
    'http://example.com/a/b.git',
    'https://github.com/a b.git',
  ])('refuses %j', (url) => {
    expect(checkGitUrl(url).ok).toBe(false);
  });
});

describe('checkGitRef', () => {
  it.each(['v1.0.0', '1.2.3', 'release/2024-01', 'v1.0.0-beta.1'])('accepts %s', (ref) => {
    expect(checkGitRef(ref)).toBe(true);
  });
  it.each(['', '-x', '--branch=a', 'a b', 'a..b', 'a;b', '$(x)'])('refuses %j', (ref) => {
    expect(checkGitRef(ref)).toBe(false);
  });
});

describe('describeGitUrl', () => {
  it.each([
    ['https://github.com/acme/ui.git', 'github.com/acme/ui'],
    ['ssh://git@github.com/acme/ui.git', 'github.com/acme/ui'],
    ['git@github.com:acme/ui.git', 'github.com/acme/ui'],
    ['http://127.0.0.1:5000/ui.git', '127.0.0.1:5000/ui'],
  ])('%s is shown as %s', (url, shown) => {
    expect(describeGitUrl(url)).toBe(shown);
  });
});

describe('scrubSecrets', () => {
  const token = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
  const pat = `github_pat_${'Zz9'.repeat(10)}`;
  it.each([
    [`fatal: unable to access 'https://user:${token}@github.com/a/b.git/'`, token],
    [`fatal: unable to access 'https://${token}@github.com/a/b.git/'`, token],
    [`remote: bad token ${token}`, token],
    [`remote: bad token ${pat}`, pat],
    ['Authorization: Basic dXNlcjpodW50ZXIyMDAwMDA=', 'dXNlcjpodW50ZXIy'],
    ['> authorization: Bearer abcdefghijklmnop', 'abcdefghijklmnop'],
    ['fetching https://h/x?token=sekrit123&a=1', 'sekrit123'],
    ['password=hunter2 failed', 'hunter2'],
    ['glpat-abcdefghij0123456789 rejected', 'glpat-abcdefghij'],
  ])('removes the secret from %s', (text, secret) => {
    const scrubbed = scrubSecrets(text);
    expect(scrubbed).not.toContain(secret);
    expect(scrubbed.length).toBeGreaterThan(0);
  });

  it('keeps ordinary text and the rest of the URL', () => {
    expect(scrubSecrets("fatal: repository 'https://github.com/a/b.git/' not found")).toBe(
      "fatal: repository 'https://github.com/a/b.git/' not found",
    );
    expect(scrubSecrets('ssh://git@host/a/b.git failed')).toBe('ssh://host/a/b.git failed');
  });
});
