import { existsSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkGitUrl,
  cloneFolder,
  describeGitUrl,
  folderVersion,
  gitVersion,
  libraryFolder,
  libraryPackage,
  libraryVersion,
  parseDesignSystem,
  readDesignSystem,
  stagedCloneFolder,
} from '@screen-builder/adapter-generic';
import {
  type CloneInstall,
  cloneAt,
  type GitFailure,
  type GitOptions,
  installCloneDependencies,
  listTags,
  promoteClone,
} from '@screen-builder/adapter-generic/git';
import { inspectLibrary, readPackageEntries } from '@screen-builder/adapter-generic/inspect';
import {
  acceptNpmInstall,
  cancelNpmInstall,
  installNpmPackage,
  listNpmVersions,
  type NpmFailure,
  type NpmOptions,
} from '@screen-builder/adapter-generic/npm';
import { openDecisionCounts, openDecisions } from '@screen-builder/adapter-generic/suggest';
import { DESIGN_SYSTEM_NAME, writeDesignSystemFolder } from '@screen-builder/adapter-generic/write';
import {
  type Catalog,
  type DesignSystemFile,
  type Result,
  stableStringify,
} from '@screen-builder/catalog';
import { checkDesignSystem } from '@screen-builder/cli/check';
import {
  findDesignSystems,
  loadGenericSource,
  regenerate,
} from '@screen-builder/cli/design-systems';
import { runExtract, writeCatalog } from '@screen-builder/cli/extract';
import { pathFrom } from '@screen-builder/cli/paths';
import { loadStorybook } from '@screen-builder/cli/storybook';
import { checkUpgrade, formatUpgrade } from '@screen-builder/cli/upgrade';
import { listCatalogIds, readCatalog } from '@screen-builder/screens-store';
import { z } from 'zod';
import type {
  CheckResponse,
  DesignSystemDetail,
  DesignSystemSummary,
  DesignSystemsError,
  DiffResponse,
  DraftResponse,
  GitCloneResponse,
  GitErrorCode,
  GitTagsResponse,
  InspectResponse,
  LinkResponse,
  NpmCancelResponse,
  NpmErrorCode,
  NpmInstallResponse,
  NpmVersionsResponse,
  SaveResponse,
  StartFrameResponse,
  SummaryStatus,
} from '../src/design-systems-api.ts';
import type { ApiResponse } from '../src/dev-api.ts';
import {
  createDraftWorkspace,
  type DraftWorkspace,
  extractDraft,
  linkModules,
} from './draft-workspace.ts';
import type { Installer } from './install.ts';
import { moduleFiles } from './module-files.ts';

/** Everything the handlers read, write or run, so a test can point them at a temporary repository. */
export interface DesignSystemsEnv {
  /** The repository root: `design-systems/` and `catalogs/` are in it. */
  readonly root: string;
  readonly catalogsDir: string;
  readonly screensDir: string;
  /** Installs a saved design system folder's dependencies. */
  readonly installer: Installer;
  /** Reads a Storybook project folder. Defaults to the CLI's reader. */
  readonly readStorybook?: typeof loadStorybook;
  /**
   * Called with a library folder the wizard linked, so the dev server may serve its files to the live
   * preview (`/@fs/`). Absent in tests.
   */
  readonly allowFolder?: (folder: string) => void;
  /** Options for every git command (ADR 36). Tests point git at an isolated configuration and a credential helper. */
  readonly git?: GitOptions;
  /** Installs a clone's runtime dependencies. Defaults to `pnpm install` inside the clone. */
  readonly installClone?: (dir: string) => Promise<CloneInstall>;
  /** How pnpm is run for the npm routes (ADR 34 decision 8) and what time it is. Tests inject a fake pnpm and a fixed clock. */
  readonly npm?: NpmOptions;
}

/** Names the routes use for themselves, which a design system can't have. */
const RESERVED = new Set(['link', 'inspect', 'draft', 'check', 'git', 'npm']);

function fail(status: number, code: DesignSystemsError['code'], message: string): ApiResponse {
  return { status, body: { code, message } satisfies DesignSystemsError };
}

const ok200 = (body: unknown): ApiResponse => ({ status: 200, body });

const nameField = z.string();
const pathField = z.string().min(1);
const fileField = z.unknown();
const stringLists = z.record(z.string(), z.array(z.string()));

const linkBody = z.strictObject({ name: nameField, path: pathField });
const gitTagsBody = z.strictObject({ url: z.string() });
const gitCloneBody = z.strictObject({ name: nameField, url: z.string(), tag: z.string().min(1) });
const npmVersionsBody = z.strictObject({
  package: z.string(),
  prereleases: z.boolean().optional(),
});
const npmInstallBody = z.strictObject({
  name: nameField,
  package: z.string(),
  version: z.string(),
  alsoInstall: z.array(z.string()).max(20).optional(),
});
const npmCancelBody = z.strictObject({ name: nameField });
const frameBody = z.strictObject({ text: z.string().min(1).max(20_000) });
const inspectBody = z.strictObject({
  name: nameField,
  path: pathField,
  storybookDir: pathField.optional(),
});
const draftBody = z.strictObject({
  name: nameField,
  file: fileField,
  decisions: z
    .strictObject({
      decidedProps: stringLists.optional(),
      rejectedParts: stringLists.optional(),
      suggestedParts: z
        .array(
          z.strictObject({
            name: z.string(),
            owner: z.string(),
            via: z.enum(['name', 'static']),
            importName: z.string(),
            member: z.string().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});
const checkBody = z.strictObject({ name: nameField, file: fileField });
const saveBody = z.strictObject({ file: fileField });
const diffBody = z.strictObject({ file: fileField.optional() });

function parseBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
): { ok: true; value: z.infer<T> } | { ok: false; response: ApiResponse } {
  if (body === undefined) {
    return { ok: false, response: fail(400, 'invalid_json', 'The body must be JSON.') };
  }
  const parsed = schema.safeParse(body);
  if (parsed.success) return { ok: true, value: parsed.data };
  const message = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
    .join('\n');
  return { ok: false, response: fail(422, 'invalid_body', message) };
}

function parseFile(
  name: string,
  value: unknown,
): { ok: true; file: DesignSystemFile } | { ok: false; response: ApiResponse } {
  const parsed = parseDesignSystem(value);
  return parsed.ok
    ? { ok: true, file: parsed.value }
    : {
        ok: false,
        response: fail(
          422,
          'invalid_file',
          `design-systems/${name}/design-system.json:\n${parsed.error}`,
        ),
      };
}

function checkName(name: string): ApiResponse | undefined {
  if (!DESIGN_SYSTEM_NAME.test(name) || RESERVED.has(name)) {
    return fail(
      400,
      'invalid_name',
      `"${name}" is not a usable name: start with a letter, then lower-case letters, digits and dashes${RESERVED.has(name) ? ` (and not "${name}", which the API uses)` : ''}.`,
    );
  }
  return undefined;
}

const designSystemDir = (env: DesignSystemsEnv, name: string) =>
  path.join(env.root, 'design-systems', name);

const hasFolder = (env: DesignSystemsEnv, name: string) =>
  existsSync(path.join(designSystemDir(env, name), 'design-system.json'));

/** The version part of every catalog id of `name`, newest file first. */
function catalogVersions(env: DesignSystemsEnv, name: string): string[] {
  return listCatalogIds(env.catalogsDir)
    .filter((id) => id.startsWith(`${name}@`))
    .map((id) => ({
      version: id.slice(name.length + 1),
      mtime: statSync(path.join(env.catalogsDir, id, 'catalog.json')).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime)
    .map(({ version }) => version);
}

/**
 * Why a name can't be used for a new design system, or undefined when it is free. An npm install leaves a
 * draft folder (no design-system.json yet) that its own save may fill: `allowDraft`.
 */
function takenReason(env: DesignSystemsEnv, name: string, allowDraft = false): string | undefined {
  if (existsSync(designSystemDir(env, name)) && !(allowDraft && !hasFolder(env, name))) {
    return `design-systems/${name} already exists.`;
  }
  if (catalogVersions(env, name).length > 0) {
    return `There is already a design system named ${name} (a catalog in catalogs/).`;
  }
  return undefined;
}

function resolveUserPath(env: DesignSystemsEnv, text: string): string {
  const expanded =
    text === '~' || text.startsWith('~/') ? path.join(os.homedir(), text.slice(1)) : text;
  return path.resolve(env.root, expanded);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------------------------------------
// The list

function readNewest(env: DesignSystemsEnv, name: string, preferred?: string) {
  const versions = catalogVersions(env, name);
  const version = preferred && versions.includes(preferred) ? preferred : versions[0];
  if (version === undefined) return undefined;
  const catalog = readCatalog(env.catalogsDir, `${name}@${version}`);
  return catalog.ok ? { version, catalog: catalog.value } : undefined;
}

interface Installed {
  readonly version?: string;
  readonly problem?: string;
}

function installedOf(dir: string, file: DesignSystemFile): Installed {
  try {
    return { version: libraryVersion(dir, file) };
  } catch (error) {
    return { problem: errorText(error) };
  }
}

function summarySource(file: DesignSystemFile): DesignSystemSummary['source'] {
  const { source } = file;
  if (source.kind === 'folder') return { kind: 'folder', path: source.path };
  if (source.kind === 'npm')
    return { kind: 'npm', package: source.package, version: source.version };
  return {
    kind: 'git',
    repository: describeGitUrl(source.url),
    url: source.url,
    ref: source.ref,
    commit: source.commit,
  };
}

function summarizeFolder(
  env: DesignSystemsEnv,
  name: string,
  file: DesignSystemFile,
): DesignSystemSummary {
  const dir = designSystemDir(env, name);
  const installed = installedOf(dir, file);
  const newest = readNewest(env, name, installed.version);
  const source = summarySource(file);
  const status: SummaryStatus = installed.problem
    ? 'error'
    : !newest
      ? 'no-catalog'
      : newest.version === installed.version
        ? 'current'
        : 'changed';
  return {
    name,
    builtIn: false,
    source,
    ...(newest ? { catalogVersion: newest.version } : {}),
    ...(installed.version ? { installedVersion: installed.version } : {}),
    components: newest ? Object.keys(newest.catalog.components).length : file.components.length,
    changed: status !== 'current',
    status,
    ...(installed.problem
      ? { message: installed.problem }
      : status === 'no-catalog'
        ? {
            message: `No catalog yet: save the design system again, or run \`pnpm cli extract --ds ${name}\`.`,
          }
        : {}),
  };
}

function list(env: DesignSystemsEnv): DesignSystemSummary[] {
  const found = findDesignSystems(env.root);
  const builtIn = [
    ...new Set(listCatalogIds(env.catalogsDir).map((id) => id.slice(0, id.indexOf('@')))),
  ]
    .filter((name) => !(name in found))
    .sort()
    .flatMap((name): DesignSystemSummary[] => {
      const newest = readNewest(env, name);
      if (!newest) return [];
      return [
        {
          name,
          builtIn: true,
          source: { kind: 'catalog', label: newest.catalog.designSystem.source },
          catalogVersion: newest.version,
          components: Object.keys(newest.catalog.components).length,
          changed: false,
          status: 'current',
        },
      ];
    });
  const folders = Object.entries(found).flatMap(([name, { file }]): DesignSystemSummary[] => {
    if (!file.ok) {
      return [
        {
          name,
          builtIn: false,
          source: { kind: 'catalog', label: 'unreadable' },
          components: 0,
          changed: false,
          status: 'error',
          message: file.error,
        },
      ];
    }
    return file.value.listed === false ? [] : [summarizeFolder(env, name, file.value)];
  });
  return [...builtIn, ...folders];
}

// ---------------------------------------------------------------------------------------------------------
// link and inspect

function userFolder(env: DesignSystemsEnv, text: string): Result<string, ApiResponse> {
  const folder = resolveUserPath(env, text);
  let isFolder = false;
  try {
    isFolder = statSync(folder).isDirectory();
  } catch {
    // reported below
  }
  if (!isFolder) {
    return { ok: false, error: fail(422, 'not_a_library', `${folder} is not a folder.`) };
  }
  return { ok: true, value: folder };
}

function link(env: DesignSystemsEnv, body: unknown): ApiResponse {
  const parsed = parseBody(linkBody, body);
  if (!parsed.ok) return parsed.response;
  const { name, path: text } = parsed.value;
  const refused = checkName(name);
  if (refused) return refused;
  const taken = takenReason(env, name);
  if (taken) return fail(409, 'name_taken', `${taken} Pick another name.`);

  const folder = userFolder(env, text);
  if (!folder.ok) return folder.error;
  try {
    const response = describeLibrary(env, folder.value, {
      catalogVersion: folderVersion(folder.value),
      sourcePath: pathFrom(designSystemDir(env, name), folder.value, env.root),
    });
    return ok200(response);
  } catch (error) {
    return fail(422, 'not_a_library', errorText(error));
  }
}

/** What `link` and the git `clone` answer for a library folder. Reads package.json and the exports; writes nothing. */
function describeLibrary(
  env: DesignSystemsEnv,
  folder: string,
  pinned: { readonly catalogVersion: string; readonly sourcePath: string },
): LinkResponse {
  const entries = readPackageEntries(folder);
  const first = entries.entries[0];
  env.allowFolder?.(folder);
  return {
    packageName: entries.packageName,
    version: entries.version,
    catalogVersion: pinned.catalogVersion,
    folder,
    sourcePath: pinned.sourcePath,
    exportKeys: entries.exportKeys,
    moduleFiles: moduleFiles(folder),
    ...(first ? { typesEntry: path.relative(folder, first.file) } : {}),
    hasStorybook:
      existsSync(path.join(folder, 'storybook-static', 'index.json')) ||
      existsSync(path.join(folder, '.storybook')),
  };
}

function inspect(env: DesignSystemsEnv, body: unknown): ApiResponse {
  const parsed = parseBody(inspectBody, body);
  if (!parsed.ok) return parsed.response;
  const { name, path: text, storybookDir } = parsed.value;
  const refused = checkName(name);
  if (refused) return refused;
  const folder = userFolder(env, text);
  if (!folder.ok) return folder.error;

  const problems: string[] = [];
  let storybook: Extract<ReturnType<typeof loadStorybook>, { ok: true }>['value'] | undefined;
  if (storybookDir) {
    const read = (env.readStorybook ?? loadStorybook)(resolveUserPath(env, storybookDir));
    if (read.ok) storybook = read.value;
    else problems.push(`Storybook was not read: ${read.error}`);
  }
  try {
    const inspected = inspectLibrary(folder.value, {
      ...(storybook ? { storybook: storybook.components } : {}),
    });
    const response: InspectResponse = {
      ...inspected,
      problems: [...inspected.problems, ...problems],
    };
    return ok200(response);
  } catch (error) {
    return fail(422, 'not_a_library', errorText(error));
  }
}

// ---------------------------------------------------------------------------------------------------------
// git (ADR 36 decision 4)

const GIT_CODES: Readonly<Record<GitFailure['reason'], GitErrorCode>> = {
  'no-credentials': 'git_no_credentials',
  refused: 'git_refused',
  'not-found': 'git_not_found',
  'unknown-ref': 'git_unknown_ref',
  'tag-moved': 'git_tag_moved',
  network: 'git_network',
  'invalid-url': 'git_invalid_url',
  'git-missing': 'git_missing',
  other: 'git_other',
};

/** A git failure as a 422 whose code is the classified reason; the message holds no credentials. */
function gitFailure(failure: GitFailure): ApiResponse {
  return fail(422, GIT_CODES[failure.reason], failure.message);
}

async function gitTags(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(gitTagsBody, body);
  if (!parsed.ok) return parsed.response;
  const tags = await listTags(parsed.value.url, env.git);
  if (!tags.ok) return gitFailure(tags.error);
  const response: GitTagsResponse = { tags: tags.value };
  return ok200(response);
}

async function gitClone(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(gitCloneBody, body);
  if (!parsed.ok) return parsed.response;
  const { name, tag } = parsed.value;
  const refused = checkName(name);
  if (refused) return refused;
  const checked = checkGitUrl(parsed.value.url);
  if (!checked.ok) return fail(422, 'git_invalid_url', checked.error);
  const url = checked.value;

  const dir = designSystemDir(env, name);
  // A saved design system keeps its clone until the person accepts the upgrade: the new one waits beside it
  const staged = hasFolder(env, name);
  if (staged) {
    const saved = readDesignSystem(dir);
    if (!saved.ok) return fail(422, 'invalid_file', saved.error);
    if (saved.value.source.kind !== 'git') {
      return fail(
        409,
        'name_taken',
        `${name} exists and is not a git source: it can't be upgraded from a tag.`,
      );
    }
  } else {
    const taken = takenReason(env, name);
    if (taken) return fail(409, 'name_taken', `${taken} Pick another name.`);
  }
  const target = staged ? stagedCloneFolder(dir) : cloneFolder(dir);

  const cloned = await cloneAt(url, tag, target, env.git);
  if (!cloned.ok) return gitFailure(cloned.error);
  const install = await (env.installClone ?? installCloneDependencies)(target);
  if (!install.ok) {
    // Not usable: drop a staged clone (the saved one is untouched); a new one is replaced on the next try
    if (staged) rmSync(target, { recursive: true, force: true });
    return {
      status: 422,
      body: {
        code: 'install_failed',
        message: `The library was cloned, but installing its dependencies failed. Fix the problem and try again.`,
        install,
      },
    };
  }
  try {
    const git = { url, ref: tag, commit: cloned.value.commit };
    const response: GitCloneResponse = {
      ...describeLibrary(env, target, {
        catalogVersion: gitVersion(target, git.commit),
        sourcePath: pathFrom(dir, cloneFolder(dir), env.root),
      }),
      git,
      commit: git.commit,
      staged,
      install,
    };
    return ok200(response);
  } catch (error) {
    return fail(422, 'not_a_library', errorText(error));
  }
}

// ---------------------------------------------------------------------------------------------------------
// npm (ADR 34 decision 8)

const NPM_CODES: Readonly<Record<NpmFailure['reason'], NpmErrorCode>> = {
  'invalid-input': 'npm_invalid',
  'not-found': 'npm_not_found',
  unauthorized: 'npm_unauthorized',
  network: 'npm_network',
  'too-new': 'npm_too_new',
  'unknown-version': 'npm_unknown_version',
  'pnpm-missing': 'npm_pnpm_missing',
  conflict: 'npm_invalid',
  other: 'npm_other',
};

/** An npm failure as a 422 (409 for a name that is taken) whose code is the classified reason; the message holds no credentials. */
function npmFailure(failure: NpmFailure): ApiResponse {
  const status = failure.reason === 'conflict' ? 409 : 422;
  const code: DesignSystemsError['code'] =
    failure.reason === 'conflict' ? 'name_taken' : NPM_CODES[failure.reason];
  const body = failure.lines
    ? { code, message: failure.message, install: { ok: false, lines: failure.lines } }
    : { code, message: failure.message };
  return { status, body };
}

async function npmVersions(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(npmVersionsBody, body);
  if (!parsed.ok) return parsed.response;
  const listed = await listNpmVersions(env.root, parsed.value.package, {
    ...env.npm,
    ...(parsed.value.prereleases ? { prereleases: true } : {}),
  });
  if (!listed.ok) return npmFailure(listed.error);
  const response: NpmVersionsResponse = listed.value;
  return ok200(response);
}

async function npmInstall(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(npmInstallBody, body);
  if (!parsed.ok) return parsed.response;
  const { name } = parsed.value;
  const refused = checkName(name);
  if (refused) return refused;
  // A saved design system is upgraded in place; a draft that was never saved is started again
  if (!hasFolder(env, name) && catalogVersions(env, name).length > 0) {
    return fail(
      409,
      'name_taken',
      `There is already a design system named ${name} (a catalog in catalogs/). Pick another name.`,
    );
  }
  const installed = await installNpmPackage(
    {
      root: env.root,
      name,
      package: parsed.value.package,
      version: parsed.value.version,
      ...(parsed.value.alsoInstall ? { alsoInstall: parsed.value.alsoInstall } : {}),
    },
    env.npm,
  );
  if (!installed.ok) return npmFailure(installed.error);
  const { value } = installed;
  try {
    const library = describeLibrary(env, value.library, {
      catalogVersion: value.version,
      sourcePath: `node_modules/${parsed.value.package}`,
    });
    const response: NpmInstallResponse = {
      ...library,
      npm: { package: parsed.value.package, version: value.version },
      install: { ok: true, lines: value.lines },
      ignoredBuilds: value.ignoredBuilds,
      peers: value.peers,
      dependencies: value.dependencies,
      upgrade: value.upgrade,
      ...(value.previousVersion ? { previousVersion: value.previousVersion } : {}),
    };
    return ok200(response);
  } catch (error) {
    // Installed, but not something the wizard can read: leave the repository as it was
    await cancelNpmInstall(env.root, name, env.npm);
    return fail(422, 'not_a_library', errorText(error));
  }
}

/**
 * `POST /<name>/frame { text }`: starts `design-systems/<name>/frame.tsx` (ADR 34 decision 2) with the text the
 * wizard's template gives, in the folder an npm install made (or a saved design system's). It never replaces
 * a `frame.tsx` that is there: the file is the person's.
 */
function startFrame(env: DesignSystemsEnv, name: string, body: unknown): ApiResponse {
  const parsed = parseBody(frameBody, body);
  if (!parsed.ok) return parsed.response;
  const refused = checkName(name);
  if (refused) return refused;
  const dir = designSystemDir(env, name);
  if (!existsSync(path.join(dir, 'package.json'))) {
    return fail(
      404,
      'not_found',
      `design-systems/${name}/ does not exist yet. A folder or git source has none until the last step: create frame.tsx there after saving.`,
    );
  }
  const file = path.join(dir, 'frame.tsx');
  const created = !existsSync(file);
  if (created) writeFileSync(file, parsed.value.text);
  const response: StartFrameResponse = { file, created };
  return ok200(response);
}

async function npmCancel(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(npmCancelBody, body);
  if (!parsed.ok) return parsed.response;
  const refused = checkName(parsed.value.name);
  if (refused) return refused;
  const cancelled = await cancelNpmInstall(env.root, parsed.value.name, env.npm);
  if (!cancelled.ok) return npmFailure(cancelled.error);
  const response: NpmCancelResponse = { cancelled: cancelled.value };
  return ok200(response);
}

// ---------------------------------------------------------------------------------------------------------
// draft and check

/** Builds the draft in a temporary workspace, runs `use` on it, and always deletes the workspace. */
async function withDraft<T>(
  env: DesignSystemsEnv,
  name: string,
  file: DesignSystemFile,
  use: (workspace: DraftWorkspace) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; response: ApiResponse }> {
  const workspace = createDraftWorkspace(designSystemDir(env, name), name, file);
  if (!workspace.ok) {
    return { ok: false, response: fail(422, 'not_a_library', workspace.error) };
  }
  try {
    return { ok: true, value: await use(workspace.value) };
  } finally {
    workspace.value.cleanup();
  }
}

async function draft(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(draftBody, body);
  if (!parsed.ok) return parsed.response;
  const { name, decisions } = parsed.value;
  const refused = checkName(name);
  if (refused) return refused;
  const file = parseFile(name, parsed.value.file);
  if (!file.ok) return file.response;

  const built = await withDraft(env, name, file.file, (workspace) =>
    extractDraft(workspace, file.file),
  );
  if (!built.ok) return built.response;
  if (!built.value.ok) return fail(422, 'extract_failed', built.value.error);
  const { catalog, report, raw } = built.value.value;
  const input = {
    file: file.file,
    defs: Object.fromEntries(raw.map((def) => [def.name, def])),
    ...decisions,
  };
  const response: DraftResponse = {
    catalog,
    report,
    openDecisions: openDecisions(input),
    openDecisionCounts: openDecisionCounts(input),
  };
  return ok200(response);
}

async function check(env: DesignSystemsEnv, body: unknown): Promise<ApiResponse> {
  const parsed = parseBody(checkBody, body);
  if (!parsed.ok) return parsed.response;
  const { name } = parsed.value;
  const refused = checkName(name);
  if (refused) return refused;
  const file = parseFile(name, parsed.value.file);
  if (!file.ok) return file.response;

  const checked = await withDraft(env, name, file.file, async (workspace) => {
    const extracted = await extractDraft(workspace, file.file);
    if (!extracted.ok) return extracted;
    return checkDesignSystem(workspace.root, name, workspace.catalogsDir);
  });
  if (!checked.ok) return checked.response;
  if (!checked.value.ok) return fail(422, 'extract_failed', checked.value.error);
  const response: CheckResponse = checked.value.value;
  return ok200(response);
}

// ---------------------------------------------------------------------------------------------------------
// One design system: read, save, diff

function detail(env: DesignSystemsEnv, name: string): ApiResponse {
  const refused = checkName(name);
  if (refused) return refused;
  const dir = designSystemDir(env, name);
  if (!hasFolder(env, name)) {
    return fail(
      404,
      'not_found',
      catalogVersions(env, name).length > 0
        ? `${name} is a built-in design system. It can't be edited.`
        : `There is no design system named ${name}.`,
    );
  }
  const file = readDesignSystem(dir);
  if (!file.ok) return fail(422, 'invalid_file', file.error);
  const summary = summarizeFolder(env, name, file.value);
  let packageName: string | undefined;
  try {
    packageName = libraryPackage(dir, file.value);
  } catch {
    // the status says why
  }
  let library: string | undefined;
  try {
    if (file.value.source.kind !== 'npm') library = libraryFolder(dir, file.value);
  } catch {
    // the status says why
  }
  const response: DesignSystemDetail = {
    name,
    file: file.value,
    ...(packageName ? { packageName } : {}),
    ...(library ? { libraryFolder: library } : {}),
    hasFrame: existsSync(path.join(dir, 'frame.tsx')),
    hasAdapter: existsSync(path.join(dir, 'adapter.ts')),
    ...(summary.installedVersion ? { installedVersion: summary.installedVersion } : {}),
    ...(summary.catalogVersion ? { catalogVersion: summary.catalogVersion } : {}),
    status: summary.status,
    ...(summary.message ? { message: summary.message } : {}),
  };
  return ok200(response);
}

async function save(env: DesignSystemsEnv, name: string, body: unknown): Promise<ApiResponse> {
  const refused = checkName(name);
  if (refused) return refused;
  const parsed = parseBody(saveBody, body);
  if (!parsed.ok) return parsed.response;
  const file = parseFile(name, parsed.value.file);
  if (!file.ok) return file.response;

  const dir = designSystemDir(env, name);
  const created = !hasFolder(env, name);
  if (created) {
    const taken = takenReason(env, name, file.file.source.kind === 'npm');
    if (taken) return fail(409, 'name_taken', `${taken} Pick another name.`);
  }
  let library: string;
  let packageName: string;
  try {
    library = libraryFolder(dir, file.file);
    packageName = readPackageEntries(library).packageName;
    if (file.file.source.kind === 'npm') {
      const installed = libraryVersion(dir, file.file);
      if (installed !== file.file.source.version) {
        return fail(
          422,
          'invalid_file',
          `design-system.json says ${file.file.source.package}@${file.file.source.version}, but ${installed} is installed: finish the upgrade to ${installed} (or cancel it) on the design system's page.`,
        );
      }
    }
  } catch (error) {
    return fail(422, 'not_a_library', errorText(error));
  }

  // Everything below stays inside design-systems/<name>/ and catalogs/<name>@<version>/
  writeDesignSystemFolder(dir, name, packageName, file.file);
  if (file.file.source.kind === 'git') {
    // The accepted upgrade's clone becomes the clone; `library` is where it is now
    promoteClone(stagedCloneFolder(dir), cloneFolder(dir));
    library = libraryFolder(dir, file.file);
  }
  const generated = regenerate(dir);
  if (!generated.ok) return fail(422, 'invalid_file', generated.error);

  const install = await env.installer({
    root: env.root,
    packageName: `@screen-builder/design-system-${name}`,
  });
  if (!install.ok) {
    return {
      status: 422,
      body: {
        code: 'install_failed',
        message: 'pnpm install failed. The folder was written; fix the problem and save again.',
        install,
      },
    };
  }
  // Without it the library isn't in the folder's node_modules yet, whatever pnpm reported
  linkModules(dir, packageName, library);
  // Saved: an npm install that waited for this has been accepted
  if (file.file.source.kind === 'npm') acceptNpmInstall(env.root, name);

  const extracted = await extractSaved(env, dir);
  if (!extracted.ok) return fail(422, 'extract_failed', extracted.error);
  const checked = await checkDesignSystem(env.root, name, env.catalogsDir);
  if (!checked.ok) return fail(422, 'extract_failed', checked.error);

  const response: SaveResponse = {
    catalogId: extracted.value,
    created,
    results: checked.value.results,
    failed: checked.value.failed,
    install,
    restartNeeded: true,
  };
  return ok200(response);
}

async function extractSaved(env: DesignSystemsEnv, dir: string): Promise<Result<string, string>> {
  try {
    const output = runExtract(await loadGenericSource(dir));
    if (!output.ok) return output;
    const folder = writeCatalog(env.catalogsDir, output.value);
    return { ok: true, value: path.basename(folder) };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

async function diff(env: DesignSystemsEnv, name: string, body: unknown): Promise<ApiResponse> {
  const refused = checkName(name);
  if (refused) return refused;
  const parsed = parseBody(diffBody, body ?? {});
  if (!parsed.ok) return parsed.response;
  if (!hasFolder(env, name))
    return fail(404, 'not_found', `There is no design system named ${name}.`);

  let file: DesignSystemFile;
  if (parsed.value.file === undefined) {
    const saved = readDesignSystem(designSystemDir(env, name));
    if (!saved.ok) return fail(422, 'invalid_file', saved.error);
    file = saved.value;
  } else {
    const given = parseFile(name, parsed.value.file);
    if (!given.ok) return given.response;
    file = given.file;
  }
  const installed = installedOf(designSystemDir(env, name), file);
  const before = readNewest(env, name, installed.version);
  if (!before) {
    return fail(404, 'not_found', `${name} has no catalog to compare with: save it first.`);
  }
  const built = await withDraft(env, name, file, (workspace) => extractDraft(workspace, file));
  if (!built.ok) return built.response;
  if (!built.value.ok) return fail(422, 'extract_failed', built.value.error);

  // As a file holds it (sorted keys), which is how the catalog in catalogs/ was written
  const after = JSON.parse(stableStringify(built.value.value.catalog)) as Catalog;
  const report = await checkUpgrade(env.screensDir, before.catalog, after);
  const response: DiffResponse = {
    before: `${name}@${before.version}`,
    after: `${after.designSystem.name}@${after.designSystem.version}`,
    report,
    lines: formatUpgrade(report),
  };
  return ok200(response);
}

// ---------------------------------------------------------------------------------------------------------

/**
 * Handles `/api/design-systems` requests (ADR 34 decision 5). `subpath` is the part after
 * `/api/design-systems`, e.g. "" or "/link" or "/acme/diff"; `body` is the parsed JSON body, or undefined
 * when there was none or it was not JSON. The caller has already refused writes that don't come from the
 * builder (`guardWrite`). Routes:
 *
 * - `GET ""`: the list. `POST /link`, `/inspect`, `/draft`, `/check`: read, write nothing.
 * - `POST /git/tags { url }`: the repository's tags, or 422 with the classified reason as `code` (ADR 36).
 *   `POST /git/clone { name, url, tag }`: clones into `.screen-builder/sources/` and answers as `link` does.
 * - `POST /npm/versions { package, prereleases? }`: the versions newest first, each with its publish time and
 *   `tooNew` (younger than pnpm's minimum release age), from `pnpm view`. `POST /npm/install { name, package,
 *   version }`: `pnpm add` into the draft `design-systems/<name>/` and answers as `link` does, plus
 *   `ignoredBuilds`, `peers` and the scrubbed log; a failure removes the draft. `POST /npm/cancel { name }`
 *   throws the unsaved install away (ADR 34 decision 8). Failures are 422 with an `npm_*` code.
 * - `GET /<name>`, `PUT /<name>` (writes the folder and the catalog), `POST /<name>/diff`, and
 *   `POST /<name>/frame { text }` (starts a `frame.tsx` in an existing folder, never over one).
 */
export async function handleDesignSystems(
  env: DesignSystemsEnv,
  method: string,
  subpath: string,
  body: unknown,
): Promise<ApiResponse> {
  const segments =
    subpath
      .split('?')[0]
      ?.split('/')
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment)) ?? [];
  const [first, second] = segments;
  const notAllowed = () => fail(405, 'method_not_allowed', `${method} is not supported here.`);

  if (segments.length === 0) return method === 'GET' ? ok200(list(env)) : notAllowed();
  if (segments.length === 2 && first === 'git' && method === 'POST') {
    if (second === 'tags') return gitTags(env, body);
    if (second === 'clone') return gitClone(env, body);
  }
  if (segments.length === 2 && first === 'npm' && method === 'POST') {
    if (second === 'versions') return npmVersions(env, body);
    if (second === 'install') return npmInstall(env, body);
    if (second === 'cancel') return npmCancel(env, body);
  }
  if (segments.length === 1 && first !== undefined) {
    if (method === 'POST' && first === 'link') return link(env, body);
    if (method === 'POST' && first === 'inspect') return inspect(env, body);
    if (method === 'POST' && first === 'draft') return draft(env, body);
    if (method === 'POST' && first === 'check') return check(env, body);
    if (method === 'GET') return detail(env, first);
    if (method === 'PUT') return save(env, first, body);
    return notAllowed();
  }
  if (segments.length === 2 && first !== undefined && second === 'diff' && method === 'POST') {
    return diff(env, first, body);
  }
  if (segments.length === 2 && first !== undefined && second === 'frame' && method === 'POST') {
    return startFrame(env, first, body);
  }
  return fail(404, 'not_found', `There is no route ${method} ${subpath}.`);
}
