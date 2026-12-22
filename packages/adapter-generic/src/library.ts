import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type DesignSystemFile, err, ok, type Result } from '@screen-builder/catalog';
import { readCloneCommit } from './git.ts';
import { describeGitUrl } from './git-url.ts';
import { parseDesignSystem } from './schema.ts';

/** The file a design system folder is described by. */
export const DESIGN_SYSTEM_FILE = 'design-system.json';

/**
 * Reads and parses `<dir>/design-system.json`. A missing file, invalid JSON and a file that doesn't match
 * the format are errors as values, with the field named, e.g. `components[2].name: ...`.
 */
export function readDesignSystem(dir: string): Result<DesignSystemFile, string> {
  const file = path.join(dir, DESIGN_SYSTEM_FILE);
  if (!existsSync(file)) return err(`There is no ${DESIGN_SYSTEM_FILE} in ${dir}.`);
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return err(
      `${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const parsed = parseDesignSystem(json);
  return parsed.ok ? ok(parsed.value) : err(`${file} is not valid:\n${parsed.error}`);
}

/** The library folder of a folder source: absolute as written, or relative to the design system folder. */
export function resolveFolder(dir: string, folder: string): string {
  return path.resolve(dir, folder);
}

/** Where git sources are cloned, relative to the repository root. Gitignored (ADR 36 decision 4). */
export const SOURCES_FOLDER = '.screen-builder/sources';

/** The clone of a git source: `<root>/.screen-builder/sources/<name>`, for the design system folder `dir`. */
export function cloneFolder(dir: string): string {
  const resolved = path.resolve(dir);
  return path.join(resolved, '../..', SOURCES_FOLDER, path.basename(resolved));
}

/** Where a newer tag is cloned while its upgrade is being looked at: `<clone>.next`. */
export function stagedCloneFolder(dir: string): string {
  return `${cloneFolder(dir)}.next`;
}

/** What to run when a git source's clone isn't there. */
export const fetchHint = (name: string): string => `run \`pnpm cli fetch --ds ${name}\``;

/**
 * The folder a design system's library is read from. A folder source: its path. A git source: the clone
 * at the recorded commit, which is the staged one (`<clone>.next`) while an upgrade waits for approval;
 * throws a message that says to {@link fetchHint} when neither is there or the clone is at another commit.
 * An npm source: `node_modules/<package>`.
 */
export function libraryFolder(dir: string, file: DesignSystemFile): string {
  const { source } = file;
  if (source.kind === 'folder') return resolveFolder(dir, source.path);
  if (source.kind === 'npm') return path.join(dir, 'node_modules', source.package);
  const name = path.basename(path.resolve(dir));
  const candidates = [stagedCloneFolder(dir), cloneFolder(dir)];
  const found = candidates.find((candidate) => readCloneCommit(candidate) === source.commit);
  if (found) return found;
  const where = `${describeGitUrl(source.url)}@${source.ref}`;
  const present = candidates.find((candidate) => existsSync(candidate));
  const at = present ? readCloneCommit(present) : undefined;
  throw new Error(
    at
      ? `The clone of ${where} is at ${at.slice(0, 8)}, but design-systems/${name}/design-system.json records ${source.commit.slice(0, 8)}: ${fetchHint(name)}.`
      : `The clone of ${where} is missing: ${fetchHint(name)}.`,
  );
}

function readPackageJson(folder: string): { name?: string; version?: string } {
  const file = path.join(folder, 'package.json');
  if (!existsSync(file)) throw new Error(`There is no package.json in ${folder}.`);
  return JSON.parse(readFileSync(file, 'utf8')) as { name?: string; version?: string };
}

/**
 * The library's package name: the `package` of an npm source, or the `name` in the package.json of a
 * folder source. Throws when the folder has no package.json or it has no name.
 */
export function libraryPackage(dir: string, file: DesignSystemFile): string {
  if (file.source.kind === 'npm') return file.source.package;
  const folder = libraryFolder(dir, file);
  const { name } = readPackageJson(folder);
  if (!name) throw new Error(`${path.join(folder, 'package.json')} has no "name".`);
  return name;
}

/**
 * The version of a library folder, which has no published one: its package.json `version`, a dash and 8
 * hex characters of a SHA-256 over its TypeScript files (`.ts`, `.tsx`, `.d.ts`; relative path and
 * contents, in path order, without `node_modules` and dot-folders), so a change shows as a new version.
 */
export function folderVersion(folder: string): string {
  const { version } = readPackageJson(folder);
  if (!version) throw new Error(`${path.join(folder, 'package.json')} has no "version".`);
  const hash = createHash('sha256');
  for (const file of typeScriptFiles(folder).sort()) {
    hash
      .update(`${file}\0`)
      .update(readFileSync(path.join(folder, file)))
      .update('\0');
  }
  return `${version}-${hash.digest('hex').slice(0, 8)}`;
}

function typeScriptFiles(folder: string, relative = ''): string[] {
  return readdirSync(path.join(folder, relative), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
    const file = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return typeScriptFiles(folder, file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

/**
 * The version of a git source's clone: its package.json `version`, a dash and the first 8 characters of the
 * commit it was cloned at, so a new commit shows as a new version.
 */
export function gitVersion(folder: string, commit: string): string {
  const { version } = readPackageJson(folder);
  if (!version) throw new Error(`${path.join(folder, 'package.json')} has no "version".`);
  return `${version}-${commit.slice(0, 8)}`;
}

/** The version a design system's catalog is pinned to now, whatever its source. Throws when the library can't be read. */
export function libraryVersion(dir: string, file: DesignSystemFile): string {
  const { source } = file;
  if (source.kind === 'npm') return installedVersion(dir, source.package);
  const folder = libraryFolder(dir, file);
  return source.kind === 'git' ? gitVersion(folder, source.commit) : folderVersion(folder);
}

/** The `source` a catalog records for a design system: `folder:<path>`, `npm:<package>` or `git:<url>@<tag>`. */
export function catalogSource(file: DesignSystemFile): string {
  const { source } = file;
  if (source.kind === 'folder') return `folder:${source.path}`;
  if (source.kind === 'npm') return `npm:${source.package}`;
  return `git:${describeGitUrl(source.url)}@${source.ref}`;
}

/** The installed version of an npm source, read from `<dir>/node_modules/<package>/package.json`. */
export function installedVersion(dir: string, packageName: string): string {
  const folder = path.join(dir, 'node_modules', packageName);
  if (!existsSync(path.join(folder, 'package.json'))) {
    throw new Error(
      `${packageName} is not installed in design-systems/${path.basename(path.resolve(dir))}/node_modules: run \`pnpm install\`.`,
    );
  }
  const { version } = readPackageJson(folder);
  if (!version) throw new Error(`The installed ${packageName} has no "version".`);
  return version;
}
