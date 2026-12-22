import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import type { PnpmRunner } from '@screen-builder/adapter-generic/npm';
import type { DesignSystemFile } from '@screen-builder/catalog';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  DiffResponse,
  NpmCancelResponse,
  NpmInstallResponse,
  NpmVersionsResponse,
  SaveResponse,
} from '../src/design-systems-api.ts';
import { handleDesignSystems } from './design-systems-api.ts';
import { linkModules } from './draft-workspace.ts';
import type { Installer } from './install.ts';
import { makeRepo, type TempRepo } from './testing/repo.ts';

const REPO = path.resolve(import.meta.dirname, '../../..');
const LIBRARY = path.join(REPO, 'fixtures/acme-design-system');
const PACKAGE = '@acme/design-system';
const NAME = 'acme-npm';
const NOW = new Date('2026-12-17T12:00:00.000Z');

/** Versions of the fake registry: 1.2.0 is 3 hours old, so too new for pnpm's default of one day. */
const PUBLISHED: Record<string, string> = {
  '1.0.0': '2026-11-01T00:00:00.000Z',
  '1.1.0': '2026-12-10T00:00:00.000Z',
  '1.2.0': '2026-12-17T09:00:00.000Z',
  '2.0.0-next.1': '2026-12-01T00:00:00.000Z',
};
const WORKSPACE =
  'packages:\n  - "design-systems/*"\nsavePrefix: ""\nallowBuilds:\n  esbuild: false\n';
const LOCKFILE = 'lockfileVersion: 9\nimporters:\n  .: {}\n';
const TOKEN = 'abcd1234secrettoken';

interface Fake {
  /** What `pnpm add` does next: install, or fail with this stderr. */
  failAdd: string | undefined;
  /** What `pnpm view` answers instead of the versions. */
  view: { code: number; stdout: string } | undefined;
  /** Packages `pnpm add` warns about. */
  ignored: string[];
  readonly commands: string[][];
}

const roots: TempRepo[] = [];
afterEach(() => {
  for (const { root } of roots.splice(0))
    rmSync(path.dirname(root), { recursive: true, force: true });
});

/** A temporary repository with a workspace file and lockfile, and a fake pnpm that works the way pnpm 11 does on disk. */
function repo(): {
  r: TempRepo;
  fake: Fake;
  call: (method: string, url: string, body?: unknown) => ReturnType<typeof handleDesignSystems>;
} {
  const installer: Installer = async ({ root, packageName }) => {
    const name = packageName.replace(/^.*design-system-/, '');
    const dir = path.join(root, 'design-systems', name);
    linkModules(dir, PACKAGE, path.join(dir, 'node_modules', PACKAGE));
    return { ok: true, lines: ['Done'] };
  };
  const base = makeRepo({ installer });
  roots.push(base);
  const { root } = base;
  writeFileSync(path.join(root, 'pnpm-workspace.yaml'), WORKSPACE);
  writeFileSync(path.join(root, 'pnpm-lock.yaml'), LOCKFILE);
  writeFileSync(path.join(root, 'package.json'), '{"name":"root","private":true}');
  const fake: Fake = { failAdd: undefined, view: undefined, ignored: [], commands: [] };

  /** Puts the library into pnpm's store layout and links it from the design system's folder. */
  const installVersion = (dir: string, version: string) => {
    const store = path.join(
      root,
      'node_modules/.pnpm',
      `@acme+design-system@${version}`,
      'node_modules',
    );
    const library = path.join(store, PACKAGE);
    rmSync(library, { recursive: true, force: true });
    cpSync(LIBRARY, library, {
      recursive: true,
      filter: (source) => !source.includes('node_modules'),
    });
    symlinkSync(path.join(LIBRARY, 'node_modules'), path.join(library, 'node_modules'));
    const manifest = JSON.parse(readFileSync(path.join(library, 'package.json'), 'utf8'));
    writeFileSync(path.join(library, 'package.json'), JSON.stringify({ ...manifest, version }));
    const link = path.join(dir, 'node_modules', PACKAGE);
    rmSync(link, { recursive: true, force: true });
    mkdirSync(path.dirname(link), { recursive: true });
    symlinkSync(library, link, 'dir');
  };

  const runner: PnpmRunner = async (args, { cwd }) => {
    fake.commands.push([...args]);
    if (args[0] === 'config') return { code: 0, stdout: 'undefined\n', stderr: '' };
    if (args[0] === 'view') {
      const answer = fake.view;
      if (answer) return { code: answer.code, stdout: answer.stdout, stderr: '' };
      return {
        code: 0,
        stdout: JSON.stringify({
          time: PUBLISHED,
          versions: Object.keys(PUBLISHED),
          'dist-tags': { latest: '1.2.0' },
        }),
        stderr: '',
      };
    }
    if (args[0] === 'install') {
      // Relinks what the saved package.json says
      const filter = args[args.indexOf('--filter') + 1] ?? '';
      const name = filter.replace(/^.*design-system-/, '');
      const dir = path.join(root, 'design-systems', name);
      const manifest = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
      installVersion(dir, manifest.dependencies[PACKAGE]);
      return { code: 0, stdout: 'Done', stderr: '' };
    }
    if (fake.failAdd) return { code: 1, stdout: '', stderr: fake.failAdd };
    const version = args[1]?.replace(/^.*@/, '') ?? '';
    const manifestFile = path.join(cwd, 'package.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    writeFileSync(
      manifestFile,
      JSON.stringify({
        ...manifest,
        dependencies: { ...manifest.dependencies, [PACKAGE]: version },
      }),
    );
    installVersion(cwd, version);
    writeFileSync(
      path.join(root, 'pnpm-lock.yaml'),
      `${LOCKFILE}  ${path.basename(cwd)}: ${version}\n`,
    );
    if (fake.ignored.length > 0) {
      writeFileSync(
        path.join(root, 'pnpm-workspace.yaml'),
        `${WORKSPACE}${fake.ignored.map((name) => `  ${name}: set this to true or false\n`).join('')}`,
      );
      return {
        code: 0,
        stdout: `╭ Warning ╮\n│ Ignored build scripts: ${fake.ignored.map((name) => `${name}@1.0.0`).join(', ')}. │\n│ Run "pnpm approve-builds" to pick │\n╰──╯`,
        stderr: '',
      };
    }
    return { code: 0, stdout: `+ ${PACKAGE} ${version}`, stderr: '' };
  };
  const made: TempRepo = { ...base, env: { ...base.env, npm: { runner, now: () => NOW } } };
  return {
    r: made,
    fake,
    call: (method, url, body) => handleDesignSystems(made.env, method, url, body),
  };
}

/** The acme description, with an npm source. */
function file(version: string): DesignSystemFile {
  const { listed: _listed, ...rest } = JSON.parse(
    readFileSync(path.join(REPO, 'design-systems/acme/design-system.json'), 'utf8'),
  ) as DesignSystemFile;
  return { ...rest, source: { kind: 'npm', package: PACKAGE, version } };
}

const text = (r: TempRepo, relative: string) => readFileSync(path.join(r.root, relative), 'utf8');
const folders = (r: TempRepo) => readdirSync(path.join(r.root, 'design-systems')).sort();

/** Everything an install may touch, to compare before and after. */
const state = (r: TempRepo) => ({
  lock: text(r, 'pnpm-lock.yaml'),
  workspace: text(r, 'pnpm-workspace.yaml'),
  folders: folders(r),
  catalogs: readdirSync(path.join(r.root, 'catalogs')),
});

describe('POST /npm/versions', () => {
  it('lists the versions newest first, with publish times and what is too new', async () => {
    const { call, fake } = repo();
    const response = await call('POST', '/npm/versions', { package: PACKAGE });
    expect(response.status).toBe(200);
    const body = response.body as NpmVersionsResponse;
    expect(body.versions.map(({ version, tooNew }) => [version, tooNew])).toEqual([
      ['1.2.0', true],
      ['1.1.0', false],
      ['1.0.0', false],
    ]);
    expect(body).toMatchObject({
      package: PACKAGE,
      latest: '1.2.0',
      hiddenPrereleases: 1,
      minimumReleaseAgeMinutes: 1440,
      minimumReleaseAge: '1 day',
    });
    expect(body.versions[0]?.published).toBe('2026-12-17T09:00:00.000Z');
    expect(fake.commands.some((args) => args[0] === 'view' && args[1] === PACKAGE)).toBe(true);
    const withNext = await call('POST', '/npm/versions', { package: PACKAGE, prereleases: true });
    expect((withNext.body as NpmVersionsResponse).versions[0]?.version).toBe('2.0.0-next.1');
  });

  it.each([
    [
      'a missing package',
      '{"error":{"code":"ERR_PNPM_FETCH_404","message":"GET https://registry.npmjs.org/x: Not Found - 404"}}',
      'npm_not_found',
    ],
    [
      'a registry that wants a login',
      `{"error":{"code":"ERR_PNPM_FETCH_401","message":"GET https://npm.acme.example/@acme%2Fdesign-system: Unauthorized - 401 _authToken=${TOKEN}"}}`,
      'npm_unauthorized',
    ],
    [
      'a registry that is down',
      '{"error":{"code":"ERR_PNPM_META_FETCH_FAIL","message":"GET http://127.0.0.1:1/x: fetch failed"}}',
      'npm_network',
    ],
  ])(
    'answers 422 with the reason for %s, and never repeats a token',
    async (_label, stdout, code) => {
      const { call, fake } = repo();
      fake.view = { code: 1, stdout };
      const response = await call('POST', '/npm/versions', { package: PACKAGE });
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({ code });
      expect(JSON.stringify(response.body)).not.toContain(TOKEN);
      if (code === 'npm_unauthorized') {
        expect(JSON.stringify(response.body)).toContain(
          'npm login --registry https://npm.acme.example',
        );
      }
    },
  );

  it('refuses names that are not packages before pnpm runs, and unknown fields', async () => {
    const { call, fake } = repo();
    expect(
      await call('POST', '/npm/versions', { package: '--registry=http://evil' }),
    ).toMatchObject({
      status: 422,
      body: { code: 'npm_invalid' },
    });
    expect(await call('POST', '/npm/versions', { package: PACKAGE, extra: 1 })).toMatchObject({
      status: 422,
      body: { code: 'invalid_body' },
    });
    expect(await call('POST', '/npm/versions', undefined)).toMatchObject({ status: 400 });
    expect(await call('GET', '/npm/versions')).toMatchObject({ status: 404 });
    expect(fake.commands).toEqual([]);
  });
});

describe('POST /npm/install', () => {
  it('installs the exact version into a draft folder and answers as link does', async () => {
    const { r, call, fake } = repo();
    fake.ignored = ['core-js'];
    const response = await call('POST', '/npm/install', {
      name: NAME,
      package: PACKAGE,
      version: '1.1.0',
    });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const body = response.body as NpmInstallResponse;
    expect(body).toMatchObject({
      packageName: PACKAGE,
      version: '1.1.0',
      catalogVersion: '1.1.0',
      sourcePath: `node_modules/${PACKAGE}`,
      npm: { package: PACKAGE, version: '1.1.0' },
      ignoredBuilds: ['core-js'],
      upgrade: false,
      hasStorybook: false,
      exportKeys: ['.', './styles.css'],
    });
    expect(body.install.ok).toBe(true);
    expect(body.typesEntry).toBeDefined();
    expect(body.peers).toEqual(expect.any(Array));
    expect(fake.commands.find((args) => args[0] === 'add')).toEqual([
      'add',
      `${PACKAGE}@1.1.0`,
      '--config.strict-dep-builds=false',
    ]);
    const manifest = JSON.parse(text(r, `design-systems/${NAME}/package.json`));
    expect(manifest.name).toBe(`@screen-builder/design-system-${NAME}`);
    expect(manifest.dependencies[PACKAGE]).toBe('1.1.0');
    // The team's policy file is as they wrote it
    expect(text(r, 'pnpm-workspace.yaml')).toBe(WORKSPACE);
    // Nothing is a design system yet
    expect(existsSync(path.join(r.root, 'design-systems', NAME, 'design-system.json'))).toBe(false);
    expect(((await call('GET', '')).body as unknown[]).length).toBe(0);
  });

  it('refuses a version younger than the minimum release age and changes nothing', async () => {
    const { r, call, fake } = repo();
    const before = state(r);
    const response = await call('POST', '/npm/install', {
      name: NAME,
      package: PACKAGE,
      version: '1.2.0',
    });
    expect(response).toMatchObject({ status: 422, body: { code: 'npm_too_new' } });
    expect(JSON.stringify(response.body)).toContain('too new');
    expect(state(r)).toEqual(before);
    expect(fake.commands.some((args) => args[0] === 'add')).toBe(false);
  });

  it('refuses unknown versions, ranges, bad names and names that are taken', async () => {
    const { r, call } = repo();
    expect(
      await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '9.9.9' }),
    ).toMatchObject({
      status: 422,
      body: { code: 'npm_unknown_version' },
    });
    expect(
      await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '^1.0.0' }),
    ).toMatchObject({
      status: 422,
      body: { code: 'npm_invalid' },
    });
    expect(
      await call('POST', '/npm/install', { name: 'npm', package: PACKAGE, version: '1.0.0' }),
    ).toMatchObject({
      status: 400,
      body: { code: 'invalid_name' },
    });
    mkdirSync(path.join(r.root, 'design-systems/mine'));
    expect(
      await call('POST', '/npm/install', { name: 'mine', package: PACKAGE, version: '1.0.0' }),
    ).toMatchObject({
      status: 409,
      body: { code: 'name_taken' },
    });
    expect(folders(r)).toEqual(['mine']);
  });

  it.each([
    [
      'a missing package',
      '[ERR_PNPM_FETCH_404] GET https://registry.npmjs.org/x: Not Found - 404',
      'npm_not_found',
    ],
    [
      'a login that is refused',
      `[ERR_PNPM_FETCH_401] GET https://npm.acme.example/x: Unauthorized - 401\n\nThese authorization settings were found:\n//npm.acme.example/:_authToken=${TOKEN.slice(0, 4)}[hidden]\nAuthorization: Bearer ${TOKEN}`,
      'npm_unauthorized',
    ],
    [
      'no network',
      '[ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:1/x: fetch failed',
      'npm_network',
    ],
  ])(
    'after %s, removes the draft, restores the lockfile, and shows no token',
    async (_label, stderr, code) => {
      const { r, call, fake } = repo();
      fake.ignored = ['core-js'];
      const before = state(r);
      fake.failAdd = stderr;
      const response = await call('POST', '/npm/install', {
        name: NAME,
        package: PACKAGE,
        version: '1.1.0',
      });
      expect(response).toMatchObject({ status: 422, body: { code, install: { ok: false } } });
      expect(JSON.stringify(response.body)).not.toMatch(
        new RegExp(`${TOKEN.slice(0, 4)}|_authToken|Bearer`),
      );
      expect(state(r)).toEqual(before);
      expect(existsSync(path.join(r.root, '.screen-builder/snapshots', NAME))).toBe(false);
    },
  );

  it('starts again from a clean repository when a draft is installed over', async () => {
    const { r, call } = repo();
    await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '1.0.0' });
    const again = await call('POST', '/npm/install', {
      name: NAME,
      package: PACKAGE,
      version: '1.1.0',
    });
    expect(again.status).toBe(200);
    expect(JSON.parse(text(r, `design-systems/${NAME}/package.json`)).dependencies[PACKAGE]).toBe(
      '1.1.0',
    );
  });
});

describe('POST /npm/cancel', () => {
  it('deletes the draft and puts the lockfile and the workspace file back', async () => {
    const { r, call, fake } = repo();
    fake.ignored = ['core-js'];
    const before = state(r);
    await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '1.1.0' });
    expect(state(r).lock).not.toBe(before.lock);
    const response = await call('POST', '/npm/cancel', { name: NAME });
    expect(response).toEqual({
      status: 200,
      body: { cancelled: 'draft' } satisfies NpmCancelResponse,
    });
    expect(state(r)).toEqual(before);
    expect(existsSync(path.join(r.root, '.screen-builder/snapshots', NAME))).toBe(false);
  });

  it('does nothing for a design system that is saved, and refuses a bad name', async () => {
    const { r, call } = repo();
    await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '1.0.0' });
    expect((await call('PUT', `/${NAME}`, { file: file('1.0.0') })).status).toBe(200);
    expect(await call('POST', '/npm/cancel', { name: NAME })).toEqual({
      status: 200,
      body: { cancelled: 'nothing' },
    });
    expect(folders(r)).toEqual([NAME]);
    expect(await call('POST', '/npm/cancel', { name: '../..' })).toMatchObject({ status: 400 });
  }, 120_000);
});

describe('POST /<name>/frame', () => {
  it('starts frame.tsx in the draft folder, never replaces one, and a cancel deletes it', async () => {
    const { r, call } = repo();
    const body = { text: 'export function Frame() { return null; }\n' };
    expect(await call('POST', `/${NAME}/frame`, body)).toMatchObject({ status: 404 });
    await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '1.0.0' });
    const file = path.join(r.root, 'design-systems', NAME, 'frame.tsx');
    expect(await call('POST', `/${NAME}/frame`, body)).toEqual({
      status: 200,
      body: { file, created: true },
    });
    expect(readFileSync(file, 'utf8')).toBe(body.text);
    // The person's own edits are not overwritten
    writeFileSync(file, 'edited');
    expect(await call('POST', `/${NAME}/frame`, body)).toEqual({
      status: 200,
      body: { file, created: false },
    });
    expect(readFileSync(file, 'utf8')).toBe('edited');
    await call('POST', '/npm/cancel', { name: NAME });
    expect(existsSync(file)).toBe(false);
    expect(await call('POST', '/..%2Fx/frame', body)).toMatchObject({ status: 400 });
    expect(await call('POST', `/${NAME}/frame`, { text: '' })).toMatchObject({ status: 422 });
  });
});

describe('adding and upgrading an npm design system', () => {
  async function add(call: ReturnType<typeof repo>['call'], version = '1.0.0') {
    const installed = await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version });
    expect(installed.status, JSON.stringify(installed.body)).toBe(200);
    const draft = await call('POST', '/draft', { name: NAME, file: file(version) });
    expect(draft.status, JSON.stringify(draft.body)).toBe(200);
    const checked = await call('POST', '/check', { name: NAME, file: file(version) });
    expect(checked.status, JSON.stringify(checked.body)).toBe(200);
    const saved = await call('PUT', `/${NAME}`, { file: file(version) });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    return {
      draft: draft.body as { catalog: { designSystem: { version: string; source: string } } },
      saved: saved.body as SaveResponse,
    };
  }

  it('drafts, checks and saves the installed package, pinned to its version', async () => {
    const { r, call } = repo();
    const { draft, saved } = await add(call);
    expect(draft.catalog.designSystem).toMatchObject({
      version: '1.0.0',
      source: `npm:${PACKAGE}`,
    });
    expect(saved.catalogId).toBe(`${NAME}@1.0.0`);
    expect(saved.failed, JSON.stringify(saved.results.filter((x) => x.status === 'fail'))).toBe(
      false,
    );
    const written = JSON.parse(text(r, `design-systems/${NAME}/design-system.json`));
    expect(written.source).toEqual({ kind: 'npm', package: PACKAGE, version: '1.0.0' });
    expect(JSON.parse(text(r, `design-systems/${NAME}/package.json`)).dependencies[PACKAGE]).toBe(
      '1.0.0',
    );
    // Saved: nothing waits to be cancelled
    expect(existsSync(path.join(r.root, '.screen-builder/snapshots', NAME))).toBe(false);
    const [item] = (await call('GET', '')).body as Record<string, unknown>[];
    expect(item).toMatchObject({
      name: NAME,
      status: 'current',
      installedVersion: '1.0.0',
      catalogVersion: '1.0.0',
      source: { kind: 'npm', package: PACKAGE, version: '1.0.0' },
    });
  }, 120_000);

  it('upgrades in place: the diff shows it, saving accepts it', async () => {
    const { r, call } = repo();
    await add(call);
    const upgraded = await call('POST', '/npm/install', {
      name: NAME,
      package: PACKAGE,
      version: '1.1.0',
    });
    expect(upgraded.body).toMatchObject({
      upgrade: true,
      previousVersion: '1.0.0',
      version: '1.1.0',
    });
    // The saved file still says 1.0.0 until it is written; the list shows the library changed
    expect(JSON.parse(text(r, `design-systems/${NAME}/design-system.json`)).source.version).toBe(
      '1.0.0',
    );
    expect(((await call('GET', '')).body as { status: string }[])[0]?.status).toBe('changed');

    const diff = await call('POST', `/${NAME}/diff`, { file: file('1.1.0') });
    expect(diff.status, JSON.stringify(diff.body)).toBe(200);
    expect(diff.body).toMatchObject({ before: `${NAME}@1.0.0`, after: `${NAME}@1.1.0` });
    expect((diff.body as DiffResponse).report.broken).toEqual([]);

    // A file that doesn't say what is installed is refused, so the file can't disagree with node_modules
    const stale = await call('PUT', `/${NAME}`, { file: file('1.0.0') });
    expect(stale).toMatchObject({ status: 422, body: { code: 'invalid_file' } });

    const saved = await call('PUT', `/${NAME}`, { file: file('1.1.0') });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect((saved.body as SaveResponse).catalogId).toBe(`${NAME}@1.1.0`);
    expect(readdirSync(path.join(r.root, 'catalogs')).sort()).toEqual([
      `${NAME}@1.0.0`,
      `${NAME}@1.1.0`,
    ]);
    expect(JSON.parse(text(r, `design-systems/${NAME}/package.json`)).dependencies[PACKAGE]).toBe(
      '1.1.0',
    );
    expect(existsSync(path.join(r.root, '.screen-builder/snapshots', NAME))).toBe(false);
  }, 180_000);

  it('cancels an upgrade: the saved version is installed again and every file is as it was', async () => {
    const { r, call } = repo();
    await add(call);
    const before = state(r);
    const manifest = text(r, `design-systems/${NAME}/package.json`);
    await call('POST', '/npm/install', { name: NAME, package: PACKAGE, version: '1.1.0' });
    expect(state(r).lock).not.toBe(before.lock);
    expect(await call('POST', '/npm/cancel', { name: NAME })).toEqual({
      status: 200,
      body: { cancelled: 'upgrade' },
    });
    expect(state(r)).toEqual(before);
    expect(text(r, `design-systems/${NAME}/package.json`)).toBe(manifest);
    expect(
      JSON.parse(text(r, `design-systems/${NAME}/node_modules/${PACKAGE}/package.json`)).version,
    ).toBe('1.0.0');
    expect(((await call('GET', '')).body as { status: string }[])[0]?.status).toBe('current');
  }, 180_000);

  it('leaves the saved design system as it was when an upgrade fails', async () => {
    const { r, call, fake } = repo();
    await add(call);
    const before = state(r);
    fake.failAdd = '[ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:1/x: fetch failed';
    const failed = await call('POST', '/npm/install', {
      name: NAME,
      package: PACKAGE,
      version: '1.1.0',
    });
    expect(failed).toMatchObject({ status: 422, body: { code: 'npm_network' } });
    expect(state(r)).toEqual(before);
    expect(
      JSON.parse(text(r, `design-systems/${NAME}/node_modules/${PACKAGE}/package.json`)).version,
    ).toBe('1.0.0');
  }, 180_000);
});
