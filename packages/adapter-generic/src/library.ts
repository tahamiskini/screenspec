import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type DesignSystemFile, err, ok, type Result } from '@screen-builder/catalog';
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
  const folder = resolveFolder(dir, file.source.path);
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

/** The installed version of an npm source, read from `<dir>/node_modules/<package>/package.json`. */
export function installedVersion(dir: string, packageName: string): string {
  const { version } = readPackageJson(path.join(dir, 'node_modules', packageName));
  if (!version) throw new Error(`The installed ${packageName} has no "version".`);
  return version;
}
