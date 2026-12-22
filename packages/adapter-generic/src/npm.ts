/**
 * The npm source (ADR 34 decisions 8 and 11, ADR 36). Node only. Everything runs `pnpm` as a child process
 * with the user's own `.npmrc` and environment, so private registries and scoped registries work as they do in
 * the team's apps; Screen Builder never reads, passes, stores or returns a registry credential, and every
 * line it hands back has been through {@link scrubOutputLines}.
 *
 * What lives here: listing the versions of a package, filtered by pnpm's minimum release age; installing one
 * exact version into a draft `design-systems/<name>/` (or, for a saved design system, an upgrade in place that
 * can be rolled back); and cancelling either, which leaves the repository as it was.
 */
import { execFile } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { err, ok, type Result } from '@screen-builder/catalog';
import { z } from 'zod';
import { scrubOutputLines, scrubSecrets } from './git-url.ts';
import { DESIGN_SYSTEM_FILE, readDesignSystem } from './library.ts';
import {
  checkExactVersion,
  checkPackageName,
  DEFAULT_MINIMUM_RELEASE_AGE_MINUTES,
  describeReleaseAge,
  listPackageVersions,
  type PackageVersionList,
} from './npm-versions.ts';
import { DESIGN_SYSTEM_NAME, writeDraftManifest } from './write.ts';

/** Why an npm operation failed, in the terms a person can act on. */
export type NpmFailureReason =
  | 'invalid-input'
  | 'not-found'
  | 'unauthorized'
  | 'network'
  | 'too-new'
  | 'unknown-version'
  | 'pnpm-missing'
  | 'conflict'
  | 'other';

/** A failed npm operation: a reason, and a message that is safe to show (credentials removed). */
export interface NpmFailure {
  readonly reason: NpmFailureReason;
  readonly message: string;
  /** What pnpm printed, scrubbed, when it ran. */
  readonly lines?: readonly string[];
}

/** What a pnpm command printed, or why it didn't run. */
export type PnpmResult =
  | { readonly code: number | null; readonly stdout: string; readonly stderr: string }
  | { readonly spawnError: string };

/** Runs `pnpm` with `args`. Injected in tests, so they don't need a network. */
export type PnpmRunner = (
  args: readonly string[],
  options: {
    readonly cwd: string;
    readonly timeoutMs: number;
    /** Variables added to the environment pnpm runs in. */
    readonly env?: Readonly<Record<string, string>>;
  },
) => Promise<PnpmResult>;

/** The real runner: `pnpm` as a child process, in the user's environment. */
export const runPnpm: PnpmRunner = (args, { cwd, timeoutMs, env }) =>
  new Promise((resolve) => {
    execFile(
      'pnpm',
      [...args],
      { cwd, timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, ...env } },
      (error, stdout, stderr) => {
        if (error && 'code' in error && error.code === 'ENOENT') {
          resolve({ spawnError: 'pnpm is not installed, or is not on the PATH.' });
          return;
        }
        const timedOut = error && 'killed' in error && error.killed === true;
        resolve({
          code: error ? (typeof error.code === 'number' ? error.code : null) : 0,
          stdout,
          stderr: timedOut ? `${stderr}\npnpm timed out` : stderr,
        });
      },
    );
  });

/** Options shared by the npm operations. */
export interface NpmOptions {
  /** How pnpm is run. Default: the real one. */
  readonly runner?: PnpmRunner;
  /** The time now, for the release age. Default: the system clock. */
  readonly now?: () => Date;
  /** How long a `pnpm view` may run. Default 60 s. An install gets 5 minutes. */
  readonly timeoutMs?: number;
  /** Variables added to pnpm's environment, e.g. a test's own user configuration. */
  readonly env?: Readonly<Record<string, string>>;
}

/** Runs pnpm the way `options` say: with its runner and its environment. */
function pnpm(
  options: NpmOptions,
  args: readonly string[],
  cwd: string,
  timeoutMs: number,
): Promise<PnpmResult> {
  return (options.runner ?? runPnpm)(args, {
    cwd,
    timeoutMs,
    ...(options.env ? { env: options.env } : {}),
  });
}

const VIEW_TIMEOUT_MS = 60_000;
const INSTALL_TIMEOUT_MS = 5 * 60_000;

const combined = (result: Exclude<PnpmResult, { spawnError: string }>) =>
  `${result.stdout}\n${result.stderr}`;

// ---------------------------------------------------------------------------------------------------------
// Errors

/** The address a failed request went to, from pnpm's `GET <url>: ...` line. Credentials removed. */
function failedUrl(text: string): URL | undefined {
  const url = /\bGET\s+(\S+?):\s/.exec(scrubSecrets(text))?.[1];
  if (!url) return undefined;
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

/**
 * The registry, as it is configured, that a refused request went to: `npm login` needs the whole address, and
 * many private registries have a path (`https://host/api/npm/team/`). The scope comes from the failing
 * address, which during an install can be another package than the one asked for (pnpm checks every entry of
 * the lockfile again). Undefined when the configuration doesn't explain the address.
 */
async function configuredRegistry(
  root: string,
  output: string,
  options: NpmOptions,
): Promise<string | undefined> {
  const failed = failedUrl(output);
  if (!failed) return undefined;
  const scope = /\/(@[^/%]+)(?:\/|%2f)/i.exec(failed.pathname)?.[1];
  for (const key of scope ? [`${scope}:registry`, 'registry'] : ['registry']) {
    const result = await pnpm(options, ['config', 'get', key], root, 15_000);
    if ('spawnError' in result || result.code !== 0) continue;
    const value = scrubSecrets(result.stdout.trim()).replace(/\/+$/, '');
    if (/^https?:\/\//.test(value) && `${failed.href}/`.startsWith(`${value}/`)) return value;
  }
  return undefined;
}

/** {@link classifyNpmError} with the registry's configured address. */
async function classifyIn(
  root: string,
  output: string,
  exitCode: number | null,
  options: NpmOptions,
): Promise<NpmFailure> {
  const failure = classifyNpmError(output, exitCode);
  if (failure.reason !== 'unauthorized') return failure;
  return classifyNpmError(output, exitCode, await configuredRegistry(root, output, options));
}

/** The line that says what went wrong: pnpm's `ERR_PNPM_*` message (or the JSON error's), else the last line. */
function summaryLine(text: string): string {
  const lines = scrubOutputLines(text, 200);
  const json = /"message":\s*"((?:[^"\\]|\\.)*)"/.exec(scrubSecrets(text))?.[1];
  const line =
    lines.find((candidate) => /ERR_PNPM_\w+/.test(candidate) && !/"code"/.test(candidate)) ??
    json ??
    lines.at(-1) ??
    'pnpm failed without a message.';
  return line.length > 300 ? `${line.slice(0, 300)}…` : line;
}

/**
 * Classifies a failed `pnpm view` or `pnpm add` from what it printed (stdout and stderr together) and its exit
 * code (`null` when it was killed). Tuned to pnpm 11.11, whose `view` answers `{"error":{"code","message"}}`
 * on stdout and whose `add` prints `[ERR_PNPM_*] message` on stderr. The message never contains credentials,
 * even if pnpm printed some (it echoes the first characters of a token it found in `.npmrc`).
 */
export function classifyNpmError(
  output: string,
  exitCode: number | null,
  configured?: string,
): NpmFailure {
  const is = (pattern: RegExp) => pattern.test(output);
  const registry = configured ?? failedUrl(output)?.origin;
  if (
    is(/ERR_PNPM_FETCH_40[13]\b/) ||
    is(/\bUnauthorized - 401\b/i) ||
    is(/\bForbidden - 403\b/i) ||
    is(/\bE40[13]\b/) ||
    is(/ERR_PNPM_UNAUTHORIZED/)
  ) {
    return {
      reason: 'unauthorized',
      message: `The registry refused: log in with \`npm login --registry ${registry ?? '<registry url>'}\` (or add your token for it to ~/.npmrc), then try again.`,
    };
  }
  if (is(/ERR_PNPM_NO_MATURE_MATCHING_VERSION/) || is(/minimumReleaseAge constraint/)) {
    return {
      reason: 'too-new',
      message: `A version this package needs is younger than pnpm's minimum release age, so pnpm will not install it: ${summaryLine(output)}`,
    };
  }
  if (is(/ERR_PNPM_NO_MATCHING_VERSION/) || is(/No matching version found for/)) {
    return {
      reason: 'unknown-version',
      message: `That version was not found: ${summaryLine(output)}`,
    };
  }
  if (
    is(/ERR_PNPM_FETCH_404\b/) ||
    is(/\bNot Found - 404\b/i) ||
    is(/ERR_PNPM_PACKAGE_NOT_FOUND/)
  ) {
    return {
      reason: 'not-found',
      message:
        "The package was not found, or you don't have access to it. (A private package answers like a missing one until you are logged in to its registry.)",
    };
  }
  if (
    is(/ERR_PNPM_META_FETCH_FAIL/) ||
    is(/ERR_PNPM_FETCH_5\d\d\b/) ||
    is(/\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)\b/) ||
    is(/fetch failed/i) ||
    is(/getaddrinfo/i) ||
    is(/certificate/i) ||
    is(/pnpm timed out/)
  ) {
    return {
      reason: 'network',
      message: `Could not reach the registry${registry ? ` (${registry})` : ''}: check the address, your network connection and a proxy setting.`,
    };
  }
  return {
    reason: 'other',
    message: `pnpm failed${exitCode === null ? '' : ` (exit ${exitCode})`}: ${summaryLine(output)}`,
  };
}

const PNPM_MISSING: NpmFailure = {
  reason: 'pnpm-missing',
  message: 'pnpm is not installed, or is not on the PATH.',
};

// ---------------------------------------------------------------------------------------------------------
// Versions

/**
 * pnpm's `minimumReleaseAge` in minutes, as it applies in `root`: from `pnpm-workspace.yaml`, `.npmrc` or the
 * environment, else pnpm 11's default of one day ({@link DEFAULT_MINIMUM_RELEASE_AGE_MINUTES}).
 */
export async function readMinimumReleaseAge(
  root: string,
  options: NpmOptions = {},
): Promise<number> {
  const result = await pnpm(options, ['config', 'get', 'minimum-release-age'], root, 15_000);
  if ('spawnError' in result || result.code !== 0) return DEFAULT_MINIMUM_RELEASE_AGE_MINUTES;
  const text = result.stdout.trim();
  return /^\d+$/.test(text) ? Number(text) : DEFAULT_MINIMUM_RELEASE_AGE_MINUTES;
}

const viewSchema = z.object({
  time: z.record(z.string(), z.string()).optional(),
  versions: z.union([z.array(z.string()), z.string()]).optional(),
  'dist-tags': z.record(z.string(), z.string()).optional(),
});

/** The versions of a package, and the release age they were judged by. */
export interface NpmVersions extends PackageVersionList {
  readonly package: string;
  readonly minimumReleaseAgeMinutes: number;
  /** `minimumReleaseAgeMinutes` as people say it, e.g. `1 day`. */
  readonly minimumReleaseAge: string;
}

/**
 * The versions of `packageName`, newest first, each with its publish time and `tooNew` when it is younger
 * than the minimum release age: `pnpm view <package> time versions dist-tags --json` run in `root`, so the
 * user's `.npmrc` (scoped registries, credentials) applies. Pre-releases are hidden unless asked. Writes nothing.
 */
export async function listNpmVersions(
  root: string,
  packageName: string,
  options: NpmOptions & { readonly prereleases?: boolean } = {},
): Promise<Result<NpmVersions, NpmFailure>> {
  const checked = checkPackageName(packageName);
  if (!checked.ok) return err({ reason: 'invalid-input', message: checked.error });
  const minutes = await readMinimumReleaseAge(root, options);
  const result = await pnpm(
    options,
    ['view', checked.value, 'time', 'versions', 'dist-tags', '--json', '--config.fetch-retries=1'],
    root,
    options.timeoutMs ?? VIEW_TIMEOUT_MS,
  );
  if ('spawnError' in result) return err(PNPM_MISSING);
  const output = combined(result);
  if (result.code !== 0) return err(await classifyIn(root, output, result.code, options));
  let json: unknown;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    return err({ reason: 'other', message: 'pnpm view did not answer with JSON.' });
  }
  const parsed = viewSchema.safeParse(json);
  if (!parsed.success || !parsed.data.versions) {
    return err({ reason: 'other', message: `The registry has no versions of ${checked.value}.` });
  }
  const versions =
    typeof parsed.data.versions === 'string' ? [parsed.data.versions] : parsed.data.versions;
  const list = listPackageVersions(
    { versions, time: parsed.data.time ?? {}, distTags: parsed.data['dist-tags'] ?? {} },
    {
      now: (options.now ?? (() => new Date()))(),
      minimumReleaseAgeMinutes: minutes,
      ...(options.prereleases ? { prereleases: true } : {}),
    },
  );
  return ok({
    ...list,
    package: checked.value,
    minimumReleaseAgeMinutes: minutes,
    minimumReleaseAge: describeReleaseAge(minutes),
  });
}

// ---------------------------------------------------------------------------------------------------------
// Snapshots: what an install may touch, kept so cancelling leaves the repository as it was

/** Where the files an install may change are kept while it waits for the person (gitignored). */
export const SNAPSHOTS_FOLDER = '.screen-builder/snapshots';

/** The files at the repository root that `pnpm add` in a design system folder may change. */
const ROOT_FILES = ['pnpm-lock.yaml', 'pnpm-workspace.yaml'] as const;

interface SnapshotMeta {
  /** `draft`: the folder is new, so cancelling deletes it. `upgrade`: it is saved, so cancelling puts back its package.json. */
  readonly kind: 'draft' | 'upgrade';
  readonly package: string;
  readonly previousVersion?: string;
  /** Root files that did not exist when the snapshot was taken. */
  readonly absent: readonly string[];
}

const snapshotFolder = (root: string, name: string) => path.join(root, SNAPSHOTS_FOLDER, name);
const designSystemFolder = (root: string, name: string) => path.join(root, 'design-systems', name);

function takeSnapshot(root: string, name: string, meta: Omit<SnapshotMeta, 'absent'>): void {
  const folder = snapshotFolder(root, name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const absent: string[] = [];
  for (const file of ROOT_FILES) {
    if (existsSync(path.join(root, file)))
      copyFileSync(path.join(root, file), path.join(folder, file));
    else absent.push(file);
  }
  if (meta.kind === 'upgrade') {
    copyFileSync(
      path.join(designSystemFolder(root, name), 'package.json'),
      path.join(folder, 'folder-package.json'),
    );
  }
  writeFileSync(path.join(folder, 'meta.json'), JSON.stringify({ ...meta, absent }));
}

function readSnapshot(root: string, name: string): SnapshotMeta | undefined {
  const file = path.join(snapshotFolder(root, name), 'meta.json');
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as SnapshotMeta;
  } catch {
    return undefined;
  }
}

function restoreRootFiles(root: string, name: string, meta: SnapshotMeta): void {
  for (const file of ROOT_FILES) {
    if (meta.absent.includes(file)) rmSync(path.join(root, file), { force: true });
    else copyFileSync(path.join(snapshotFolder(root, name), file), path.join(root, file));
  }
}

/** The workspace file as it is now, to put back after pnpm wrote its `allowBuilds` placeholders into it. */
function readWorkspaceFile(root: string): string | undefined {
  const file = path.join(root, 'pnpm-workspace.yaml');
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

function writeWorkspaceFile(root: string, text: string | undefined): void {
  const file = path.join(root, 'pnpm-workspace.yaml');
  if (text === undefined) rmSync(file, { force: true });
  else if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
}

/** What cancelling did. */
export type NpmCancelled = 'draft' | 'upgrade' | 'nothing';

/**
 * Cancels an install that waits for the person (ADR 34 decision 8): a draft folder is deleted, an upgrade's
 * folder gets its `package.json` back and its old version relinked from the pnpm store (offline), and
 * `pnpm-lock.yaml` and `pnpm-workspace.yaml` are restored to what they were before the install. With no
 * snapshot, a folder that has no `design-system.json` (a draft whose snapshot is gone) is deleted and
 * anything else is left alone. Fails only when `name` is not a design system name.
 */
export async function cancelNpmInstall(
  root: string,
  name: string,
  options: NpmOptions = {},
): Promise<Result<NpmCancelled, NpmFailure>> {
  if (!DESIGN_SYSTEM_NAME.test(name)) {
    return err({ reason: 'invalid-input', message: `"${name}" is not a design system name.` });
  }
  const dir = designSystemFolder(root, name);
  const meta = readSnapshot(root, name);
  if (!meta) {
    if (existsSync(dir) && !existsSync(path.join(dir, DESIGN_SYSTEM_FILE))) {
      rmSync(dir, { recursive: true, force: true });
      return ok('draft');
    }
    return ok('nothing');
  }
  restoreRootFiles(root, name, meta);
  if (meta.kind === 'draft') {
    rmSync(dir, { recursive: true, force: true });
  } else {
    copyFileSync(
      path.join(snapshotFolder(root, name), 'folder-package.json'),
      path.join(dir, 'package.json'),
    );
    const workspace = readWorkspaceFile(root);
    // Links the version that was saved again; its files are in the store, so no network is needed
    await pnpm(
      options,
      [
        'install',
        '--filter',
        `@screen-builder/design-system-${name}`,
        '--prefer-offline',
        '--frozen-lockfile',
        '--config.strict-dep-builds=false',
      ],
      root,
      INSTALL_TIMEOUT_MS,
    );
    writeWorkspaceFile(root, workspace);
  }
  dropSnapshot(root, name);
  return ok(meta.kind);
}

/** The person accepted the install (the design system was saved): its snapshot is no longer needed. */
export function acceptNpmInstall(root: string, name: string): void {
  if (DESIGN_SYSTEM_NAME.test(name)) dropSnapshot(root, name);
}

/** Deletes a snapshot, and the snapshots folder when it was the last one. */
function dropSnapshot(root: string, name: string): void {
  rmSync(snapshotFolder(root, name), { recursive: true, force: true });
  const folder = path.join(root, SNAPSHOTS_FOLDER);
  if (existsSync(folder) && readdirSync(folder).length === 0) rmSync(folder, { recursive: true });
}

// ---------------------------------------------------------------------------------------------------------
// Install

/** What an install request holds. */
export interface NpmInstallRequest {
  /** The repository root. */
  readonly root: string;
  /** The design system's name: the folder `design-systems/<name>/`. */
  readonly name: string;
  readonly package: string;
  /** One exact version. */
  readonly version: string;
  /**
   * Packages to install with it, by name: its peer dependencies (MUI's optional `@emotion/react` and
   * `@emotion/styled`, which pnpm leaves out because a peer is optional) or any other package a `frame.tsx`
   * imports (MUI's frame needs `@emotion/cache` to put styles into the canvas frame). Each gets the newest
   * stable version that is old enough for the minimum release age and, for a peer, satisfies the range the
   * package asks for, saved exact.
   */
  readonly alsoInstall?: readonly string[];
}

/** A peer dependency of the installed package, and what pnpm put next to it. */
export interface NpmPeer {
  readonly name: string;
  /** The range the package asks for. */
  readonly range: string;
  readonly optional: boolean;
  /** The version installed for it (pnpm 11 installs peers by itself), or absent when there is none. */
  readonly installed?: string;
}

/** A finished install. */
export interface NpmInstalled {
  /** `design-systems/<name>`, absolute. */
  readonly dir: string;
  /** The installed package's folder with symlinks resolved (inside the pnpm store layout of `node_modules`). */
  readonly library: string;
  readonly version: string;
  /** True when the folder was a saved design system, so the install is an upgrade that can be cancelled. */
  readonly upgrade: boolean;
  /** For an upgrade, the version that was installed before. */
  readonly previousVersion?: string;
  /** Packages whose install scripts pnpm did not run. They stay blocked; approving one is the team's decision. */
  readonly ignoredBuilds: readonly string[];
  readonly peers: readonly NpmPeer[];
  /** The packages the design system's own package.json depends on after the install. */
  readonly dependencies: readonly string[];
  /** What pnpm printed, scrubbed. */
  readonly lines: readonly string[];
}

/** Package names from pnpm's "Ignored build scripts: a@1.0.0, b@2.0.0." warning (or the error of the same words). */
export function parseIgnoredBuilds(output: string): string[] {
  const text = output.replace(/[│╭╮╰╯─]/g, ' ').replace(/\s+/g, ' ');
  const list = /Ignored build scripts:\s*(.*?)\.?\s*(?:Run "|$)/.exec(text)?.[1];
  if (!list) return [];
  const names = list
    .split(/\s*,\s*/)
    .map((entry) => entry.trim().replace(/\.$/, ''))
    .filter(Boolean)
    .map((entry) => {
      const at = entry.lastIndexOf('@');
      return at > 0 ? entry.slice(0, at) : entry;
    });
  return [...new Set(names)].sort();
}

/** The peer dependencies of the package in `library`, with the version pnpm installed beside it for each. */
export function readPeers(library: string, packageName: string): NpmPeer[] {
  const file = path.join(library, 'package.json');
  if (!existsSync(file)) return [];
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
    peerDependencies?: Record<string, string>;
    peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  };
  // pnpm puts a package's dependencies and peers next to it: .../node_modules/<scope>/<name> -> .../node_modules
  const depth = packageName.split('/').length;
  const modules = path.resolve(library, ...Array<string>(depth).fill('..'));
  return Object.entries(manifest.peerDependencies ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, range]): NpmPeer => {
      const peer = path.join(modules, name, 'package.json');
      let installed: string | undefined;
      try {
        installed = (JSON.parse(readFileSync(peer, 'utf8')) as { version?: string }).version;
      } catch {
        // not installed
      }
      return {
        name,
        range,
        optional: manifest.peerDependenciesMeta?.[name]?.optional === true,
        ...(installed ? { installed } : {}),
      };
    });
}

/** `pnpm view <spec> <field> --json` answer, parsed. `undefined` for an empty answer (pnpm prints nothing when the field is empty). */
async function viewJson(
  root: string,
  spec: string,
  field: string,
  options: NpmOptions,
): Promise<Result<unknown, NpmFailure>> {
  const result = await pnpm(
    options,
    ['view', spec, field, '--json', '--config.fetch-retries=1'],
    root,
    options.timeoutMs ?? VIEW_TIMEOUT_MS,
  );
  if ('spawnError' in result) return err(PNPM_MISSING);
  if (result.code !== 0) {
    return err(await classifyIn(root, combined(result), result.code, options));
  }
  const text = result.stdout.trim();
  if (text === '') return ok(undefined);
  try {
    return ok(JSON.parse(text));
  } catch {
    return err({ reason: 'other', message: `pnpm view ${spec} did not answer with JSON.` });
  }
}

/**
 * The exact versions to install for the extra packages asked for: for each, the range `package@version`
 * declares when it is a peer (any version when it is not), then the newest stable version in that range
 * that is old enough for the minimum release age. Nothing is installed.
 */
async function resolveExtraPins(
  root: string,
  packageSpec: string,
  names: readonly string[],
  options: NpmOptions,
): Promise<Result<string[], NpmFailure>> {
  if (names.length === 0) return ok([]);
  const declared = await viewJson(root, packageSpec, 'peerDependencies', options);
  if (!declared.ok) return declared;
  const ranges = z.record(z.string(), z.string()).safeParse(declared.value ?? {});
  const mainName = packageSpec.slice(0, packageSpec.lastIndexOf('@'));
  const pins: string[] = [];
  for (const name of [...new Set(names)].sort()) {
    const checked = checkPackageName(name);
    if (!checked.ok) return err({ reason: 'invalid-input', message: checked.error });
    if (name === mainName) {
      return err({ reason: 'invalid-input', message: `${name} is the package itself.` });
    }
    const range = (ranges.success ? ranges.data[name] : undefined) ?? '*';
    const matching = await viewJson(root, `${name}@${range}`, 'version', options);
    if (!matching.ok) return matching;
    const inRange = z.union([z.string(), z.array(z.string())]).safeParse(matching.value ?? []).data;
    const satisfying = new Set(typeof inRange === 'string' ? [inRange] : (inRange ?? []));
    const listed = await listNpmVersions(root, name, options);
    if (!listed.ok) return listed;
    const pick = listed.value.versions.find(
      (candidate) => satisfying.has(candidate.version) && !candidate.tooNew,
    );
    if (!pick) {
      return err({
        reason: satisfying.size > 0 ? 'too-new' : 'unknown-version',
        message: `No version of ${name} in ${range} can be installed${
          satisfying.size > 0
            ? `: they are all younger than pnpm's minimum release age (${listed.value.minimumReleaseAge})`
            : ''
        }.`,
      });
    }
    pins.push(`${name}@${pick.version}`);
  }
  return ok(pins);
}

/**
 * Installs `package@version` for the design system `name`, the one way the npm source gets its library
 * (ADR 34 decision 8). Checks first that the version exists and is old enough for the minimum release age
 * (`too-new` otherwise, with nothing touched). Then, in `design-systems/<name>/` (a new draft with a
 * `package.json` of its own, or a saved npm design system that is being upgraded), runs
 * `pnpm add <package>@<version>`: exact, because the workspace saves exact versions; with install scripts
 * left blocked (pnpm 11 would otherwise fail the install; the packages that wanted one are returned in
 * `ignoredBuilds`); and with the user's own `.npmrc`.
 *
 * pnpm changes the root `pnpm-lock.yaml`, and writes `allowBuilds` placeholders into `pnpm-workspace.yaml`.
 * The placeholders are removed again, so the team's policy file is never changed by Screen Builder; the
 * lockfile and the folder are kept as pnpm left them until {@link acceptNpmInstall} (saved) or
 * {@link cancelNpmInstall}. A failed install restores everything itself.
 */
export async function installNpmPackage(
  request: NpmInstallRequest,
  options: NpmOptions = {},
): Promise<Result<NpmInstalled, NpmFailure>> {
  const { root, name } = request;
  if (!DESIGN_SYSTEM_NAME.test(name)) {
    return err({ reason: 'invalid-input', message: `"${name}" is not a design system name.` });
  }
  const pkg = checkPackageName(request.package);
  if (!pkg.ok) return err({ reason: 'invalid-input', message: pkg.error });
  const version = checkExactVersion(request.version);
  if (!version.ok) return err({ reason: 'invalid-input', message: version.error });

  const dir = designSystemFolder(root, name);
  let upgrade = false;
  let previousVersion: string | undefined;
  if (existsSync(path.join(dir, DESIGN_SYSTEM_FILE))) {
    const saved = readDesignSystem(dir);
    if (!saved.ok) return err({ reason: 'conflict', message: saved.error });
    const { source } = saved.value;
    if (source.kind !== 'npm' || source.package !== pkg.value) {
      return err({
        reason: 'conflict',
        message: `design-systems/${name} already exists and is not an install of ${pkg.value}. Pick another name.`,
      });
    }
    upgrade = true;
    previousVersion = source.version;
  } else if (existsSync(dir) && !readSnapshot(root, name)) {
    return err({
      reason: 'conflict',
      message: `design-systems/${name} already exists. Pick another name.`,
    });
  }

  // Before anything is touched: the version must exist and be old enough
  const listed = await listNpmVersions(root, pkg.value, { ...options, prereleases: true });
  if (!listed.ok) return listed;
  const found = listed.value.versions.find((candidate) => candidate.version === version.value);
  if (!found) {
    return err({
      reason: 'unknown-version',
      message: `${pkg.value} has no version ${version.value}.`,
    });
  }
  if (found.tooNew) {
    return err({
      reason: 'too-new',
      message: `${pkg.value}@${version.value} was published ${found.published ?? 'recently'}, which is younger than pnpm's minimum release age (${listed.value.minimumReleaseAge}): it is too new to install. Pick an older version, or change the policy in pnpm-workspace.yaml yourself.`,
    });
  }

  // Extra packages the person asked for, pinned before anything is touched
  const extraPins = await resolveExtraPins(
    root,
    `${pkg.value}@${version.value}`,
    request.alsoInstall ?? [],
    options,
  );
  if (!extraPins.ok) return extraPins;

  // A draft that was never saved (the person came back) starts again from a clean repository
  if (!upgrade && existsSync(dir)) await cancelNpmInstall(root, name, options);
  if (upgrade && readSnapshot(root, name)) await cancelNpmInstall(root, name, options);
  takeSnapshot(root, name, {
    kind: upgrade ? 'upgrade' : 'draft',
    package: pkg.value,
    ...(previousVersion ? { previousVersion } : {}),
  });
  const workspaceBefore = readWorkspaceFile(root);
  const rollback = async (): Promise<void> => {
    await cancelNpmInstall(root, name, options);
  };

  if (!upgrade) writeDraftManifest(dir, name);
  const result = await pnpm(
    options,
    [
      'add',
      `${pkg.value}@${version.value}`,
      ...extraPins.value,
      '--config.strict-dep-builds=false',
    ],
    dir,
    options.timeoutMs ?? INSTALL_TIMEOUT_MS,
  );
  if ('spawnError' in result) {
    await rollback();
    return err(PNPM_MISSING);
  }
  const output = combined(result);
  // pnpm writes placeholders for packages with build scripts into pnpm-workspace.yaml; the policy stays the team's
  writeWorkspaceFile(root, workspaceBefore);
  if (result.code !== 0) {
    const failure = await classifyIn(root, output, result.code, options);
    await rollback();
    return err({ ...failure, lines: scrubOutputLines(output) });
  }

  const link = path.join(dir, 'node_modules', pkg.value);
  let library: string;
  let installed: string;
  try {
    library = realpathSync(link);
    installed =
      (
        JSON.parse(readFileSync(path.join(library, 'package.json'), 'utf8')) as {
          version?: string;
        }
      ).version ?? '';
  } catch {
    await rollback();
    return err({
      reason: 'other',
      message: `pnpm finished, but ${pkg.value} is not in design-systems/${name}/node_modules.`,
      lines: scrubOutputLines(output),
    });
  }
  if (installed !== version.value) {
    await rollback();
    return err({
      reason: 'other',
      message: `pnpm installed ${pkg.value}@${installed}, not the ${version.value} that was asked for.`,
      lines: scrubOutputLines(output),
    });
  }
  return ok({
    dir,
    library,
    version: installed,
    upgrade,
    ...(previousVersion ? { previousVersion } : {}),
    ignoredBuilds: parseIgnoredBuilds(output),
    peers: readPeers(library, pkg.value),
    dependencies: Object.keys(
      (
        JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
          dependencies?: Record<string, string>;
        }
      ).dependencies ?? {},
    ),
    lines: scrubOutputLines(output),
  });
}
