/**
 * M10 (ADR 36 decision 3): the npm source with the real pnpm against a private registry that needs a login
 * (Verdaccio on 127.0.0.1). Each test has its own temporary workspace, with its own pnpm store, cache and
 * user `.npmrc`, so nothing of the developer's configuration or cache is read.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { type PnpmRunner, runPnpm } from '@screen-builder/adapter-generic/npm';
import {
  ACME_NEW_TONE,
  ACME_TOO_NEW,
  type NpmRegistry,
  npmIsolatedEnv,
  publishAcme,
  startNpmRegistry,
  writeNpmrc,
} from '@screen-builder/adapter-generic/npm-registry';
import type { DesignSystemFile } from '@screen-builder/catalog';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  DesignSystemSummary,
  DiffResponse,
  NpmInstallResponse,
  NpmVersionsResponse,
  SaveResponse,
} from '../src/design-systems-api.ts';
import { handleDesignSystems } from './design-systems-api.ts';
import { createPnpmInstaller } from './install.ts';
import { makeRepo } from './testing/repo.ts';

const REPO = path.resolve(import.meta.dirname, '../../..');
const PACKAGE = '@acme/design-system';
const NAME = 'acme-npm';

let registry: NpmRegistry;
const bases: string[] = [];
/** Every token made, to look for in everything the tests produced. */
const tokens: string[] = [];

beforeAll(async () => {
  registry = await startNpmRegistry();
  await publishAcme(registry);
}, 120_000);

afterAll(async () => {
  await registry?.close();
  for (const base of bases) rmSync(base, { recursive: true, force: true });
});

interface Options {
  /** The token in `.npmrc`. `'valid'` (default): a new user's. */
  readonly login?: 'valid' | 'none' | 'wrong';
  readonly runner?: PnpmRunner;
}

/** A temporary pnpm workspace that has been installed once, and the builder's API on it with the real pnpm. */
async function workspace(options: Options = {}) {
  const made = makeRepo();
  const { root } = made;
  const base = path.dirname(root);
  bases.push(base);
  const home = path.join(base, 'home');
  const login = options.login ?? 'valid';
  const { user, token } = await registry.addUser();
  tokens.push(token);
  const given = login === 'valid' ? token : login === 'wrong' ? `wrong-${token}` : undefined;
  writeNpmrc(home, registry, given, { everything: true });
  const env = { ...npmIsolatedEnv(home), PNPM_CONFIG_UPDATE_NOTIFIER: 'false' };

  writeFileSync(path.join(root, 'package.json'), '{"name":"root","private":true}\n');
  writeFileSync(
    path.join(root, 'pnpm-workspace.yaml'),
    'packages:\n  - "design-systems/*"\n  - "packages/*"\nsavePrefix: ""\n',
  );
  // The two packages a design system folder depends on, as empty stand-ins
  for (const name of ['adapter-generic', 'catalog']) {
    mkdirSync(path.join(root, 'packages', name), { recursive: true });
    writeFileSync(
      path.join(root, 'packages', name, 'package.json'),
      `{"name":"@screen-builder/${name}","version":"0.0.0","private":true}\n`,
    );
  }
  execFileSync('pnpm', ['install'], { cwd: root, env: { ...process.env, ...env } });

  const api = {
    ...made.env,
    installer: createPnpmInstaller(undefined, { env }),
    npm: { env, ...(options.runner ? { runner: options.runner } : {}) },
  };
  /** Every answer of the API in this workspace. */
  const answers: unknown[] = [];
  const call = async (method: string, url: string, body?: unknown) => {
    const response = await handleDesignSystems(api, method, url, body);
    answers.push(response);
    return response;
  };
  return { root, home, user, token, env, call, answers };
}

type Workspace = Awaited<ReturnType<typeof workspace>>;

/** The acme description, with an npm source. */
function file(version: string): DesignSystemFile {
  const { listed: _listed, ...rest } = JSON.parse(
    readFileSync(path.join(REPO, 'design-systems/acme/design-system.json'), 'utf8'),
  ) as DesignSystemFile;
  return { ...rest, source: { kind: 'npm', package: PACKAGE, version } };
}

/** Every file of the workspace outside `node_modules`, by path, so two states can be compared byte for byte. */
function files(root: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const full = path.join(entry.parentPath, entry.name);
    const relative = path.relative(root, full);
    if (relative.split(path.sep).includes('node_modules') || !entry.isFile()) continue;
    found[relative] = readFileSync(full, 'utf8');
  }
  return found;
}

const installedVersion = (ws: Workspace) =>
  JSON.parse(
    readFileSync(
      path.join(ws.root, 'design-systems', NAME, 'node_modules', PACKAGE, 'package.json'),
      'utf8',
    ),
  ).version as string;

/** The token, and what pnpm or a log could show of it, is in none of the texts. */
function expectNoToken(ws: Workspace) {
  const texts = {
    'API answers': JSON.stringify(ws.answers),
    'registry log': registry.log.join('\n'),
    ...files(ws.root),
  };
  for (const token of tokens) {
    for (const part of [token, token.slice(0, 8), `${token.slice(0, 4)}[hidden]`]) {
      for (const [where, text] of Object.entries(texts)) {
        expect(text.includes(part), `${where} holds part of a token`).toBe(false);
      }
    }
  }
}

const install = (ws: Workspace, version: string) =>
  ws.call('POST', '/npm/install', { name: NAME, package: PACKAGE, version });

const versions = (ws: Workspace) => ws.call('POST', '/npm/versions', { package: PACKAGE });

/** The wizard's steps after the install, up to the saved design system. */
async function save(ws: Workspace, installed: NpmInstallResponse) {
  const { version } = installed.npm;
  const inspected = await ws.call('POST', '/inspect', { name: NAME, path: installed.folder });
  expect(inspected.status).toBe(200);
  for (const route of ['/draft', '/check']) {
    const response = await ws.call('POST', route, { name: NAME, file: file(version) });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
  }
  const saved = await ws.call('PUT', `/${NAME}`, { file: file(version) });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  const body = saved.body as SaveResponse;
  expect(body.results.length).toBeGreaterThan(0);
  expect(body.failed).toBe(false);
  return body;
}

/** A workspace with acme 1.0.0 installed and saved. */
async function savedWorkspace(options: Options = {}) {
  const ws = await workspace(options);
  const installed = await install(ws, '1.0.0');
  expect(installed.status, JSON.stringify(installed.body)).toBe(200);
  expect((await save(ws, installed.body as NpmInstallResponse)).catalogId).toBe(`${NAME}@1.0.0`);
  return ws;
}

const loginMessage = () => `\`npm login --registry ${registry.origin}\``;

function expectRefused(response: { status: number; body: unknown }) {
  expect(response.status).toBe(422);
  expect(response.body).toMatchObject({ code: 'npm_unauthorized' });
  expect((response.body as { message: string }).message).toContain(loginMessage());
}

describe('a private registry, signed in', () => {
  it('lists, installs, saves, cancels an upgrade and upgrades', { timeout: 60_000 }, async () => {
    const ws = await workspace();
    const listed = await versions(ws);
    expect(
      (listed.body as NpmVersionsResponse).versions.map(({ version, tooNew }) => [version, tooNew]),
    ).toEqual([
      [ACME_TOO_NEW, true],
      ['1.1.0', false],
      ['1.0.0', false],
    ]);

    const untouched = files(ws.root);
    const tooNew = await install(ws, ACME_TOO_NEW);
    expect(tooNew.body).toMatchObject({ code: 'npm_too_new' });
    expect(files(ws.root)).toEqual(untouched);

    const installed = await install(ws, '1.0.0');
    expect(installed.status, JSON.stringify(installed.body)).toBe(200);
    const body = installed.body as NpmInstallResponse;
    // The registry's copy in pnpm's store layout, not a folder of this repository
    expect(body.folder).toContain(path.join(ws.root, 'node_modules/.pnpm'));
    expect((await save(ws, body)).catalogId).toBe(`${NAME}@1.0.0`);

    const before = files(ws.root);
    const upgrade = await install(ws, '1.1.0');
    expect(upgrade.body).toMatchObject({ upgrade: true, previousVersion: '1.0.0' });
    expect(installedVersion(ws)).toBe('1.1.0');
    expect((await ws.call('POST', '/npm/cancel', { name: NAME })).body).toEqual({
      cancelled: 'upgrade',
    });
    expect(installedVersion(ws)).toBe('1.0.0');
    expect(files(ws.root)).toEqual(before);

    await install(ws, '1.1.0');
    const diff = await ws.call('POST', `/${NAME}/diff`, { file: file('1.1.0') });
    expect(diff.status, JSON.stringify(diff.body)).toBe(200);
    const { lines } = diff.body as DiffResponse;
    expect(lines.join('\n')).toMatch(new RegExp(`Badge[\\s\\S]*${ACME_NEW_TONE}`));
    const saved = await ws.call('PUT', `/${NAME}`, { file: file('1.1.0') });
    expect(saved.body).toMatchObject({ catalogId: `${NAME}@1.1.0`, failed: false });
    expect(readdirSync(path.join(ws.root, 'catalogs')).sort()).toEqual([
      `${NAME}@1.0.0`,
      `${NAME}@1.1.0`,
    ]);

    // A package of a private registry is recorded by its checksum alone: no address, so no credential
    const lockfile = readFileSync(path.join(ws.root, 'pnpm-lock.yaml'), 'utf8');
    expect(lockfile).toMatch(
      /'@acme\/design-system@1\.1\.0':\n {4}resolution: \{integrity: [^,}]+\}/,
    );
    expect(lockfile).not.toContain(registry.origin);
    expectNoToken(ws);
  });
});

describe('a private registry that refuses', () => {
  it.each(['none', 'wrong'] as const)(
    'token %s: says how to sign in, and leaves the workspace as it was',
    { timeout: 30_000 },
    async (login) => {
      const ws = await workspace({ login });
      const untouched = files(ws.root);
      expectRefused(await versions(ws));
      expectRefused(await install(ws, '1.0.0'));
      expect(files(ws.root)).toEqual(untouched);
      expect(existsSync(path.join(ws.root, 'design-systems', NAME))).toBe(false);
      expectNoToken(ws);
    },
  );

  it('revoked between listing and pnpm add: the draft goes, nothing else changes', {
    timeout: 30_000,
  }, async () => {
    let revoke = () => {};
    const runner: PnpmRunner = (args, options) => {
      if (args[0] === 'add') revoke();
      return runPnpm(args, options);
    };
    const ws = await workspace({ runner });
    revoke = () => registry.revoke(ws.user);
    const untouched = files(ws.root);
    const refused = await install(ws, '1.0.0');
    expectRefused(refused);
    // pnpm printed the start of the token it sent; it is masked before the lines are answered
    expect((refused.body as { install: { lines: string[] } }).install.lines).toContain(
      'An authorization header was used: Bearer [removed]',
    );
    expect(files(ws.root)).toEqual(untouched);
    expect(existsSync(path.join(ws.root, 'design-systems', NAME))).toBe(false);
    expectNoToken(ws);
  });

  it('revoked after adding: an upgrade is refused and the saved design system keeps working', {
    timeout: 60_000,
  }, async () => {
    const ws = await savedWorkspace();
    registry.revoke(ws.user);
    const before = files(ws.root);
    expectRefused(await versions(ws));
    expectRefused(await install(ws, '1.1.0'));
    expect(files(ws.root)).toEqual(before);
    expect(installedVersion(ws)).toBe('1.0.0');
    const list = await ws.call('GET', '');
    expect(list.body as DesignSystemSummary[]).toContainEqual(
      expect.objectContaining({ name: NAME, status: 'current' }),
    );
    expect((await ws.call('POST', `/${NAME}/diff`)).status).toBe(200);
    execFileSync('pnpm', ['install', '--frozen-lockfile'], {
      cwd: ws.root,
      env: { ...process.env, ...ws.env },
    });
    expectNoToken(ws);
  });

  it('revoked after installing an upgrade: cancelling still puts the old version back', {
    timeout: 60_000,
  }, async () => {
    const ws = await savedWorkspace();
    const before = files(ws.root);
    expect((await install(ws, '1.1.0')).status).toBe(200);
    registry.revoke(ws.user);
    // A later day: pnpm has no cached answer to fall back on
    rmSync(path.join(ws.home, 'cache'), { recursive: true, force: true });
    expect((await ws.call('POST', '/npm/cancel', { name: NAME })).body).toEqual({
      cancelled: 'upgrade',
    });
    expect(files(ws.root)).toEqual(before);
    expect(installedVersion(ws)).toBe('1.0.0');
    expect(
      realpathSync(path.join(ws.root, 'design-systems', NAME, 'node_modules', PACKAGE)),
    ).toContain('@acme+design-system@1.0.0');
    expectNoToken(ws);
  });
});
