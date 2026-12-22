import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { scrubOutputLines } from './git-url.ts';
import {
  acceptNpmInstall,
  cancelNpmInstall,
  classifyNpmError,
  installNpmPackage,
  listNpmVersions,
  type NpmFailureReason,
  type PnpmResult,
  type PnpmRunner,
  parseIgnoredBuilds,
  readMinimumReleaseAge,
  readPeers,
} from './npm.ts';

/*
 * Real pnpm 11.11.0 output, captured on 2026-12-17 with `pnpm view` and `pnpm add` against the public
 * registry and against tiny local HTTP servers that answered 401, 403 and 500 (a registry that is down
 * is a port nobody listens on). Only the paths differ.
 */
const VIEW_404 = `{
  "error": {
    "code": "ERR_PNPM_FETCH_404",
    "message": "GET https://registry.npmjs.org/nonexistent-pkg-zzqx-123: Not Found - 404"
  }
}`;
const VIEW_401 = `{
  "error": {
    "code": "ERR_PNPM_FETCH_401",
    "message": "GET http://127.0.0.1:48401/@acme%2Fui: Unauthorized - 401"
  }
}`;
const VIEW_403 = `{
  "error": {
    "code": "ERR_PNPM_FETCH_403",
    "message": "GET http://127.0.0.1:48403/@acme%2Fui: Forbidden - 403"
  }
}`;
const VIEW_500 = `{
  "error": {
    "code": "ERR_PNPM_FETCH_500",
    "message": "GET http://127.0.0.1:48500/@acme%2Fui: Internal Server Error - 500"
  }
}`;
const VIEW_DOWN = `{
  "error": {
    "code": "ERR_PNPM_META_FETCH_FAIL",
    "message": "GET http://127.0.0.1:1/@acme%2Fui: fetch failed"
  }
}`;
const ADD_404 = `✓ Lockfile passes supply-chain policies (verified 38s ago)
../..                                    | Progress: resolved 1, reused 0, downloaded 0, added 0
[ERR_PNPM_FETCH_404] GET https://registry.npmjs.org/zzqx-nonexistent-pkg-123: Not Found - 404

This error happened while installing a direct dependency of /repo/design-systems/probe

zzqx-nonexistent-pkg-123 is not in the npm registry, or you have no permission to fetch it.

No authorization header was set for the request.`;
const ADD_NO_VERSION = `[ERR_PNPM_NO_MATCHING_VERSION] No matching version found for clsx@9.9.9 while fetching it from https://registry.npmjs.org/

This error happened while installing a direct dependency of /repo/design-systems/probe

The latest release of clsx is "2.1.1".`;
const ADD_DOWN = `[ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:1/clsx: fetch failed

This error happened while installing a direct dependency of /repo/design-systems/probe`;
const ADD_401 = `[ERR_PNPM_FETCH_401] GET http://127.0.0.1:48401/core-js: Unauthorized - 401

This error happened while installing a direct dependency of /repo/design-systems/probe

No authorization header was set for the request.

These authorization settings were found:
@jsr:registry=https://npm.jsr.io/`;
// pnpm prints the first four characters of a token it found in .npmrc (reportAuthError in its source:
// `${value.substring(0, 4)}[hidden]`). The message below is that code's output for an invented token.
const ADD_401_WITH_TOKEN = `[ERR_PNPM_FETCH_401] GET https://npm.acme.example/@acme%2Fui: Unauthorized - 401

These authorization settings were found:
@acme:registry=https://npm.acme.example/
//npm.acme.example/:_authToken=abcd[hidden]`;
// From pnpm's `failOnImmature` (a dependency whose only matching version is younger than the cutoff)
const ADD_TOO_NEW = `[ERR_PNPM_NO_MATURE_MATCHING_VERSION] 1 version does not meet the minimumReleaseAge constraint:
  @acme/tokens@1.4.0 was published 3 hours ago`;
const ADD_IGNORED_BUILDS = `../..                                    | Progress: resolved 1, reused 1, downloaded 0, added 1, done

dependencies:
+ core-js 3.38.1 (3.49.0 is available)

╭ Warning ─────────────────────────────────────────────────────────────────────╮
│                                                                              │
│   Ignored build scripts: core-js@3.38.1.                                     │
│   Run "pnpm approve-builds" to pick which dependencies should be allowed     │
│   to run scripts.                                                            │
│                                                                              │
╰──────────────────────────────────────────────────────────────────────────────╯
Done in 216ms using pnpm v11.11.0`;

// Captured on 2026-12-22 with pnpm 11.11.0 against the test registry (Verdaccio, testing/npm-registry.ts).
// The token is replaced: pnpm itself masks all but its first four characters.
const VERDACCIO_VIEW_401 = `{
  "error": {
    "code": "ERR_PNPM_FETCH_401",
    "message": "GET http://127.0.0.1:42035/@acme%2Fdesign-system: Unauthorized - 401"
  }
}`;
const VERDACCIO_ADD_NO_TOKEN = `[ERR_PNPM_FETCH_401] GET http://127.0.0.1:34521/@acme%2Fdesign-system: Unauthorized - 401

This error happened while installing a direct dependency of /repo/design-systems/acme

No authorization header was set for the request.

These authorization settings were found:
@jsr:registry=https://npm.jsr.io/
@acme:registry=http://127.0.0.1:34521/`;
/** A wrong token and a revoked one print the same. */
const VERDACCIO_ADD_REFUSED = `[ERR_PNPM_FETCH_401] GET http://127.0.0.1:34521/@acme%2Fdesign-system: Unauthorized - 401

This error happened while installing a direct dependency of /repo/design-systems/acme

An authorization header was used: Bearer abcd[hidden]

These authorization settings were found:
@jsr:registry=https://npm.jsr.io/
@acme:registry=http://127.0.0.1:34521/
//127.0.0.1:34521/:_authToken=abcd[hidden]`;
/** pnpm had the package's metadata cached, so only the download was refused. */
const VERDACCIO_ADD_TARBALL_401 = `[ERR_PNPM_FETCH_401] GET http://127.0.0.1:42035/@acme/design-system/-/design-system-1.1.0.tgz: Unauthorized - 401

This error happened while installing a direct dependency of /repo/design-systems/acme

An authorization header was used: Bearer abcd[hidden]`;
/** After losing access, adding any other package fails too: pnpm checks every entry of the lockfile again. */
const VERDACCIO_LOCKFILE_401 = `? Verifying lockfile against supply-chain policies (3 entries)...
✗ Lockfile failed supply-chain policy check (3 entries in 23ms)
[ERR_PNPM_FETCH_401] GET http://127.0.0.1:34521/@acme%2Fdesign-system: Unauthorized - 401

An authorization header was used: Bearer abcd[hidden]`;

describe('classifyNpmError', () => {
  it.each<[string, string, NpmFailureReason]>([
    ['view of a missing package', VIEW_404, 'not-found'],
    ['view answered 401', VIEW_401, 'unauthorized'],
    ['view answered 403', VIEW_403, 'unauthorized'],
    ['view answered 500', VIEW_500, 'network'],
    ['view with the registry down', VIEW_DOWN, 'network'],
    ['add of a missing package', ADD_404, 'not-found'],
    ['add of a version that does not exist', ADD_NO_VERSION, 'unknown-version'],
    ['add with the registry down', ADD_DOWN, 'network'],
    ['add answered 401', ADD_401, 'unauthorized'],
    ['add answered 401 with a token in .npmrc', ADD_401_WITH_TOKEN, 'unauthorized'],
    ['add of something too new', ADD_TOO_NEW, 'too-new'],
    ['Verdaccio: view without access', VERDACCIO_VIEW_401, 'unauthorized'],
    ['Verdaccio: add without a token', VERDACCIO_ADD_NO_TOKEN, 'unauthorized'],
    ['Verdaccio: add with a wrong or revoked token', VERDACCIO_ADD_REFUSED, 'unauthorized'],
    ['Verdaccio: a refused download', VERDACCIO_ADD_TARBALL_401, 'unauthorized'],
    ['Verdaccio: a refused lockfile check', VERDACCIO_LOCKFILE_401, 'unauthorized'],
    ['a timeout', 'partial output\npnpm timed out', 'network'],
    ['an unknown failure', 'ERR_PNPM_SOMETHING_NEW: this is new\nmore', 'other'],
  ])('%s', (_label, output, reason) => {
    expect(classifyNpmError(output, 1).reason).toBe(reason);
  });

  it('tells the person which registry to log in to, using the registry of the failing request', () => {
    expect(classifyNpmError(VIEW_401, 1).message).toBe(
      'The registry refused: log in with `npm login --registry http://127.0.0.1:48401` (or add your token for it to ~/.npmrc), then try again.',
    );
    expect(classifyNpmError(ADD_401_WITH_TOKEN, 1).message).toContain(
      '`npm login --registry https://npm.acme.example`',
    );
  });

  it('never shows a credential, even one pnpm printed or one in a URL', () => {
    const failure = classifyNpmError(ADD_401_WITH_TOKEN, 1);
    expect(failure.message).not.toContain('abcd');
    const other = classifyNpmError(
      'ERR_PNPM_SOMETHING https://deploy:s3cr3t@npm.acme.example/x _authToken=abcd[hidden]',
      1,
    );
    expect(other.reason).toBe('other');
    expect(other.message).not.toMatch(/s3cr3t|abcd/);
  });

  it.each([VERDACCIO_ADD_REFUSED, VERDACCIO_ADD_TARBALL_401, VERDACCIO_LOCKFILE_401])(
    'masks the start of a token that pnpm printed in the lines it shows',
    (output) => {
      const lines = scrubOutputLines(output);
      expect(lines.join('\n')).not.toContain('abcd');
      expect(lines).toContain('An authorization header was used: Bearer [removed]');
    },
  );

  it.each([
    ['its own registry', '@acme:registry', 'https://pkg.example/api/npm/team'],
    [
      'the default registry, for a scope without one',
      'registry',
      'https://pkg.example/api/npm/all',
    ],
  ])('names the whole address of a registry with a path: %s', async (_label, key, address) => {
    const runner: PnpmRunner = async (args) => {
      if (args[0] === 'config') {
        return { code: 0, stdout: args[2] === key ? `${address}/\n` : 'undefined\n', stderr: '' };
      }
      const message = `GET ${address}/@acme%2Fui: Unauthorized - 401`;
      return {
        code: 1,
        stdout: JSON.stringify({ error: { code: 'ERR_PNPM_FETCH_401', message } }),
        stderr: '',
      };
    };
    const listed = await listNpmVersions('/repo', '@acme/ui', { runner });
    expect(listed.ok ? '' : listed.error.message).toContain(`npm login --registry ${address}\``);
  });

  it('keeps the last line for a failure it does not know, with the exit code', () => {
    expect(classifyNpmError('one\ntwo line\n', 7).message).toBe('pnpm failed (exit 7): two line');
    expect(classifyNpmError('one', null).message).toBe('pnpm failed: one');
  });
});

describe('parseIgnoredBuilds', () => {
  it.each([
    [ADD_IGNORED_BUILDS, ['core-js']],
    [
      '╭ Warning ╮\n│ Ignored build scripts: @swc/core@1.7.0, esbuild@0.21.5, core-js@3.38.1, │\n│ sharp@0.33.5. │\n│ Run "pnpm approve-builds" to pick │\n╰──╯',
      ['@swc/core', 'core-js', 'esbuild', 'sharp'],
    ],
    [
      '[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: a@1.0.0\n\nRun "pnpm approve-builds"',
      ['a'],
    ],
    ['Done in 1s', []],
  ])('reads the packages from pnpm output', (output, names) => {
    expect(parseIgnoredBuilds(output)).toEqual(names);
  });
});

// ---------------------------------------------------------------------------------------------------------
// A fake pnpm and a temporary repository

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const WORKSPACE =
  'packages:\n  - "design-systems/*"\nsavePrefix: ""\nallowBuilds:\n  esbuild: false\n';
const LOCKFILE = 'lockfileVersion: 9\nimporters:\n  .: {}\n';

function makeRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'screen-builder-npm-'));
  roots.push(root);
  mkdirSync(path.join(root, 'design-systems'), { recursive: true });
  writeFileSync(path.join(root, 'pnpm-workspace.yaml'), WORKSPACE);
  writeFileSync(path.join(root, 'pnpm-lock.yaml'), LOCKFILE);
  writeFileSync(path.join(root, 'package.json'), '{"name":"root","private":true}');
  return root;
}

/** The registry's answer for `view`: 9.6.0 is old, 9.7.0 is 3 hours old (the clock is fixed at `NOW`). */
const NOW = new Date('2026-12-17T12:00:00.000Z');
const VIEW = {
  time: {
    '9.5.0': '2026-11-01T00:00:00.000Z',
    '9.6.0': '2026-12-10T08:00:00.000Z',
    '9.7.0': '2026-12-17T09:00:00.000Z',
    '10.0.0-next.1': '2026-12-01T00:00:00.000Z',
  },
  versions: ['9.5.0', '9.6.0', '9.7.0', '10.0.0-next.1'],
  'dist-tags': { latest: '9.7.0', next: '10.0.0-next.1' },
};

interface FakeOptions {
  /** What `add` does: `ok`, a failure (its output), or `ignored` (installs, and warns about a build script). */
  readonly add?: 'ok' | 'ignored' | { readonly fail: string };
  readonly view?: PnpmResult;
  readonly minimumReleaseAge?: string;
}

/** A pnpm that answers `view`, and `add` the way pnpm 11 changes the repository, without a network. */
function fakePnpm(root: string, options: FakeOptions = {}) {
  const calls: { args: readonly string[]; cwd: string }[] = [];
  const runner: PnpmRunner = async (args, { cwd }) => {
    calls.push({ args, cwd });
    const [command] = args;
    if (command === 'config')
      return { code: 0, stdout: options.minimumReleaseAge ?? 'undefined\n', stderr: '' };
    if (command === 'view') {
      return options.view ?? { code: 0, stdout: JSON.stringify(VIEW), stderr: '' };
    }
    if (command === 'install') {
      // The relink after cancelling an upgrade: the saved version is linked again
      const manifest = JSON.parse(
        readFileSync(path.join(root, 'design-systems/acme/package.json'), 'utf8'),
      );
      installPackage(root, 'acme', '@acme/ui', manifest.dependencies['@acme/ui']);
      return { code: 0, stdout: 'Done', stderr: '' };
    }
    if (options.add && typeof options.add === 'object') {
      return { code: 1, stdout: '', stderr: options.add.fail };
    }
    const [name, version] = [args[1]?.replace(/@[^@]+$/, ''), args[1]?.replace(/^.*@/, '')];
    const dir = cwd;
    const manifestFile = path.join(dir, 'package.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    manifest.dependencies = { ...manifest.dependencies, [name ?? '']: version };
    writeFileSync(manifestFile, JSON.stringify(manifest));
    installPackage(root, path.basename(dir), name ?? '', version ?? '');
    writeFileSync(
      path.join(root, 'pnpm-lock.yaml'),
      `${LOCKFILE}  ${path.basename(dir)}: ${version}\n`,
    );
    if (options.add === 'ignored') {
      writeFileSync(
        path.join(root, 'pnpm-workspace.yaml'),
        `${WORKSPACE}  core-js: set this to true or false\n`,
      );
      return { code: 0, stdout: ADD_IGNORED_BUILDS, stderr: '' };
    }
    return { code: 0, stdout: `+ ${name} ${version}\nDone`, stderr: '' };
  };
  return { runner, calls };
}

/** Lays out `node_modules` the way pnpm does: the package in the store folder, linked from the design system's folder. */
function installPackage(
  root: string,
  designSystem: string,
  packageName: string,
  version: string,
): void {
  const modules = path.join(
    root,
    'node_modules/.pnpm',
    `${packageName.replace('/', '+')}@${version}`,
    'node_modules',
  );
  const library = path.join(modules, packageName);
  mkdirSync(library, { recursive: true });
  writeFileSync(
    path.join(library, 'package.json'),
    JSON.stringify({
      name: packageName,
      version,
      peerDependencies: { react: '^19.0.0', 'react-dom': '^19.0.0', '@types/react': '^19.0.0' },
      peerDependenciesMeta: { '@types/react': { optional: true } },
    }),
  );
  mkdirSync(path.join(modules, 'react'), { recursive: true });
  writeFileSync(path.join(modules, 'react/package.json'), '{"name":"react","version":"19.3.1"}');
  const link = path.join(root, 'design-systems', designSystem, 'node_modules', packageName);
  rmSync(link, { recursive: true, force: true });
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(library, link, 'dir');
}

const savedFile = (version: string) =>
  JSON.stringify({
    source: { kind: 'npm', package: '@acme/ui', version },
    components: [],
    curation: {
      props: { dropInheritedFrom: [], keepInherited: [], dropMatching: [] },
      overrides: {},
    },
    spacing: { kind: 'flex' },
  });

const text = (root: string, file: string) => readFileSync(path.join(root, file), 'utf8');
const treeOf = (root: string) => readdirSync(path.join(root, 'design-systems')).sort();

describe('readMinimumReleaseAge', () => {
  it.each([
    ['undefined\n', 1440],
    ['', 1440],
    ['60\n', 60],
    ['0\n', 0],
    ['soon', 1440],
  ])('reads %j as %i minutes', async (stdout, minutes) => {
    const fake = fakePnpm('/repo', { minimumReleaseAge: stdout });
    expect(await readMinimumReleaseAge('/repo', { runner: fake.runner })).toBe(minutes);
    expect(fake.calls[0]?.args).toEqual(['config', 'get', 'minimum-release-age']);
  });

  it('uses the default when pnpm cannot run', async () => {
    expect(
      await readMinimumReleaseAge('/repo', { runner: async () => ({ spawnError: 'x' }) }),
    ).toBe(1440);
  });
});

describe('listNpmVersions', () => {
  it('lists newest first with the too-new flag, from the fixed clock, and runs pnpm view in the repository', async () => {
    const fake = fakePnpm('/repo');
    const listed = await listNpmVersions('/repo', '@mui/material', {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(
      listed.ok && listed.value.versions.map(({ version, tooNew }) => [version, tooNew]),
    ).toEqual([
      ['9.7.0', true],
      ['9.6.0', false],
      ['9.5.0', false],
    ]);
    expect(listed.ok && listed.value).toMatchObject({
      package: '@mui/material',
      minimumReleaseAge: '1 day',
      minimumReleaseAgeMinutes: 1440,
      hiddenPrereleases: 1,
      latest: '9.7.0',
    });
    const view = fake.calls.find(({ args }) => args[0] === 'view');
    expect(view).toEqual({
      args: [
        'view',
        '@mui/material',
        'time',
        'versions',
        'dist-tags',
        '--json',
        '--config.fetch-retries=1',
      ],
      cwd: '/repo',
    });
  });

  it('shows pre-releases when asked, and honours a release age the repository sets', async () => {
    const fake = fakePnpm('/repo', { minimumReleaseAge: '10\n' });
    const listed = await listNpmVersions('/repo', 'x', {
      runner: fake.runner,
      now: () => NOW,
      prereleases: true,
    });
    expect(
      listed.ok && listed.value.versions.map(({ version, tooNew }) => [version, tooNew]),
    ).toEqual([
      ['10.0.0-next.1', false],
      ['9.7.0', false],
      ['9.6.0', false],
      ['9.5.0', false],
    ]);
  });

  it('accepts a package with one version, which pnpm view answers with a string', async () => {
    const fake = fakePnpm('/repo', {
      view: {
        code: 0,
        stdout: '{"time":{},"versions":"1.0.0","dist-tags":{"latest":"1.0.0"}}',
        stderr: '',
      },
    });
    const listed = await listNpmVersions('/repo', 'tiny', { runner: fake.runner, now: () => NOW });
    expect(listed.ok && listed.value.versions.map(({ version }) => version)).toEqual(['1.0.0']);
  });

  it.each<[string, PnpmResult, NpmFailureReason]>([
    ['a missing package', { code: 1, stdout: VIEW_404, stderr: '' }, 'not-found'],
    ['a refused login', { code: 1, stdout: VIEW_401, stderr: '' }, 'unauthorized'],
    ['no network', { code: 1, stdout: VIEW_DOWN, stderr: '' }, 'network'],
    ['no pnpm', { spawnError: 'pnpm is not installed' }, 'pnpm-missing'],
    ['an answer that is not JSON', { code: 0, stdout: 'hello', stderr: '' }, 'other'],
  ])('reports %s', async (_label, view, reason) => {
    const fake = fakePnpm('/repo', { view });
    const listed = await listNpmVersions('/repo', '@acme/ui', {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(!listed.ok && listed.error.reason).toBe(reason);
  });

  it('refuses a name that is not a package name without running pnpm', async () => {
    const fake = fakePnpm('/repo');
    const listed = await listNpmVersions('/repo', '--registry=http://evil', {
      runner: fake.runner,
    });
    expect(!listed.ok && listed.error.reason).toBe('invalid-input');
    expect(fake.calls).toEqual([]);
  });
});

describe('installNpmPackage', () => {
  const request = (root: string, version = '9.6.0') => ({
    root,
    name: 'acme',
    package: '@acme/ui',
    version,
  });

  it('installs into a new draft folder with the exact version, and reports peers', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root);
    const installed = await installNpmPackage(request(root), {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(installed.ok).toBe(true);
    if (!installed.ok) return;
    expect(installed.value).toMatchObject({ version: '9.6.0', upgrade: false, ignoredBuilds: [] });
    expect(installed.value.dir).toBe(path.join(root, 'design-systems/acme'));
    expect(installed.value.peers).toEqual([
      { name: '@types/react', range: '^19.0.0', optional: true },
      { name: 'react', range: '^19.0.0', optional: false, installed: '19.3.1' },
      { name: 'react-dom', range: '^19.0.0', optional: false },
    ]);
    const add = fake.calls.find(({ args }) => args[0] === 'add');
    expect(add).toEqual({
      args: ['add', '@acme/ui@9.6.0', '--config.strict-dep-builds=false'],
      cwd: path.join(root, 'design-systems/acme'),
    });
    const manifest = JSON.parse(text(root, 'design-systems/acme/package.json'));
    expect(manifest.name).toBe('@screen-builder/design-system-acme');
    expect(manifest.dependencies['@acme/ui']).toBe('9.6.0');
    expect(manifest.dependencies.react).toBeDefined();
  });

  describe('peer dependencies', () => {
    /** A registry where `@acme/ui` asks for an optional `@emotion/react ^11.5.0`, of which 11.15.0 is too new. */
    function peerRunner(root: string) {
      const fake = fakePnpm(root);
      const peerView = {
        time: {
          '11.4.0': '2024-01-01T00:00:00.000Z',
          '11.14.0': '2024-12-09T00:00:00.000Z',
          '11.15.0': '2026-12-17T09:00:00.000Z',
          '12.0.0': '2025-01-01T00:00:00.000Z',
        },
        versions: ['11.4.0', '11.14.0', '11.15.0', '12.0.0'],
        'dist-tags': { latest: '12.0.0' },
      };
      const runner: PnpmRunner = async (args, options) => {
        const [command, spec, field] = args;
        if (command === 'view' && field === 'peerDependencies') {
          return {
            code: 0,
            stdout: JSON.stringify({ react: '^19.0.0', '@emotion/react': '^11.5.0' }),
            stderr: '',
          };
        }
        if (command === 'view' && spec === '@emotion/cache@*') {
          return { code: 0, stdout: JSON.stringify(['11.14.0', '11.15.0']), stderr: '' };
        }
        if (command === 'view' && spec === '@emotion/cache') {
          return { code: 0, stdout: JSON.stringify(peerView), stderr: '' };
        }
        if (command === 'view' && spec === '@emotion/react@^11.5.0') {
          return { code: 0, stdout: JSON.stringify(['11.14.0', '11.15.0']), stderr: '' };
        }
        if (command === 'view' && spec === '@emotion/react') {
          return { code: 0, stdout: JSON.stringify(peerView), stderr: '' };
        }
        return fake.runner(args, options);
      };
      return { runner, calls: fake.calls };
    }

    it('installs the peers asked for at the newest old-enough version in their range, exact', async () => {
      const root = makeRoot();
      const fake = peerRunner(root);
      const installed = await installNpmPackage(
        { ...request(root), alsoInstall: ['@emotion/react'] },
        { runner: fake.runner, now: () => NOW },
      );
      expect(installed.ok).toBe(true);
      const add = fake.calls.find(({ args }) => args[0] === 'add');
      expect(add?.args).toEqual([
        'add',
        '@acme/ui@9.6.0',
        '@emotion/react@11.14.0',
        '--config.strict-dep-builds=false',
      ]);
    });

    it('installs a package that is not a peer at the newest old-enough version', async () => {
      const root = makeRoot();
      const fake = peerRunner(root);
      await installNpmPackage(
        { ...request(root), alsoInstall: ['@emotion/cache'] },
        { runner: fake.runner, now: () => NOW },
      );
      const add = fake.calls.find(({ args }) => args[0] === 'add');
      expect(add?.args.slice(1, 3)).toEqual(['@acme/ui@9.6.0', '@emotion/cache@11.14.0']);
    });

    it('refuses the package itself, before touching anything', async () => {
      const root = makeRoot();
      const fake = peerRunner(root);
      const installed = await installNpmPackage(
        { ...request(root), alsoInstall: ['@acme/ui'] },
        { runner: fake.runner, now: () => NOW },
      );
      expect(!installed.ok && installed.error.reason).toBe('invalid-input');
      expect(fake.calls.some(({ args }) => args[0] === 'add')).toBe(false);
      expect(treeOf(root)).toEqual([]);
    });
  });

  it('returns the packages whose install scripts stay blocked, and leaves pnpm-workspace.yaml as the team wrote it', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root, { add: 'ignored' });
    const installed = await installNpmPackage(request(root), {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(installed.ok && installed.value.ignoredBuilds).toEqual(['core-js']);
    expect(text(root, 'pnpm-workspace.yaml')).toBe(WORKSPACE);
  });

  it('keeps the lockfile pnpm wrote until the install is cancelled or accepted', async () => {
    const root = makeRoot();
    await installNpmPackage(request(root), { runner: fakePnpm(root).runner, now: () => NOW });
    expect(text(root, 'pnpm-lock.yaml')).toContain('acme: 9.6.0');
    expect(existsSync(path.join(root, '.screen-builder/snapshots/acme/meta.json'))).toBe(true);
    acceptNpmInstall(root, 'acme');
    expect(existsSync(path.join(root, '.screen-builder/snapshots/acme'))).toBe(false);
  });

  it('refuses a version younger than the minimum release age and touches nothing', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root);
    const installed = await installNpmPackage(request(root, '9.7.0'), {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(!installed.ok && installed.error.reason).toBe('too-new');
    expect(!installed.ok && installed.error.message).toContain('too new');
    expect(fake.calls.some(({ args }) => args[0] === 'add')).toBe(false);
    expect(treeOf(root)).toEqual([]);
    expect(existsSync(path.join(root, '.screen-builder'))).toBe(false);
    expect(text(root, 'pnpm-lock.yaml')).toBe(LOCKFILE);
  });

  it('refuses a version the registry does not list, and ranges, tags and bad names', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root);
    const missing = await installNpmPackage(request(root, '1.2.3'), {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(!missing.ok && missing.error.reason).toBe('unknown-version');
    for (const version of ['^9.6.0', 'latest', '9.6']) {
      const refused = await installNpmPackage(request(root, version), { runner: fake.runner });
      expect(!refused.ok && refused.error.reason).toBe('invalid-input');
    }
    const badName = await installNpmPackage(
      { ...request(root), name: '../x' },
      { runner: fake.runner },
    );
    expect(!badName.ok && badName.error.reason).toBe('invalid-input');
    expect(fake.calls.some(({ args }) => args[0] === 'add')).toBe(false);
  });

  it.each<[string, string, NpmFailureReason]>([
    ['a missing package', ADD_404, 'not-found'],
    ['a refused login', ADD_401, 'unauthorized'],
    ['no network', ADD_DOWN, 'network'],
    ['a dependency that is too new', ADD_TOO_NEW, 'too-new'],
  ])(
    'after %s, removes the draft and restores the lockfile and the workspace file',
    async (_label, stderr, reason) => {
      const root = makeRoot();
      const fake = fakePnpm(root, { add: { fail: stderr } });
      const installed = await installNpmPackage(request(root), {
        runner: fake.runner,
        now: () => NOW,
      });
      expect(!installed.ok && installed.error.reason).toBe(reason);
      expect(!installed.ok && installed.error.lines?.length).toBeGreaterThan(0);
      expect(treeOf(root)).toEqual([]);
      expect(text(root, 'pnpm-lock.yaml')).toBe(LOCKFILE);
      expect(text(root, 'pnpm-workspace.yaml')).toBe(WORKSPACE);
      expect(existsSync(path.join(root, '.screen-builder/snapshots/acme'))).toBe(false);
    },
  );

  it('scrubs credentials from the output it returns', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root, { add: { fail: ADD_401_WITH_TOKEN } });
    const installed = await installNpmPackage(request(root), {
      runner: fake.runner,
      now: () => NOW,
    });
    const shown = JSON.stringify(installed);
    expect(shown).not.toMatch(/abcd|_authToken/);
  });

  it('removes the draft when pnpm cannot run', async () => {
    const root = makeRoot();
    const base = fakePnpm(root);
    const runner: PnpmRunner = async (args, options) =>
      args[0] === 'add' ? { spawnError: 'pnpm is not installed' } : base.runner(args, options);
    const installed = await installNpmPackage(request(root), { runner, now: () => NOW });
    expect(!installed.ok && installed.error.reason).toBe('pnpm-missing');
    expect(treeOf(root)).toEqual([]);
  });

  it('starts again from a clean repository when an unfinished draft is installed over', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root);
    await installNpmPackage(request(root, '9.5.0'), { runner: fake.runner, now: () => NOW });
    const again = await installNpmPackage(request(root, '9.6.0'), {
      runner: fake.runner,
      now: () => NOW,
    });
    expect(again.ok && again.value.version).toBe('9.6.0');
    expect(
      JSON.parse(text(root, 'design-systems/acme/package.json')).dependencies['@acme/ui'],
    ).toBe('9.6.0');
    await cancelNpmInstall(root, 'acme', { runner: fake.runner });
    expect(text(root, 'pnpm-lock.yaml')).toBe(LOCKFILE);
  });

  it('refuses a name that is a folder it did not make', async () => {
    const root = makeRoot();
    mkdirSync(path.join(root, 'design-systems/acme'));
    const installed = await installNpmPackage(request(root), {
      runner: fakePnpm(root).runner,
      now: () => NOW,
    });
    expect(!installed.ok && installed.error.reason).toBe('conflict');
    expect(treeOf(root)).toEqual(['acme']);
  });
});

describe('cancelNpmInstall', () => {
  it('deletes a draft and puts the lockfile and workspace file back', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root, { add: 'ignored' });
    await installNpmPackage(
      { root, name: 'acme', package: '@acme/ui', version: '9.6.0' },
      { runner: fake.runner, now: () => NOW },
    );
    expect(text(root, 'pnpm-lock.yaml')).not.toBe(LOCKFILE);
    expect(await cancelNpmInstall(root, 'acme', { runner: fake.runner })).toEqual({
      ok: true,
      value: 'draft',
    });
    expect(treeOf(root)).toEqual([]);
    expect(text(root, 'pnpm-lock.yaml')).toBe(LOCKFILE);
    expect(text(root, 'pnpm-workspace.yaml')).toBe(WORKSPACE);
    expect(existsSync(path.join(root, '.screen-builder/snapshots/acme'))).toBe(false);
  });

  it('removes a lockfile that did not exist before', async () => {
    const root = makeRoot();
    rmSync(path.join(root, 'pnpm-lock.yaml'));
    const fake = fakePnpm(root);
    await installNpmPackage(
      { root, name: 'acme', package: '@acme/ui', version: '9.6.0' },
      { runner: fake.runner, now: () => NOW },
    );
    await cancelNpmInstall(root, 'acme', { runner: fake.runner });
    expect(existsSync(path.join(root, 'pnpm-lock.yaml'))).toBe(false);
  });

  it('deletes a draft without a snapshot, and leaves a saved design system and unknown names alone', async () => {
    const root = makeRoot();
    mkdirSync(path.join(root, 'design-systems/draft'));
    mkdirSync(path.join(root, 'design-systems/saved'));
    writeFileSync(path.join(root, 'design-systems/saved/design-system.json'), '{}');
    expect(await cancelNpmInstall(root, 'draft')).toEqual({ ok: true, value: 'draft' });
    expect(await cancelNpmInstall(root, 'saved')).toEqual({ ok: true, value: 'nothing' });
    expect(await cancelNpmInstall(root, 'nothing-here')).toEqual({ ok: true, value: 'nothing' });
    expect(treeOf(root)).toEqual(['saved']);
    const bad = await cancelNpmInstall(root, '../..');
    expect(!bad.ok && bad.error.reason).toBe('invalid-input');
  });

  it('rolls an upgrade back: the saved version is linked again and the files are as they were', async () => {
    const root = makeRoot();
    const fake = fakePnpm(root);
    // A saved design system at 9.5.0
    await installNpmPackage(
      { root, name: 'acme', package: '@acme/ui', version: '9.5.0' },
      { runner: fake.runner, now: () => NOW },
    );
    writeFileSync(path.join(root, 'design-systems/acme/design-system.json'), savedFile('9.5.0'));
    acceptNpmInstall(root, 'acme');
    const savedManifest = text(root, 'design-systems/acme/package.json');
    const savedLock = text(root, 'pnpm-lock.yaml');

    const upgraded = await installNpmPackage(
      { root, name: 'acme', package: '@acme/ui', version: '9.6.0' },
      { runner: fake.runner, now: () => NOW },
    );
    expect(upgraded.ok && upgraded.value).toMatchObject({
      upgrade: true,
      previousVersion: '9.5.0',
      version: '9.6.0',
    });
    expect(text(root, 'design-systems/acme/package.json')).not.toBe(savedManifest);

    expect(await cancelNpmInstall(root, 'acme', { runner: fake.runner })).toEqual({
      ok: true,
      value: 'upgrade',
    });
    expect(text(root, 'design-systems/acme/package.json')).toBe(savedManifest);
    expect(text(root, 'pnpm-lock.yaml')).toBe(savedLock);
    expect(text(root, 'pnpm-workspace.yaml')).toBe(WORKSPACE);
    expect(
      JSON.parse(text(root, 'design-systems/acme/node_modules/@acme/ui/package.json')).version,
    ).toBe('9.5.0');
    expect(existsSync(path.join(root, 'design-systems/acme/design-system.json'))).toBe(true);
  });

  it('rolls an upgrade back when the install fails, and refuses another package under the name', async () => {
    const root = makeRoot();
    const ok = fakePnpm(root);
    await installNpmPackage(
      { root, name: 'acme', package: '@acme/ui', version: '9.5.0' },
      { runner: ok.runner, now: () => NOW },
    );
    writeFileSync(path.join(root, 'design-systems/acme/design-system.json'), savedFile('9.5.0'));
    acceptNpmInstall(root, 'acme');
    const savedManifest = text(root, 'design-systems/acme/package.json');
    const savedLock = text(root, 'pnpm-lock.yaml');
    // The failing runner answers view and install as the working one does
    const base = fakePnpm(root);
    const failing: PnpmRunner = async (args, options) =>
      args[0] === 'add' ? { code: 1, stdout: '', stderr: ADD_DOWN } : base.runner(args, options);
    const failed = await installNpmPackage(
      { root, name: 'acme', package: '@acme/ui', version: '9.6.0' },
      { runner: failing, now: () => NOW },
    );
    expect(!failed.ok && failed.error.reason).toBe('network');
    expect(text(root, 'design-systems/acme/package.json')).toBe(savedManifest);
    expect(text(root, 'pnpm-lock.yaml')).toBe(savedLock);
    const other = await installNpmPackage(
      { root, name: 'acme', package: '@other/ui', version: '9.6.0' },
      { runner: base.runner, now: () => NOW },
    );
    expect(!other.ok && other.error.reason).toBe('conflict');
  });
});

describe('readPeers', () => {
  it('reads peers of a library that has none', () => {
    const root = makeRoot();
    const library = path.join(root, 'node_modules/lib');
    mkdirSync(library, { recursive: true });
    writeFileSync(path.join(library, 'package.json'), '{"name":"lib","version":"1.0.0"}');
    expect(readPeers(library, 'lib')).toEqual([]);
    expect(readPeers(path.join(root, 'missing'), 'missing')).toEqual([]);
  });
});

// One real call, against the public registry: `NPM_E2E=1 pnpm vitest run packages/adapter-generic/src/npm.test.ts`
describe.skipIf(!process.env.NPM_E2E)('pnpm view (real, needs a network)', () => {
  it('lists the versions of a small package, with the release age', async () => {
    const listed = await listNpmVersions(process.cwd(), 'clsx');
    expect(listed.ok && listed.value.versions.map(({ version }) => version)).toContain('2.1.1');
    expect(listed.ok && listed.value.minimumReleaseAgeMinutes).toBeGreaterThanOrEqual(0);
    const missing = await listNpmVersions(process.cwd(), 'zzqx-nonexistent-pkg-123');
    expect(!missing.ok && missing.error.reason).toBe('not-found');
  });
});
