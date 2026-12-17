import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type AcmeRepo,
  type GitServer,
  gitServerAvailable,
  gitTestEnv,
  makeAcmeRepo,
  startGitServer,
} from '@screen-builder/adapter-generic/git-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDesignSystem } from './check.ts';
import { fetchGitSources } from './fetch.ts';
import { REPO_ROOT, resolveSource } from './sources.ts';

const login = { user: 'ann', password: 'pw-for-fetch-tests' };
const noInstall = async () => ({ ok: true, lines: [] });

describe.skipIf(!gitServerAvailable)('fetch, and a git source whose clone is missing', () => {
  let repo: AcmeRepo;
  let server: GitServer;
  let work: string;
  let env: Record<string, string>;

  beforeAll(async () => {
    repo = makeAcmeRepo();
    server = await startGitServer({ root: repo.root, users: { [login.user]: login.password } });
    work = mkdtempSync(path.join(tmpdir(), 'cli-fetch-'));
    env = gitTestEnv(login, path.join(work, 'home'));
  });
  afterAll(async () => {
    await server.close();
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  /** A repository root with `design-systems/hub` (a git source at v1.0.0) and `design-systems/plain` (a folder). */
  function checkout(name: string, commit = repo.commits['v1.0.0']) {
    const root = path.join(work, name);
    const acme = JSON.parse(
      readFileSync(path.join(REPO_ROOT, 'design-systems/acme/design-system.json'), 'utf8'),
    );
    for (const [ds, source] of [
      ['hub', { kind: 'git', url: server.repo('acme'), ref: 'v1.0.0', commit }],
      ['plain', { kind: 'folder', path: '../../somewhere' }],
    ] as const) {
      mkdirSync(path.join(root, 'design-systems', ds), { recursive: true });
      writeFileSync(
        path.join(root, 'design-systems', ds, 'design-system.json'),
        JSON.stringify({ ...acme, source }),
      );
    }
    return root;
  }

  it('says to run `pnpm cli fetch` instead of failing obscurely when the clone is missing', async () => {
    const root = checkout('missing');
    const resolved = await resolveSource('hub', root);
    expect(resolved).toMatchObject({ ok: false });
    expect(resolved.ok ? '' : resolved.error).toContain(
      'is missing: run `pnpm cli fetch --ds hub`',
    );

    const checked = await checkDesignSystem(root, 'hub', path.join(root, 'catalogs'));
    expect(checked.ok && checked.value.failed).toBe(true);
    const text = JSON.stringify(checked.ok ? checked.value.results : checked.error);
    expect(text).toContain('pnpm cli fetch --ds hub');
  });

  it('clones at the recorded commit, then leaves a clone that is already there alone', async () => {
    const root = checkout('fresh');
    const first = await fetchGitSources(root, { env, install: noInstall });
    expect(first).toEqual({
      ok: true,
      value: [expect.objectContaining({ name: 'hub', status: 'cloned' })],
    });
    expect(existsSync(path.join(root, '.screen-builder/sources/hub/dist/index.js'))).toBe(true);
    const again = await fetchGitSources(root, { env, install: noInstall });
    expect(again).toEqual({
      ok: true,
      value: [expect.objectContaining({ name: 'hub', status: 'present' })],
    });
    // the generated files can be written now that the library is there
    const resolved = await resolveSource('hub', root);
    expect(resolved.ok, resolved.ok ? '' : resolved.error).toBe(true);
  });

  it('refuses a tag that moved since the commit was recorded', async () => {
    const root = checkout('moved', repo.commits['v1.1.0']);
    const fetched = await fetchGitSources(root, { env, install: noInstall });
    expect(fetched.ok && fetched.value[0]).toMatchObject({ status: 'failed' });
    expect(fetched.ok && fetched.value[0]?.message).toContain('now points at');
    expect(existsSync(path.join(root, '.screen-builder/sources/hub'))).toBe(false);
  });

  it('reports the classified reason when access is lost, without credentials', async () => {
    const root = checkout('refused');
    server.setUsers({});
    try {
      const fetched = await fetchGitSources(root, { env, install: noInstall });
      expect(fetched.ok && fetched.value[0]?.status).toBe('failed');
      const message = JSON.stringify(fetched);
      expect(message).toContain('Sign in again');
      expect(message).not.toContain(login.password);
    } finally {
      server.setUsers({ [login.user]: login.password });
    }
  });

  it('only touches the design system asked for, and says when it is not a git source', async () => {
    const root = checkout('ds');
    expect(await fetchGitSources(root, { ds: 'plain', env })).toEqual({
      ok: false,
      error: 'plain is not a git source: there is nothing to fetch.',
    });
    expect(await fetchGitSources(root, { ds: 'nope', env })).toMatchObject({ ok: false });
    const all = await fetchGitSources(root, { env, install: noInstall });
    expect(all.ok && all.value.map((outcome) => outcome.name)).toEqual(['hub']);
  });
});
