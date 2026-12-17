/**
 * Git operations for the `git` source (ADR 36 decision 4). Node only. Everything runs `git` as a child
 * process with the user's own credential helper or SSH agent; Screen Builder never reads, passes or stores a
 * credential, and git is set up to fail rather than ask for one.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { err, ok, type Result } from '@screen-builder/catalog';
import { checkGitRef, checkGitUrl, scrubSecrets } from './git-url.ts';

/** Why a git command failed, in the terms a person can act on. */
export type GitFailureReason =
  | 'no-credentials'
  | 'refused'
  | 'not-found'
  | 'unknown-ref'
  | 'tag-moved'
  | 'network'
  | 'invalid-url'
  | 'git-missing'
  | 'other';

/** A failed git command: a reason, and a message that is safe to show (credentials removed). */
export interface GitFailure {
  readonly reason: GitFailureReason;
  readonly message: string;
}

/** Options shared by the git operations. */
export interface GitOptions {
  /**
   * Environment variables added to the child process's. For tests only: they point git at an isolated
   * home and a credential helper, so the user's real git configuration is never read.
   */
  readonly env?: Readonly<Record<string, string>>;
  /** How long one git command may run. Default 120 s. */
  readonly timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 120_000;

/** The environment git runs in: no prompts, English messages, only the transports Screen Builder supports. */
function gitEnv(extra: Readonly<Record<string, string>> | undefined): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    // Set but empty: git then asks nothing, and doesn't fall back to SSH_ASKPASS or core.askPass
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? 'ssh -o BatchMode=yes',
    GIT_ALLOW_PROTOCOL: 'http:https:ssh',
    LC_ALL: 'C',
    LANGUAGE: 'C',
    ...extra,
  };
}

/** What a git command printed, or why it didn't run. */
interface GitRun {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

function runGit(
  args: readonly string[],
  options: GitOptions,
  cwd?: string,
): Promise<GitRun | { readonly spawnError: string }> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['-c', 'credential.interactive=false', ...args],
      {
        env: gitEnv(options.env),
        timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        maxBuffer: 32 * 1024 * 1024,
        ...(cwd ? { cwd } : {}),
      },
      (error, stdout, stderr) => {
        if (error && 'code' in error && error.code === 'ENOENT') {
          resolve({ spawnError: 'git is not installed, or is not on the PATH.' });
          return;
        }
        const timedOut = error && 'killed' in error && error.killed === true;
        resolve({
          code: error ? (typeof error.code === 'number' ? error.code : null) : 0,
          stdout,
          stderr: timedOut ? `${stderr}\ngit timed out` : stderr,
        });
      },
    );
  });
}

const MESSAGES = {
  'no-credentials':
    'git has no credentials for this host: sign in with your credential helper (e.g. `gh auth login` or Git Credential Manager) or use an SSH URL.',
  refused:
    "The host refused the credentials git has for it: the token or password is wrong, expired or revoked, or it can't read this repository. Sign in again with your credential helper.",
  'not-found': "Repository not found, or you don't have access to it.",
  'unknown-ref': 'That tag does not exist in the repository.',
  network: 'Could not reach the git host: check the address and your network connection.',
} as const;

const SSH_KEY_MESSAGE =
  'The host accepted no SSH key: load yours into the SSH agent (`ssh-add`), or use an https:// URL with your credential helper.';

/** The last non-empty line of git's output, credentials removed. */
function lastLine(stderr: string): string {
  const lines = scrubSecrets(stderr)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.at(-1) ?? 'git failed without a message.';
}

/**
 * Classifies a failed git command from its stderr and exit code (`null` when it was killed). Tuned to the
 * wording of git 2.43 against plain HTTP servers, GitHub, GitLab and SSH. The message never contains
 * credentials, even if git printed some.
 */
export function classifyGitError(stderr: string, exitCode: number | null): GitFailure {
  const text = stderr;
  const is = (pattern: RegExp) => pattern.test(text);
  if (is(/Permission denied \(publickey/i) || is(/Host key verification failed/i)) {
    return { reason: 'no-credentials', message: SSH_KEY_MESSAGE };
  }
  if (
    is(/terminal prompts disabled/i) ||
    is(/could not read (?:Username|Password) for/i) ||
    is(/no credentials/i)
  ) {
    return { reason: 'no-credentials', message: MESSAGES['no-credentials'] };
  }
  if (
    is(/Authentication failed/i) ||
    is(/HTTP Basic: Access denied/i) ||
    is(/Invalid username or password/i) ||
    is(/returned error: 40[13]\b/i) ||
    is(/The requested URL returned error: 40[13]/i) ||
    is(/Bad credentials/i) ||
    is(/Permission to .* denied/i)
  ) {
    return { reason: 'refused', message: MESSAGES.refused };
  }
  if (
    is(/Repository not found/i) ||
    is(/repository '.*' not found/i) ||
    is(/returned error: 404\b/i) ||
    is(/does not appear to be a git repository/i)
  ) {
    return { reason: 'not-found', message: MESSAGES['not-found'] };
  }
  if (
    is(/Remote branch .* not found/i) ||
    is(/Could not find remote branch/i) ||
    is(/couldn't find remote ref/i)
  ) {
    return { reason: 'unknown-ref', message: MESSAGES['unknown-ref'] };
  }
  if (
    is(/Could not resolve host/i) ||
    is(/Could not resolve hostname/i) ||
    is(/Failed to connect/i) ||
    is(/Connection (?:refused|timed out|reset)/i) ||
    is(/Network is unreachable/i) ||
    is(/unable to access/i) ||
    is(/SSL|TLS/) ||
    is(/git timed out/)
  ) {
    return { reason: 'network', message: MESSAGES.network };
  }
  return {
    reason: 'other',
    message: `git failed${exitCode === null ? '' : ` (exit ${exitCode})`}: ${lastLine(stderr)}`,
  };
}

async function run(
  args: readonly string[],
  options: GitOptions,
  cwd?: string,
): Promise<Result<string, GitFailure>> {
  const result = await runGit(args, options, cwd);
  if ('spawnError' in result) return err({ reason: 'git-missing', message: result.spawnError });
  if (result.code === 0) return ok(result.stdout);
  return err(classifyGitError(result.stderr, result.code));
}

function checkedUrl(url: string): Result<string, GitFailure> {
  const checked = checkGitUrl(url);
  return checked.ok
    ? checked
    : err({ reason: 'invalid-url', message: scrubSecrets(checked.error) });
}

const SEMVER = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/;

/** Orders tags newest first: semantic versions by number (a pre-release before its release), then the rest by name. */
export function sortTags(tags: readonly string[]): string[] {
  const parsed = (tag: string) => {
    const match = SEMVER.exec(tag);
    return match
      ? { numbers: [match[1], match[2] ?? '0', match[3] ?? '0'].map(Number), pre: match[4] }
      : undefined;
  };
  return [...tags].sort((a, b) => {
    const left = parsed(a);
    const right = parsed(b);
    if (left && right) {
      for (let index = 0; index < 3; index++) {
        const difference = (right.numbers[index] ?? 0) - (left.numbers[index] ?? 0);
        if (difference !== 0) return difference;
      }
      if (left.pre === right.pre) return b.localeCompare(a);
      if (left.pre === undefined) return -1;
      if (right.pre === undefined) return 1;
      return right.pre.localeCompare(left.pre, 'en', { numeric: true });
    }
    if (left) return -1;
    if (right) return 1;
    return b.localeCompare(a);
  });
}

/** The tags of a remote repository, newest first, from `git ls-remote --tags --refs`. Writes nothing. */
export async function listTags(
  url: string,
  options: GitOptions = {},
): Promise<Result<string[], GitFailure>> {
  const checked = checkedUrl(url);
  if (!checked.ok) return checked;
  const output = await run(['ls-remote', '--tags', '--refs', '--', checked.value], options);
  if (!output.ok) return output;
  const tags = output.value
    .split('\n')
    .map((line) => /\trefs\/tags\/(.+)$/.exec(line)?.[1])
    .filter((tag): tag is string => tag !== undefined && checkGitRef(tag));
  return ok(sortTags(tags));
}

/** Options for {@link cloneAt}. */
export interface CloneOptions extends GitOptions {
  /** The commit the tag must still point at; a tag that moved is refused and nothing is replaced. */
  readonly expectCommit?: string;
}

/** A finished clone. */
export interface Cloned {
  /** The full SHA of the commit the clone is at. */
  readonly commit: string;
}

let counter = 0;
const scratch = (dir: string, kind: string) =>
  `${dir}.${kind}-${process.pid}-${Date.now().toString(36)}-${counter++}`;

/**
 * Clones `url` at `tag`, shallow (`--depth 1`), into `dir`, and returns the commit. The clone is made
 * next to `dir` and renamed into place, so an existing clone is replaced only by a whole new one, and a
 * failed or refused clone leaves it as it was. `.git` stays, so the clone can say which commit it is at.
 */
export async function cloneAt(
  url: string,
  tag: string,
  dir: string,
  options: CloneOptions = {},
): Promise<Result<Cloned, GitFailure>> {
  const checked = checkedUrl(url);
  if (!checked.ok) return checked;
  if (!checkGitRef(tag)) {
    return err({ reason: 'unknown-ref', message: `"${tag}" is not a usable tag name.` });
  }
  mkdirSync(path.dirname(dir), { recursive: true });
  const staging = scratch(dir, 'new');
  try {
    const cloned = await run(
      [
        'clone',
        '--quiet',
        '--depth',
        '1',
        '--single-branch',
        '--no-tags',
        '-c',
        'advice.detachedHead=false',
        `--branch=${tag}`,
        '--',
        checked.value,
        staging,
      ],
      options,
    );
    if (!cloned.ok) return cloned;
    const head = await run(['rev-parse', 'HEAD'], options, staging);
    if (!head.ok) return head;
    const commit = head.value.trim();
    if (options.expectCommit && options.expectCommit !== commit) {
      return err({
        reason: 'tag-moved',
        message: `The tag ${tag} now points at ${commit.slice(0, 8)}, not at ${options.expectCommit.slice(0, 8)}, which design-system.json records. Refusing to use it: check with the library's owners, then add the design system again or update the commit by hand.`,
      });
    }
    const old = scratch(dir, 'old');
    const replaced = existsSync(dir);
    if (replaced) renameSync(dir, old);
    try {
      renameSync(staging, dir);
    } catch (error) {
      if (replaced) renameSync(old, dir);
      throw error;
    }
    if (replaced) rmSync(old, { recursive: true, force: true });
    return ok({ commit });
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/**
 * Makes the staged clone the active one: the active clone is renamed away, the staged one takes its place
 * and the old one is deleted. Used when an upgrade is accepted. Does nothing when there is no staged clone.
 */
export function promoteClone(staged: string, active: string): void {
  if (!existsSync(staged)) return;
  const old = scratch(active, 'old');
  const replaced = existsSync(active);
  if (replaced) renameSync(active, old);
  try {
    renameSync(staged, active);
  } catch (error) {
    if (replaced) renameSync(old, active);
    throw error;
  }
  if (replaced) rmSync(old, { recursive: true, force: true });
}

/**
 * The commit a clone made by {@link cloneAt} is at, read from its `.git/HEAD` without running git, or
 * undefined when the folder isn't such a clone.
 */
export function readCloneCommit(dir: string): string | undefined {
  const head = path.join(dir, '.git', 'HEAD');
  if (!existsSync(head)) return undefined;
  const text = readFileSync(head, 'utf8').trim();
  return /^[0-9a-f]{40,64}$/.test(text) ? text : undefined;
}

/** What installing a clone's dependencies printed, with anything that could hold a credential removed. */
export interface CloneInstall {
  readonly ok: boolean;
  readonly lines: readonly string[];
}

const INSTALL_TIMEOUT_MS = 5 * 60 * 1000;

const require = createRequire(import.meta.url);

/**
 * Makes `react` and `@types/react` resolve from inside a clone, the way they do for a library checked out
 * and installed (they are its peer and dev dependencies): its `.d.ts` files import React's types, and its
 * built files import React, from where they sit. Links to this repository's copies, which the builder
 * already uses; a copy the clone has is left alone.
 */
export function linkReactModules(dir: string): void {
  for (const name of ['react', '@types/react']) {
    const link = path.join(dir, 'node_modules', name);
    if (existsSync(link)) continue;
    mkdirSync(path.dirname(link), { recursive: true });
    symlinkSync(path.dirname(require.resolve(`${name}/package.json`)), link, 'dir');
  }
}

/**
 * Prepares a fresh clone so the builder can load and read it: installs its runtime dependencies (`clsx` for
 * a library that imports it) with `pnpm install` inside the clone, outside this repository's workspace,
 * with install scripts off and without the library's own dev dependencies, as a child process with the
 * user's own `.npmrc` (ADR 34 decision 8); then links React ({@link linkReactModules}). The library's build
 * scripts never run. A library with no dependencies skips pnpm.
 */
export async function installCloneDependencies(
  dir: string,
  options: { readonly timeoutMs?: number } = {},
): Promise<CloneInstall> {
  const manifest = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
    dependencies?: object;
  };
  const result: CloneInstall =
    Object.keys(manifest.dependencies ?? {}).length === 0
      ? { ok: true, lines: [] }
      : await pnpmInstall(dir, options.timeoutMs ?? INSTALL_TIMEOUT_MS);
  if (result.ok) linkReactModules(dir);
  return result;
}

function pnpmInstall(dir: string, timeout: number): Promise<CloneInstall> {
  return new Promise((resolve) => {
    execFile(
      'pnpm',
      [
        'install',
        '--ignore-workspace',
        '--ignore-scripts',
        '--prod',
        '--prefer-offline',
        '--no-frozen-lockfile',
      ],
      { cwd: dir, timeout, maxBuffer: 16 * 1024 * 1024, env: process.env },
      (error, stdout, stderr) => {
        const lines = scrubSecrets(`${stdout}\n${stderr}`)
          .split(/\r?\n/)
          .map((line) => line.trimEnd())
          .filter((line) => line !== '' && !/_auth|_password/i.test(line))
          .slice(-60);
        resolve({ ok: !error, lines });
      },
    );
  });
}
