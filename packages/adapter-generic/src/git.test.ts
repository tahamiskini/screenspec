import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  classifyGitError,
  cloneAt,
  type GitFailureReason,
  listTags,
  readCloneCommit,
  sortTags,
} from './git.ts';
import {
  type AcmeRepo,
  type GitServer,
  gitServerAvailable,
  gitTestEnv,
  makeAcmeRepo,
  startGitServer,
} from './testing/git-server.ts';

/** Real stderr of git 2.43 (the first six from the local server in `testing/git-server.ts`), and GitHub's wording. */
const SAMPLES: readonly [string, GitFailureReason, string, number][] = [
  [
    'no credentials (git 2.43, prompts disabled)',
    'no-credentials',
    "fatal: could not read Username for 'http://127.0.0.1:37925': terminal prompts disabled\n",
    128,
  ],
  [
    'no credentials (no terminal at all)',
    'no-credentials',
    "fatal: could not read Username for 'https://github.com': No such device or address\n",
    128,
  ],
  [
    'no credentials (git 2.56 on a GitHub runner, prompt skipped)',
    'no-credentials',
    'fatal: unable to get password from user\n',
    128,
  ],
  [
    'no SSH key accepted',
    'no-credentials',
    'git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n',
    128,
  ],
  [
    'wrong password (git 2.43)',
    'refused',
    "fatal: Authentication failed for 'http://127.0.0.1:37925/acme.git/'\n",
    128,
  ],
  [
    'revoked token on GitHub',
    'refused',
    "remote: Invalid username or password.\nfatal: Authentication failed for 'https://github.com/acme/ui.git/'\n",
    128,
  ],
  [
    'GitLab access denied',
    'refused',
    "remote: HTTP Basic: Access denied. The provided password or token is incorrect\nfatal: Authentication failed for 'https://gitlab.com/acme/ui.git/'\n",
    128,
  ],
  [
    'a 403 from a proxy',
    'refused',
    "fatal: unable to access 'https://git.example.com/a/b.git/': The requested URL returned error: 403\n",
    128,
  ],
  [
    'unknown repository (git 2.43)',
    'not-found',
    "fatal: repository 'http://127.0.0.1:37925/nope.git/' not found\n",
    128,
  ],
  [
    'GitHub: private or missing repository',
    'not-found',
    "remote: Repository not found.\nfatal: repository 'https://github.com/acme/private-ui.git/' not found\n",
    128,
  ],
  [
    'GitHub over SSH: private or missing repository',
    'not-found',
    'ERROR: Repository not found.\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n',
    128,
  ],
  [
    'unknown tag (git 2.43)',
    'unknown-ref',
    "Cloning into '/tmp/x'...\nwarning: Could not find remote branch v9 to clone.\nfatal: Remote branch v9 not found in upstream origin\n",
    128,
  ],
  [
    'server down (git 2.43)',
    'network',
    "fatal: unable to access 'http://127.0.0.1:1/acme.git/': Failed to connect to 127.0.0.1 port 1 after 0 ms: Couldn't connect to server\n",
    128,
  ],
  [
    'unknown host (git 2.43)',
    'network',
    "fatal: unable to access 'https://nonexistent.invalid/a/b.git/': Could not resolve host: nonexistent.invalid\n",
    128,
  ],
  [
    'SSH host down',
    'network',
    'ssh: connect to host 127.0.0.1 port 1: Connection refused\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n',
    128,
  ],
  ['a timeout', 'network', 'git timed out', 1],
  ['something else', 'other', 'fatal: bad object HEAD\n', 128],
];

describe('classifyGitError', () => {
  it.each(SAMPLES)('%s is %s', (_label, reason, stderr, code) => {
    expect(classifyGitError(stderr, code).reason).toBe(reason);
  });

  it('says what to do for each reason a person can fix', () => {
    const message = (reason: GitFailureReason) => {
      const sample = SAMPLES.find(([, found]) => found === reason);
      return classifyGitError(sample?.[2] ?? '', 128).message;
    };
    expect(message('no-credentials')).toContain('credential helper');
    expect(message('no-credentials')).toContain('SSH URL');
    expect(message('refused')).toContain('Sign in again');
    expect(message('not-found')).toBe("Repository not found, or you don't have access to it.");
  });

  it('ends the message of an unknown failure with git’s last line, credentials removed', () => {
    const token = `ghp_${'q9W8e7R6t5'.repeat(4)}`;
    const failure = classifyGitError(
      `fatal: something odd at 'https://me:${token}@host/x.git/'\n`,
      3,
    );
    expect(failure.reason).toBe('other');
    expect(failure.message).toContain('(exit 3)');
    expect(failure.message).toContain('https://host/x.git/');
    expect(failure.message).not.toContain(token);
    expect(failure.message).not.toContain('me:');
  });
});

describe('sortTags', () => {
  it('puts the newest version first, a pre-release before its release, and other names last', () => {
    expect(
      sortTags(['v1.2.0', 'v1.10.0', 'v1.2.0-rc.1', 'nightly', 'v2.0.0', '1.9.9', 'alpha']),
    ).toEqual(['v2.0.0', 'v1.10.0', '1.9.9', 'v1.2.0', 'v1.2.0-rc.1', 'nightly', 'alpha']);
  });
});

const available = gitServerAvailable;

describe.skipIf(!available)('git against a local server with basic authentication', () => {
  const login = { user: 'designer', password: `pw-${randomUUID()}` };
  let repo: AcmeRepo;
  let server: GitServer;
  let work: string;
  let env: Record<string, string>;

  beforeAll(async () => {
    repo = makeAcmeRepo();
    server = await startGitServer({ root: repo.root, users: { [login.user]: login.password } });
    work = mkdtempSync(path.join(tmpdir(), 'git-test-'));
    env = gitTestEnv(login, path.join(work, 'home'));
    mkdirSync(path.join(work, 'home'), { recursive: true });
  });

  afterAll(async () => {
    await server.close();
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  const fresh = () => path.join(work, `clone-${randomUUID()}`);

  /** Every file of a folder as text (the clone's `.git` included), to look for a credential. */
  function textOf(dir: string): string {
    return (
      readdirSync(dir, { recursive: true, withFileTypes: true }) as import('node:fs').Dirent[]
    )
      .filter((entry) => entry.isFile())
      .map((entry) => {
        try {
          return readFileSync(path.join(entry.parentPath, entry.name), 'latin1');
        } catch {
          return '';
        }
      })
      .join('\n');
  }

  it('lists the tags, newest first', async () => {
    expect(await listTags(server.repo('acme'), { env })).toEqual({
      ok: true,
      value: ['v1.1.0', 'v1.0.0'],
    });
  });

  it('clones at a tag, shallow, and records the commit (lightweight and annotated tags)', async () => {
    for (const tag of ['v1.0.0', 'v1.1.0'] as const) {
      const dir = fresh();
      const cloned = await cloneAt(server.repo('acme'), tag, dir, { env });
      expect(cloned).toEqual({ ok: true, value: { commit: repo.commits[tag] } });
      expect(readCloneCommit(dir)).toBe(repo.commits[tag]);
      const version = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
      expect(version).toBe(tag.slice(1));
      expect(existsSync(path.join(dir, 'dist/index.js'))).toBe(true);
      expect(existsSync(path.join(dir, '.git/shallow'))).toBe(true);
    }
  });

  it('replaces an existing clone with a new one and leaves no scratch folders', async () => {
    const dir = fresh();
    await cloneAt(server.repo('acme'), 'v1.0.0', dir, { env });
    await cloneAt(server.repo('acme'), 'v1.1.0', dir, { env });
    expect(readCloneCommit(dir)).toBe(repo.commits['v1.1.0']);
    expect(
      readdirSync(path.dirname(dir)).filter((name) => name.startsWith(path.basename(dir))),
    ).toEqual([path.basename(dir)]);
  });

  it('says no-credentials when git has none for the host', async () => {
    const result = await listTags(server.repo('acme'), { env: gitTestEnv(undefined, work) });
    expect(result).toMatchObject({ ok: false, error: { reason: 'no-credentials' } });
  });

  it('says refused for a wrong password', async () => {
    const wrong = gitTestEnv({ user: login.user, password: 'not-it' }, work);
    expect(await listTags(server.repo('acme'), { env: wrong })).toMatchObject({
      ok: false,
      error: { reason: 'refused' },
    });
    expect(await cloneAt(server.repo('acme'), 'v1.0.0', fresh(), { env: wrong })).toMatchObject({
      ok: false,
      error: { reason: 'refused' },
    });
  });

  it('says not-found for an unknown repository', async () => {
    expect(await listTags(server.repo('nope'), { env })).toMatchObject({
      ok: false,
      error: { reason: 'not-found' },
    });
  });

  it('says unknown-ref for a tag that does not exist, and writes nothing', async () => {
    const dir = fresh();
    expect(await cloneAt(server.repo('acme'), 'v9.9.9', dir, { env })).toMatchObject({
      ok: false,
      error: { reason: 'unknown-ref' },
    });
    expect(readdirSync(work).filter((name) => dir.endsWith(name))).toEqual([]);
  });

  it('says network when the server is down', async () => {
    const other = await startGitServer({ root: repo.root, users: {} });
    const url = other.repo('acme');
    await other.close();
    expect(await listTags(url, { env })).toMatchObject({ ok: false, error: { reason: 'network' } });
  });

  it('refuses a tag that moved since it was recorded, and keeps the clone it has', async () => {
    const dir = fresh();
    await cloneAt(server.repo('acme'), 'v1.0.0', dir, { env });
    const result = await cloneAt(server.repo('acme'), 'v1.1.0', dir, {
      env,
      expectCommit: repo.commits['v1.0.0'],
    });
    expect(result).toMatchObject({ ok: false, error: { reason: 'tag-moved' } });
    expect(readCloneCommit(dir)).toBe(repo.commits['v1.0.0']);
  });

  it('refuses a URL with a user name or token before git runs', async () => {
    // with no PATH, git could not start: a `git-missing` answer would mean the URL got that far
    const noGit = { env: { PATH: '' } };
    for (const url of [
      `http://${login.user}:${login.password}@127.0.0.1:${server.port}/acme.git`,
      `https://${login.password}@github.com/acme/ui.git`,
    ]) {
      const listed = await listTags(url, noGit);
      expect(listed).toMatchObject({ ok: false, error: { reason: 'invalid-url' } });
      expect(JSON.stringify(listed)).not.toContain(login.password);
      expect(await cloneAt(url, 'v1.0.0', fresh(), noGit)).toMatchObject({
        ok: false,
        error: { reason: 'invalid-url' },
      });
    }
  });

  it('keeps the existing clone when access is revoked after cloning, and refresh says refused', async () => {
    const dir = fresh();
    const first = await cloneAt(server.repo('acme'), 'v1.0.0', dir, { env });
    expect(first.ok).toBe(true);
    const before = textOf(dir);
    server.setUsers({});
    try {
      const refreshed = await cloneAt(server.repo('acme'), 'v1.1.0', dir, { env });
      expect(refreshed).toMatchObject({ ok: false, error: { reason: 'refused' } });
      expect(await listTags(server.repo('acme'), { env })).toMatchObject({
        ok: false,
        error: { reason: 'refused' },
      });
    } finally {
      server.setUsers({ [login.user]: login.password });
    }
    expect(readCloneCommit(dir)).toBe(repo.commits['v1.0.0']);
    expect(textOf(dir)).toBe(before);
  });

  it('never lets the password into a message, a log line or a file of the clone', async () => {
    const dir = fresh();
    const outcomes = [
      await listTags(server.repo('acme'), { env }),
      await cloneAt(server.repo('acme'), 'v1.0.0', dir, { env }),
      await cloneAt(server.repo('acme'), 'v9', fresh(), { env }),
      await listTags(server.repo('acme'), {
        env: gitTestEnv({ user: login.user, password: `${login.password}x` }, work),
      }),
    ];
    expect(JSON.stringify(outcomes)).not.toContain(login.password);
    expect(server.log.join('\n')).not.toContain(login.password);
    expect(textOf(dir)).not.toContain(login.password);
    expect(textOf(dir)).not.toContain(
      Buffer.from(`${login.user}:${login.password}`).toString('base64'),
    );
    expect(readFileSync(path.join(dir, '.git/config'), 'utf8')).toContain(server.repo('acme'));
  });
});
