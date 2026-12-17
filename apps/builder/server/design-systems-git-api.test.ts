import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  cloneFolder,
  libraryFolder,
  libraryPackage,
  stagedCloneFolder,
} from '@screen-builder/adapter-generic';
import { linkReactModules, readCloneCommit } from '@screen-builder/adapter-generic/git';
import {
  type AcmeRepo,
  type GitServer,
  gitServerAvailable,
  gitTestEnv,
  makeAcmeRepo,
  startGitServer,
} from '@screen-builder/adapter-generic/git-server';
import type { DesignSystemFile } from '@screen-builder/catalog';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DiffResponse, GitCloneResponse, SaveResponse } from '../src/design-systems-api.ts';
import { type DesignSystemsEnv, handleDesignSystems } from './design-systems-api.ts';
import { linkModules } from './draft-workspace.ts';
import type { Installer } from './install.ts';
import { makeRepo, type TempRepo } from './testing/repo.ts';

const REPO = path.resolve(import.meta.dirname, '../../..');
const login = { user: 'designer', password: `pw-${randomUUID()}` };
const NAME = 'hub';

describe.skipIf(!gitServerAvailable)('the git routes of /api/design-systems (ADR 36)', () => {
  let acme: AcmeRepo;
  let server: GitServer;
  let work: string;
  const repos: TempRepo[] = [];
  const allowed: string[] = [];

  beforeAll(async () => {
    acme = makeAcmeRepo();
    server = await startGitServer({ root: acme.root, users: { [login.user]: login.password } });
    work = mkdtempSync(path.join(tmpdir(), 'git-api-'));
  });
  afterAll(async () => {
    await server.close();
    acme.cleanup();
    rmSync(work, { recursive: true, force: true });
    for (const { root } of repos) rmSync(path.dirname(root), { recursive: true, force: true });
  });

  /** An installer that links the clone as pnpm's `link:` would, without running pnpm. */
  const installer: Installer = async ({ root, packageName }) => {
    const dir = path.join(root, 'design-systems', packageName.replace(/^.*design-system-/, ''));
    const saved = JSON.parse(readFileSync(path.join(dir, 'design-system.json'), 'utf8'));
    linkModules(dir, libraryPackage(dir, saved), libraryFolder(dir, saved));
    return { ok: true, lines: ['Done'] };
  };

  function repo(): TempRepo {
    const made = makeRepo({ installer });
    repos.push(made);
    return with_(made, {
      git: { env: gitTestEnv(login, path.join(work, 'home')) },
      installClone: async (dir) => {
        linkReactModules(dir);
        return { ok: true, lines: [] };
      },
      allowFolder: (folder) => allowed.push(folder),
    });
  }

  /** The same temporary repository with other settings for the routes. */
  const with_ = (r: TempRepo, patch: Partial<DesignSystemsEnv>): TempRepo => ({
    ...r,
    env: { ...r.env, ...patch },
  });
  const call = (r: TempRepo, method: string, url: string, body?: unknown) =>
    handleDesignSystems(r.env, method, url, body);

  /** The acme description with a git source at a tag. */
  function file(tag: 'v1.0.0' | 'v1.1.0'): DesignSystemFile {
    const { listed: _listed, ...rest } = JSON.parse(
      readFileSync(path.join(REPO, 'design-systems/acme/design-system.json'), 'utf8'),
    ) as DesignSystemFile;
    return {
      ...rest,
      source: { kind: 'git', url: server.repo('acme'), ref: tag, commit: acme.commits[tag] },
    };
  }

  const clone = (r: TempRepo, tag: string, name = NAME) =>
    call(r, 'POST', '/git/clone', { name, url: server.repo('acme'), tag });

  /** Every file under a folder with its text, `.git` of clones included. */
  function snapshot(root: string): Record<string, string> {
    const entries = readdirSync(root, {
      recursive: true,
      withFileTypes: true,
    }) as import('node:fs').Dirent[];
    return Object.fromEntries(
      entries
        .filter((entry) => entry.isFile() && !entry.parentPath.includes('node_modules'))
        .map((entry) => {
          const file = path.join(entry.parentPath, entry.name);
          return [path.relative(root, file), readFileSync(file, 'latin1')];
        }),
    );
  }

  /** Adds `hub` at a tag the way the wizard does: clone, then save the file. */
  async function add(r: TempRepo, tag: 'v1.0.0' | 'v1.1.0' = 'v1.0.0') {
    const cloned = await clone(r, tag);
    expect(cloned.status).toBe(200);
    const saved = await call(r, 'PUT', `/${NAME}`, { file: file(tag) });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    return saved.body as SaveResponse;
  }

  describe('POST /git/tags', () => {
    it('lists the tags, newest first', async () => {
      const r = repo();
      expect(await call(r, 'POST', '/git/tags', { url: server.repo('acme') })).toEqual({
        status: 200,
        body: { tags: ['v1.1.0', 'v1.0.0'] },
      });
    });

    it.each([
      ['no credentials', () => ({ url: server.repo('acme') }), undefined, 'git_no_credentials'],
      ['a wrong password', () => ({ url: server.repo('acme') }), 'not-it', 'git_refused'],
      [
        'an unknown repository',
        () => ({ url: server.repo('nope') }),
        login.password,
        'git_not_found',
      ],
    ])('answers 422 with the reason for %s', async (_label, body, password, code) => {
      const r = with_(repo(), {
        git: {
          env: gitTestEnv(
            password ? { user: login.user, password } : undefined,
            path.join(work, 'home'),
          ),
        },
      });
      const response = await call(r, 'POST', '/git/tags', body());
      expect(response.status).toBe(422);
      expect(response.body).toEqual({ code, message: expect.any(String) });
    });

    it('answers 422 network when the server is down', async () => {
      const r = repo();
      const response = await call(r, 'POST', '/git/tags', { url: 'http://127.0.0.1:1/acme.git' });
      expect(response).toMatchObject({ status: 422, body: { code: 'git_network' } });
    });

    it('refuses a URL with a user name or token before any git runs, without repeating it', async () => {
      const r = with_(repo(), { git: { env: { PATH: '' } } });
      for (const url of [
        `http://${login.user}:${login.password}@127.0.0.1:${server.port}/acme.git`,
        `https://${login.password}@github.com/acme/ui.git`,
      ]) {
        const response = await call(r, 'POST', '/git/tags', { url });
        expect(response.status).toBe(422);
        expect(response.body).toMatchObject({ code: 'git_invalid_url' });
        expect(JSON.stringify(response.body)).toContain('credential helper');
        expect(JSON.stringify(response.body)).not.toContain(login.password);
        expect(
          await call(r, 'POST', '/git/clone', { name: NAME, url, tag: 'v1.0.0' }),
        ).toMatchObject({
          status: 422,
          body: { code: 'git_invalid_url' },
        });
      }
    });
  });

  describe('POST /git/clone', () => {
    it('clones into .screen-builder/sources/<name>, answers as link does, and writes no design system', async () => {
      const r = repo();
      const response = await clone(r, 'v1.0.0');
      expect(response.status).toBe(200);
      const body = response.body as GitCloneResponse;
      const dir = path.join(r.root, 'design-systems', NAME);
      expect(body).toMatchObject({
        packageName: '@acme/design-system',
        version: '1.0.0',
        catalogVersion: `1.0.0-${acme.commits['v1.0.0'].slice(0, 8)}`,
        folder: cloneFolder(dir),
        sourcePath: '../../.screen-builder/sources/hub',
        commit: acme.commits['v1.0.0'],
        staged: false,
        git: { url: server.repo('acme'), ref: 'v1.0.0', commit: acme.commits['v1.0.0'] },
        exportKeys: ['.', './styles.css'],
      });
      expect(body.moduleFiles['@acme/design-system']).toBe(
        path.join(cloneFolder(dir), 'dist/index.js'),
      );
      expect(readCloneCommit(cloneFolder(dir))).toBe(acme.commits['v1.0.0']);
      expect(existsSync(dir)).toBe(false);
      expect(readdirSync(path.join(r.root, 'catalogs'))).toEqual([]);
      expect(allowed).toContain(cloneFolder(dir));
    });

    it('answers 422 with the reason, and leaves no clone behind', async () => {
      const r = repo();
      expect(await clone(r, 'v9.9.9')).toMatchObject({
        status: 422,
        body: { code: 'git_unknown_ref' },
      });
      expect(readdirSync(path.join(r.root, '.screen-builder/sources'))).toEqual([]);
      server.setUsers({});
      try {
        expect(await clone(r, 'v1.0.0')).toMatchObject({
          status: 422,
          body: { code: 'git_refused' },
        });
      } finally {
        server.setUsers({ [login.user]: login.password });
      }
    });

    it('refuses a bad name and a name that is taken', async () => {
      const r = repo();
      expect(await clone(r, 'v1.0.0', 'git')).toMatchObject({ status: 400 });
      await add(r);
      // a saved folder source can't be upgraded from a tag
      await call(r, 'PUT', '/plain', { file: r.file('plain') });
      expect(await clone(r, 'v1.0.0', 'plain')).toMatchObject({ status: 409 });
    }, 120_000);

    it('reports a failed dependency install, and drops a staged clone', async () => {
      const r = repo();
      await add(r);
      const broken = with_(r, {
        installClone: async () => ({ ok: false, lines: ['ERR_PNPM_FETCH_404'] }),
      });
      const response = await clone(broken, 'v1.1.0');
      expect(response).toMatchObject({ status: 422, body: { code: 'install_failed' } });
      expect(existsSync(stagedCloneFolder(path.join(r.root, 'design-systems', NAME)))).toBe(false);
    }, 120_000);
  });

  describe('adding, upgrading and losing access', () => {
    it('saves a git source like a folder: link dependency, catalog pinned to the commit, the list says git', async () => {
      const r = repo();
      const saved = await add(r);
      const dir = path.join(r.root, 'design-systems', NAME);
      expect(saved.catalogId).toBe(`hub@1.0.0-${acme.commits['v1.0.0'].slice(0, 8)}`);
      expect(saved.failed, JSON.stringify(saved.results.filter((x) => x.status === 'fail'))).toBe(
        false,
      );
      const written = JSON.parse(readFileSync(path.join(dir, 'design-system.json'), 'utf8'));
      expect(written.source).toEqual(file('v1.0.0').source);
      const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
      expect(pkg.dependencies['@acme/design-system']).toBe(
        'link:../../.screen-builder/sources/hub',
      );

      const [item] = (await call(r, 'GET', '')).body as Record<string, unknown>[];
      expect(item).toMatchObject({
        name: NAME,
        status: 'current',
        source: {
          kind: 'git',
          repository: `127.0.0.1:${server.port}/acme`,
          ref: 'v1.0.0',
          commit: acme.commits['v1.0.0'],
        },
      });
      const detail = (await call(r, 'GET', `/${NAME}`)).body as Record<string, unknown>;
      expect(detail).toMatchObject({
        libraryFolder: cloneFolder(dir),
        packageName: '@acme/design-system',
        status: 'current',
      });
    }, 180_000);

    it('upgrades through the diff: the new clone waits beside the old one until the file is written', async () => {
      const r = repo();
      await add(r, 'v1.0.0');
      const dir = path.join(r.root, 'design-systems', NAME);

      const staged = await clone(r, 'v1.1.0');
      expect(staged.status).toBe(200);
      expect(staged.body).toMatchObject({ staged: true, folder: stagedCloneFolder(dir) });
      // the saved design system still reads its own clone, and is current
      expect(readCloneCommit(cloneFolder(dir))).toBe(acme.commits['v1.0.0']);
      expect(((await call(r, 'GET', '')).body as { status: string }[])[0]?.status).toBe('current');

      const diff = await call(r, 'POST', `/${NAME}/diff`, { file: file('v1.1.0') });
      expect(diff.status, JSON.stringify(diff.body)).toBe(200);
      const report = diff.body as DiffResponse;
      expect(report.before).toBe(`hub@1.0.0-${acme.commits['v1.0.0'].slice(0, 8)}`);
      expect(report.after).toBe(`hub@1.1.0-${acme.commits['v1.1.0'].slice(0, 8)}`);
      expect(report.report.diff.changed.map((component) => component.name)).toEqual(['Badge']);
      expect(report.lines.join('\n')).toContain('brand');
      // still nothing written
      expect(readCloneCommit(cloneFolder(dir))).toBe(acme.commits['v1.0.0']);
      expect(readdirSync(path.join(r.root, 'catalogs'))).toHaveLength(1);

      const saved = await call(r, 'PUT', `/${NAME}`, { file: file('v1.1.0') });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect((saved.body as SaveResponse).catalogId).toBe(report.after);
      expect(readCloneCommit(cloneFolder(dir))).toBe(acme.commits['v1.1.0']);
      expect(existsSync(stagedCloneFolder(dir))).toBe(false);
      // the old catalog stays, for the screens pinned to it
      expect(readdirSync(path.join(r.root, 'catalogs')).sort()).toEqual(
        [report.before, report.after].sort(),
      );
    }, 240_000);

    it('keeps the clone, the catalog and the screens when access is revoked, and says why', async () => {
      const r = repo();
      await add(r);
      const before = snapshot(r.root);

      server.setUsers({});
      try {
        const tags = await call(r, 'POST', '/git/tags', { url: server.repo('acme') });
        expect(tags).toMatchObject({ status: 422, body: { code: 'git_refused' } });
        const cloned = await clone(r, 'v1.1.0');
        expect(cloned).toMatchObject({ status: 422, body: { code: 'git_refused' } });
        expect((cloned.body as { message: string }).message).toContain('credential helper');
      } finally {
        server.setUsers({ [login.user]: login.password });
      }

      expect(snapshot(r.root)).toEqual(before);
      const [item] = (await call(r, 'GET', '')).body as { status: string }[];
      expect(item?.status).toBe('current');
      expect((await call(r, 'GET', `/${NAME}`)).status).toBe(200);
      // and the draft and check routes still work from the clone that is there
      expect((await call(r, 'POST', '/check', { name: NAME, file: file('v1.0.0') })).status).toBe(
        200,
      );
    }, 240_000);

    it('says to run `pnpm cli fetch` when the clone is missing, in the list, the detail and the checks', async () => {
      const r = repo();
      await add(r);
      rmSync(path.join(r.root, '.screen-builder'), { recursive: true, force: true });
      const [item] = (await call(r, 'GET', '')).body as { status: string; message: string }[];
      expect(item?.status).toBe('error');
      expect(item?.message).toContain('run `pnpm cli fetch --ds hub`');
      const detail = await call(r, 'GET', `/${NAME}`);
      expect(detail.status).toBe(200);
      expect((detail.body as { message: string }).message).toContain('pnpm cli fetch --ds hub');
      const draft = await call(r, 'POST', '/check', { name: NAME, file: file('v1.0.0') });
      expect(draft.status).toBe(422);
      expect(JSON.stringify(draft.body)).toContain('pnpm cli fetch --ds hub');
    }, 180_000);

    it('never lets the password into a file or a response', async () => {
      const r = repo();
      const outcomes = [
        await call(r, 'POST', '/git/tags', { url: server.repo('acme') }),
        await clone(r, 'v1.0.0'),
        await call(r, 'PUT', `/${NAME}`, { file: file('v1.0.0') }),
        await clone(r, 'v1.1.0'),
        await call(r, 'GET', ''),
        await call(r, 'GET', `/${NAME}`),
      ];
      expect(JSON.stringify(outcomes)).not.toContain(login.password);
      const contents = snapshot(path.dirname(r.root));
      for (const [name, text] of Object.entries(contents)) {
        expect(text, name).not.toContain(login.password);
        expect(text, name).not.toContain(
          Buffer.from(`${login.user}:${login.password}`).toString('base64'),
        );
      }
      expect(server.log.join('\n')).not.toContain(login.password);
      mkdirSync(work, { recursive: true });
    }, 240_000);
  });
});
