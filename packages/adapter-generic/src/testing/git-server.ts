/**
 * A local git server for tests (ADR 36 decision 4): `git http-backend` behind a small Node HTTP server
 * with basic authentication, serving bare repositories from a folder. The user table can change while it
 * runs, which is how a test revokes access. Tests sign in with git's own mechanism (a credential helper
 * set through the environment, see {@link gitTestEnv}), never with a password in the URL.
 */
import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The folder holding `git-http-backend`, or undefined when git or the program is missing. */
export function httpBackendPath(): string | undefined {
  try {
    const execPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
    const program = path.join(execPath, 'git-http-backend');
    return existsSync(program) ? program : undefined;
  } catch {
    return undefined;
  }
}

/** Whether the tests that need a git server can run here. */
export const gitServerAvailable = httpBackendPath() !== undefined;

/** A running server. */
export interface GitServer {
  /** `http://127.0.0.1:<port>`. */
  readonly origin: string;
  readonly port: number;
  /** The clone URL of a repository served from the root folder, e.g. `repo('acme')` is `<origin>/acme.git`. */
  repo(name: string): string;
  /** Replaces the user table: `{ user: password }`. An empty table refuses everyone. */
  setUsers(users: Readonly<Record<string, string>>): void;
  /** One line per request, `GET /acme.git/info/refs 401`: never the headers, so it can't hold a credential. */
  readonly log: readonly string[];
  close(): Promise<void>;
}

/** Options for {@link startGitServer}. */
export interface GitServerOptions {
  /** The folder that holds the bare repositories (`<root>/<name>.git`). */
  readonly root: string;
  readonly users: Readonly<Record<string, string>>;
  /** Port to listen on. Default: a free one. */
  readonly port?: number;
}

interface CgiResult {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: Buffer;
}

function cgi(
  program: string,
  root: string,
  request: http.IncomingMessage,
  body: Buffer,
  user: string,
): Promise<CgiResult> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    GIT_PROJECT_ROOT: root,
    GIT_HTTP_EXPORT_ALL: '1',
    PATH_INFO: decodeURIComponent(url.pathname),
    QUERY_STRING: url.search.slice(1),
    REQUEST_METHOD: request.method ?? 'GET',
    CONTENT_TYPE: request.headers['content-type'] ?? '',
    CONTENT_LENGTH: String(body.length),
    REMOTE_USER: user,
    REMOTE_ADDR: request.socket.remoteAddress ?? '127.0.0.1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    HOME: root,
  };
  if (request.headers['content-encoding']) {
    env.HTTP_CONTENT_ENCODING = String(request.headers['content-encoding']);
  }
  if (request.headers['git-protocol'])
    env.HTTP_GIT_PROTOCOL = String(request.headers['git-protocol']);
  return new Promise((resolve, reject) => {
    const child = spawn(program, [], { env });
    const out: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr.on('data', () => {});
    child.on('error', reject);
    child.on('close', () => {
      const output = Buffer.concat(out);
      const split = output.indexOf('\r\n\r\n');
      const head = output.subarray(0, split < 0 ? output.length : split).toString('utf8');
      const headers: Record<string, string> = {};
      let status = 200;
      for (const line of head.split(/\r?\n/)) {
        const colon = line.indexOf(':');
        if (colon < 0) continue;
        const key = line.slice(0, colon).trim();
        const value = line.slice(colon + 1).trim();
        if (key.toLowerCase() === 'status') status = Number.parseInt(value, 10);
        else headers[key] = value;
      }
      resolve({ status, headers, body: split < 0 ? Buffer.alloc(0) : output.subarray(split + 4) });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(body);
  });
}

/** Starts the server. Throws when `git http-backend` isn't available: check {@link gitServerAvailable} first. */
export async function startGitServer(options: GitServerOptions): Promise<GitServer> {
  const program = httpBackendPath();
  if (!program) throw new Error('git http-backend is not available on this machine.');
  let users = { ...options.users };
  const log: string[] = [];

  const server = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const finish = (status: number) => {
        log.push(`${request.method} ${request.url?.split('?')[0]} ${status}`);
      };
      const header = request.headers.authorization ?? '';
      const [scheme, encoded] = header.split(' ');
      const [user, ...rest] =
        scheme?.toLowerCase() === 'basic' && encoded
          ? Buffer.from(encoded, 'base64').toString('utf8').split(':')
          : [''];
      const password = rest.join(':');
      if (!user || users[user] === undefined || users[user] !== password) {
        finish(401);
        response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="git"' }).end('Unauthorized\n');
        return;
      }
      cgi(program, options.root, request, Buffer.concat(chunks), user).then(
        (result) => {
          finish(result.status);
          response.writeHead(result.status, result.headers).end(result.body);
        },
        () => {
          finish(500);
          response.writeHead(500).end();
        },
      );
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(options.port ?? 0, '127.0.0.1', () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    port,
    repo: (name) => `${origin}/${name}.git`,
    setUsers: (next) => {
      users = { ...next };
    },
    log,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** A user name and password the test server accepts. */
export interface TestLogin {
  readonly user: string;
  readonly password: string;
}

/**
 * The environment that makes git use an isolated configuration with a credential helper that answers with
 * `login`: the user's real git configuration, credential helpers and `~/.gitconfig` are never read. Pass
 * it as `GitOptions.env`, or set it on a dev server's process. The password is in the helper's script, not
 * in any URL.
 */
export function gitTestEnv(login: TestLogin | undefined, home: string): Record<string, string> {
  const env: Record<string, string> = {
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, '.config'),
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
  if (login) {
    env.GIT_CONFIG_COUNT = '1';
    env.GIT_CONFIG_KEY_0 = 'credential.helper';
    env.GIT_CONFIG_VALUE_0 = `!f() { echo username=${login.user}; echo password=${login.password}; }; f`;
  }
  return env;
}

const FIXTURE = path.resolve(import.meta.dirname, '../../../../fixtures/acme-design-system');

/** The tags of the acme repository {@link makeAcmeRepo} builds. */
export const ACME_TAGS = ['v1.0.0', 'v1.1.0'] as const;

/** What changes in 1.1.0: a new `brand` badge tone, built into the committed output. */
export const ACME_NEW_TONE = 'brand';

function git(cwd: string, args: readonly string[]): string {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=fixture@example.com',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        HOME: cwd,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
      },
    },
  );
}

function replaceIn(file: string, from: string, to: string): void {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(from)) throw new Error(`${file} does not contain ${from}`);
  writeFileSync(file, text.replace(from, to));
}

/** The result of {@link makeAcmeRepo}. */
export interface AcmeRepo {
  /** The folder to serve: it holds `acme.git`. */
  readonly root: string;
  /** The commit each tag points at. */
  readonly commits: Readonly<Record<(typeof ACME_TAGS)[number], string>>;
  /** Deletes everything it made. */
  readonly cleanup: () => void;
}

/**
 * Builds the bare repository `<root>/<name>.git` from `fixtures/acme-design-system`: its tracked files,
 * `dist/` included (with a standalone tsconfig.json, as a team's own repository has), tagged `v1.0.0` (lightweight), then `v1.1.0` (annotated) with a visible but small
 * change: the badge gets a `brand` tone, in `dist/badge.d.ts` and `dist/styles.css`, and the version is
 * bumped. A folder of its own in the temp directory, so a test can make several.
 */
export function makeAcmeRepo(name = 'acme', parent?: string): AcmeRepo {
  const root = mkdtempSync(path.join(parent ?? tmpdir(), 'screen-builder-git-'));
  const work = path.join(root, 'work');
  const bare = path.join(root, `${name}.git`);
  mkdirSync(work, { recursive: true });
  cpSync(FIXTURE, work, { recursive: true, filter: (source) => !source.includes('node_modules') });
  // A team's repository stands alone: the fixture's tsconfig extends this monorepo's base, which a clone doesn't have
  const base = JSON.parse(readFileSync(path.join(FIXTURE, '../../tsconfig.base.json'), 'utf8'));
  writeFileSync(
    path.join(work, 'tsconfig.json'),
    `${JSON.stringify({ compilerOptions: { ...base.compilerOptions, lib: ['ES2024', 'DOM'] }, include: ['src'] }, null, 2)}\n`,
  );
  git(work, ['init', '--quiet', '--initial-branch=main']);
  git(work, ['add', '--all', '--force']);
  git(work, ['commit', '--quiet', '-m', 'acme-design-system 1.0.0']);
  git(work, ['tag', 'v1.0.0']);
  const first = git(work, ['rev-parse', 'HEAD']).trim();

  replaceIn(path.join(work, 'package.json'), '"version": "1.0.0"', '"version": "1.1.0"');
  replaceIn(
    path.join(work, 'dist/badge.d.ts'),
    "'neutral' | 'info'",
    `'neutral' | '${ACME_NEW_TONE}' | 'info'`,
  );
  const styles = path.join(work, 'dist/styles.css');
  writeFileSync(
    styles,
    `${readFileSync(styles, 'utf8')}\n.acme-badge-${ACME_NEW_TONE} {\n  background: #5b3df5;\n  color: #fff;\n}\n`,
  );
  git(work, ['add', '--all', '--force']);
  git(work, ['commit', '--quiet', '-m', 'acme-design-system 1.1.0: a brand badge tone']);
  git(work, ['tag', '--annotate', '-m', 'Release 1.1.0', 'v1.1.0']);
  const second = git(work, ['rev-parse', 'HEAD']).trim();

  git(root, ['init', '--quiet', '--bare', '--initial-branch=main', bare]);
  git(work, ['push', '--quiet', bare, 'main', '--tags']);
  rmSync(work, { recursive: true, force: true });
  return {
    root,
    commits: { 'v1.0.0': first, 'v1.1.0': second },
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}
