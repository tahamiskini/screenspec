/**
 * Writes the files of a design system folder (ADR 34): `design-system.json`, `package.json` and
 * `tsconfig.json`. Node only. The dev API's save route and `screen-builder create-adapter` share it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { DesignSystemFile } from '@screen-builder/catalog';
import { formatJson } from './format-json.ts';
import { cloneFolder, DESIGN_SYSTEM_FILE } from './library.ts';

export { formatJson } from './format-json.ts';

const ADAPTER_PACKAGE = path.resolve(import.meta.dirname, '../package.json');

/** Imports resolve as a bundler does it, like extraction and the checks: many libraries' types need it. */
const TSCONFIG = {
  extends: '../../tsconfig.base.json',
  compilerOptions: { lib: ['ES2024', 'DOM'], module: 'ESNext', moduleResolution: 'Bundler' },
  include: ['*.ts', '*.tsx'],
};

/** A design system's name: also its folder name and the name its screens and catalogs carry. */
export const DESIGN_SYSTEM_NAME = /^[a-z][a-z0-9-]{0,63}$/;

/** The `package.json` dependency on the library: a link to its folder or clone, or its exact npm version. */
function libraryDependency(dir: string, file: DesignSystemFile): string {
  const { source } = file;
  if (source.kind === 'folder') return `link:${source.path}`;
  if (source.kind === 'npm') return source.version;
  const relative = path.relative(path.resolve(dir), cloneFolder(dir)).split(path.sep).join('/');
  return `link:${relative}`;
}

/** The `package.json` of a new design system folder, before it has a library: only the adapter's own dependencies. */
function newManifest(name: string) {
  const adapter = JSON.parse(readFileSync(ADAPTER_PACKAGE, 'utf8')) as {
    dependencies: Record<string, string>;
  };
  return {
    name: `@screen-builder/design-system-${name}`,
    version: '0.0.0',
    private: true,
    type: 'module',
    description: `The ${name} design system, described only by design-system.json (ADR 34)`,
    license: 'MIT',
    scripts: { typecheck: 'tsc --noEmit -p .' },
    dependencies: {
      '@screen-builder/adapter-generic': 'workspace:*',
      '@screen-builder/catalog': 'workspace:*',
      '@types/react': adapter.dependencies['@types/react'],
      react: adapter.dependencies.react,
    },
  };
}

/**
 * Writes the `package.json` of a new design system folder with no library in it yet, so `pnpm add <package>`
 * can run there (the npm source, ADR 34 decision 8). Creates `dir`; keeps a `package.json` already there.
 */
export function writeDraftManifest(dir: string, name: string): void {
  mkdirSync(dir, { recursive: true });
  const target = path.join(dir, 'package.json');
  if (!existsSync(target)) writeFileSync(target, formatJson(newManifest(name)));
}

/** Writes `package.json` for a new folder, or keeps the existing one and updates only the library's link. */
function writePackageJson(dir: string, name: string, packageName: string, file: DesignSystemFile) {
  const target = path.join(dir, 'package.json');
  const library = libraryDependency(dir, file);
  const existing = existsSync(target)
    ? (JSON.parse(readFileSync(target, 'utf8')) as {
        dependencies?: Record<string, string>;
      } & Record<string, unknown>)
    : undefined;
  const next = existing ?? newManifest(name);
  const dependencies = { ...next.dependencies, [packageName]: library };
  const sorted = Object.fromEntries(
    Object.entries(dependencies).sort(([a], [b]) => a.localeCompare(b)),
  );
  const text = formatJson({ ...next, dependencies: sorted });
  if (!existsSync(target) || readFileSync(target, 'utf8') !== text) writeFileSync(target, text);
}

/**
 * Writes `design-system.json`, then `package.json` and `tsconfig.json` when absent (an existing
 * `package.json` only gets the library's dependency kept current), into `dir`, which is created. Never
 * writes `frame.tsx`, `adapter.ts`, `props.ts` or `components.ts`.
 */
export function writeDesignSystemFolder(
  dir: string,
  name: string,
  packageName: string,
  file: DesignSystemFile,
): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, DESIGN_SYSTEM_FILE), formatJson(file));
  writePackageJson(dir, name, packageName, file);
  const tsconfig = path.join(dir, 'tsconfig.json');
  if (!existsSync(tsconfig)) writeFileSync(tsconfig, formatJson(TSCONFIG));
}
