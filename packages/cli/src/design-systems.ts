import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  type AdapterOverride,
  createGenericSource,
  generateComponentsTs,
  generatePropsTs,
  libraryPackage,
  readDesignSystem,
  stackEmitter,
  withOverride,
} from '@screen-builder/adapter-generic';
import {
  type DesignSystemFile,
  type DesignSystemSource,
  err,
  ok,
  type Result,
  type StackEmitter,
} from '@screen-builder/catalog';

/** A design system folder under `design-systems/`: found, not registered (ADR 34). */
export interface FoundDesignSystem {
  /** Absolute path of `design-systems/<name>`. */
  readonly dir: string;
  /** The parsed `design-system.json`, or why it can't be used. */
  readonly file: Result<DesignSystemFile, string>;
}

/** The folder that holds the design systems, `<root>/design-systems`. */
export function designSystemsFolder(root: string): string {
  return path.join(root, 'design-systems');
}

/** Every `<root>/design-systems/*\/design-system.json`, by design system name (the folder name), sorted. */
export function findDesignSystems(root: string): Record<string, FoundDesignSystem> {
  const folder = designSystemsFolder(root);
  if (!existsSync(folder)) return {};
  const names = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => existsSync(path.join(folder, name, 'design-system.json')))
    .sort();
  return Object.fromEntries(
    names.map((name) => {
      const dir = path.join(folder, name);
      return [name, { dir, file: readDesignSystem(dir) }];
    }),
  );
}

/** The two generated files of a design system, as text. */
export type GeneratedFiles = Readonly<Record<'props.ts' | 'components.ts', string>>;

/**
 * What `props.ts` and `components.ts` should contain now. `components.ts` imports `./frame.tsx` when the
 * folder has one. Fails when the library's package.json can't be read.
 */
export function generatedFiles(
  dir: string,
  file: DesignSystemFile,
): Result<GeneratedFiles, string> {
  let packageName: string;
  try {
    packageName = libraryPackage(dir, file);
  } catch (error) {
    return err(error instanceof Error ? error.message : String(error));
  }
  const hasFrame = existsSync(path.join(dir, 'frame.tsx'));
  return ok({
    'props.ts': generatePropsTs(file, packageName),
    'components.ts': generateComponentsTs(file, packageName, {
      hasFrame,
      name: path.basename(path.resolve(dir)),
    }),
  });
}

/** Writes `props.ts` and `components.ts` into `dir`, only when the content changed. Returns the files written. */
export function regenerate(dir: string): Result<string[], string> {
  const file = readDesignSystem(dir);
  if (!file.ok) return file;
  const generated = generatedFiles(dir, file.value);
  if (!generated.ok) return generated;
  const written: string[] = [];
  for (const [name, text] of Object.entries(generated.value)) {
    const target = path.join(dir, name);
    if (existsSync(target) && readFileSync(target, 'utf8') === text) continue;
    mkdirSync(dir, { recursive: true });
    writeFileSync(target, text);
    written.push(name);
  }
  return ok(written);
}

/**
 * The source for a design system folder: the generic source, with the folder's `adapter.ts` applied when
 * it exports `source`. `adapter.ts` is loaded with a dynamic import, which Node runs with type stripping.
 */
export async function loadGenericSource(
  dir: string,
  file?: DesignSystemFile,
): Promise<DesignSystemSource> {
  const base = createGenericSource(dir, file ? { file } : {});
  const adapter = path.join(dir, 'adapter.ts');
  if (!existsSync(adapter)) return base;
  const override = (await import(pathToFileURL(adapter).href)) as AdapterOverride;
  return withOverride(base, override);
}

/** The stack emitter of a found design system, or undefined for `flex` or when the folder can't be read. */
export function foundStackEmitter(root: string, name: string): StackEmitter | undefined {
  const found = findDesignSystems(root)[name];
  if (!found?.file.ok) return undefined;
  try {
    return stackEmitter(found.file.value.spacing, libraryPackage(found.dir, found.file.value));
  } catch {
    return undefined;
  }
}
