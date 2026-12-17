import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** One entry point of a library: a module specifier and the file TypeScript reads for it. */
export interface PackageEntry {
  /** The package name, or `package/subpath`. */
  readonly specifier: string;
  /** The `exports` key (`.`, `./avatar`), or `.` for a package without `exports`. */
  readonly key: string;
  /** Absolute path of the type declaration or source file. */
  readonly file: string;
}

/** What a library folder's package.json says about where its code and styles are. */
export interface PackageEntries {
  readonly packageName: string;
  readonly version: string;
  /** The `exports` keys, or `['.']` for a package without `exports`. */
  readonly exportKeys: readonly string[];
  readonly entries: readonly PackageEntry[];
  /** Module specifiers of the CSS files the package ships. */
  readonly cssFiles: readonly string[];
  /** Entry points that could not be used, with why. */
  readonly skipped: readonly { readonly entry: string; readonly reason: string }[];
}

interface PackageJson {
  name?: string;
  version?: string;
  exports?: unknown;
  types?: string;
  typings?: string;
  main?: string;
  module?: string;
}

/** The conditions to follow in an `exports` target, in order of preference. */
const CONDITIONS = ['types', 'import', 'module', 'default', 'require'];

/** The file a conditional `exports` target points to, following the preferred conditions. */
function targetOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(targetOf).find((target) => target !== undefined);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const condition of CONDITIONS) {
      if (condition in record) {
        const target = targetOf(record[condition]);
        if (target !== undefined) return target;
      }
    }
  }
  return undefined;
}

const DECLARATION_FOR: Readonly<Record<string, readonly string[]>> = {
  '.js': ['.d.ts', '.ts', '.tsx'],
  '.mjs': ['.d.mts', '.mts'],
  '.cjs': ['.d.cts', '.cts'],
  '.jsx': ['.d.ts', '.tsx'],
};

/** The type file for a built or source file: itself when it is TypeScript, else a sibling declaration. */
function typeFileFor(dir: string, target: string): string | undefined {
  const file = path.resolve(dir, target);
  if (/\.(?:d\.)?[cm]?tsx?$/.test(file)) return existsSync(file) ? file : undefined;
  const ext = path.extname(file);
  const base = file.slice(0, file.length - ext.length);
  return (DECLARATION_FOR[ext] ?? [])
    .map((suffix) => `${base}${suffix}`)
    .find((candidate) => existsSync(candidate));
}

function stripDotSlash(subpath: string): string {
  return subpath.replace(/^\.\/?/, '');
}

/** CSS files in the folder when the package has no `exports` to say which are public. */
function findCss(dir: string, relative = '', depth = 0): string[] {
  if (depth > 3) return [];
  return readdirSync(path.join(dir, relative), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
    const file = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return findCss(dir, file, depth + 1);
    return entry.name.endsWith('.css') ? [file] : [];
  });
}

/**
 * Where a library folder's code is, from its package.json: the `exports` map (each key with a type file
 * is an entry point; `.css` keys are styles), or `types`, `main` and a few conventional files when there is
 * none. Throws when the folder has no package.json, or it has no name or version.
 */
export function readPackageEntries(dir: string): PackageEntries {
  const file = path.join(dir, 'package.json');
  if (!existsSync(file)) throw new Error(`There is no package.json in ${dir}.`);
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as PackageJson;
  if (!pkg.name) throw new Error(`${file} has no "name".`);
  if (!pkg.version) throw new Error(`${file} has no "version".`);
  const packageName = pkg.name;

  const entries: PackageEntry[] = [];
  const cssFiles: string[] = [];
  const skipped: { entry: string; reason: string }[] = [];

  const add = (key: string, target: string | undefined) => {
    const specifier = key === '.' ? packageName : `${packageName}/${stripDotSlash(key)}`;
    if (target === undefined) {
      skipped.push({ entry: key, reason: 'It has no file for this entry point.' });
      return;
    }
    const typeFile = typeFileFor(dir, target);
    if (typeFile) entries.push({ specifier, key, file: typeFile });
    else
      skipped.push({ entry: key, reason: `No type declarations or source found for ${target}.` });
  };

  const exportsField = pkg.exports;
  let exportKeys: string[];
  if (exportsField === undefined) {
    exportKeys = ['.'];
    const main = pkg.types ?? pkg.typings ?? pkg.main ?? pkg.module;
    const guesses = ['index.d.ts', 'src/index.ts', 'src/index.tsx', 'index.ts'];
    const target = main ?? guesses.find((guess) => existsSync(path.join(dir, guess)));
    add('.', target);
    cssFiles.push(...findCss(dir).map((css) => `${packageName}/${css}`));
  } else {
    const map: Record<string, unknown> =
      typeof exportsField === 'object' &&
      exportsField !== null &&
      !Array.isArray(exportsField) &&
      Object.keys(exportsField).some((key) => key.startsWith('.'))
        ? (exportsField as Record<string, unknown>)
        : { '.': exportsField };
    exportKeys = Object.keys(map);
    for (const [key, value] of Object.entries(map)) {
      const target = targetOf(value);
      if (key === './package.json') continue;
      if (key.includes('*')) {
        skipped.push({ entry: key, reason: 'Wildcard entry points are not read.' });
      } else if (key.endsWith('.css') || target?.endsWith('.css')) {
        cssFiles.push(`${packageName}/${stripDotSlash(key)}`);
      } else {
        add(key, target);
      }
    }
  }
  return { packageName, version: pkg.version, exportKeys, entries, cssFiles, skipped };
}
