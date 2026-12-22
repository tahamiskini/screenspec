import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cloneFolder, libraryFolder, libraryPackage } from '@screen-builder/adapter-generic';
import { formatJson } from '@screen-builder/adapter-generic/write';
import { type DesignSystemFile, err, ok, type Result } from '@screen-builder/catalog';
import { loadGenericSource, regenerate } from '@screen-builder/cli/design-systems';
import { type ExtractOutput, runExtract, writeCatalog } from '@screen-builder/cli/extract';

/** A throwaway copy of a design system folder, where a draft is extracted and checked without touching the repository. */
export interface DraftWorkspace {
  /** Stands in for the repository root: holds `design-systems/` and `catalogs/`. */
  readonly root: string;
  /** `<root>/design-systems/<name>`. */
  readonly dir: string;
  readonly catalogsDir: string;
  /** Deletes the workspace. */
  readonly cleanup: () => void;
}

const require = createRequire(import.meta.url);

function packageFolder(specifier: string): string {
  return path.dirname(require.resolve(`${specifier}/package.json`));
}

/**
 * Makes `<dir>/node_modules` resolve the library the way `pnpm install` would for the design system
 * folder: the library's package (a link to its folder), and React with its types, from the library's own
 * `node_modules` when it has them (so its types and ours agree), else the builder's.
 */
export function linkModules(dir: string, packageName: string, libraryFolder: string): void {
  const modules = path.join(dir, 'node_modules');
  const links: [string, string][] = [
    [packageName, libraryFolder],
    ...['react', '@types/react'].map((name): [string, string] => {
      const own = path.join(libraryFolder, 'node_modules', name);
      return [name, existsSync(own) ? own : packageFolder(name)];
    }),
  ];
  for (const [name, target] of links) {
    const link = path.join(modules, name);
    if (existsSync(link)) continue;
    mkdirSync(path.dirname(link), { recursive: true });
    symlinkSync(target, link, 'dir');
  }
}

/** The design system folder's own files that shape extraction, copied into a draft so it matches the saved folder. */
const HAND_WRITTEN = ['frame.tsx'];

/**
 * Builds a draft of a design system in a temporary directory: `design-system.json` (its library path made
 * absolute), the generated `props.ts` and `components.ts`, and `node_modules` linked as an install would.
 * `realDir` is where the folder is, or will be, so a relative `source.path` resolves from the same place,
 * and its `frame.tsx` is copied when it has one. A git source's clone is linked into the workspace where a
 * clone would be; an npm source keeps its identity (version, source) and its installed package is linked
 * where an install puts it. The draft never loads the folder's `adapter.ts`: it is
 * code that imports this repository's packages, which a temporary directory can't resolve. Fails for a
 * source whose library isn't there, and for a library that can't be read (a missing clone says to
 * run `pnpm cli fetch`).
 */
export function createDraftWorkspace(
  realDir: string,
  name: string,
  file: DesignSystemFile,
): Result<DraftWorkspace, string> {
  let library: string;
  try {
    library = libraryFolder(realDir, file);
  } catch (error) {
    return err(error instanceof Error ? error.message : String(error));
  }
  if (!existsSync(path.join(library, 'package.json'))) {
    return err(
      file.source.kind === 'npm'
        ? `${file.source.package} is not installed in design-systems/${name}/node_modules: run \`pnpm install\`, or add the design system again.`
        : `There is no package.json in ${library}.`,
    );
  }
  // An npm package sits in pnpm's store layout; the draft links the real folder, so its dependencies resolve
  if (file.source.kind === 'npm') library = realpathSync(library);
  const root = mkdtempSync(path.join(tmpdir(), 'screen-builder-draft-'));
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  try {
    const dir = path.join(root, 'design-systems', name);
    mkdirSync(dir, { recursive: true });
    // A git source keeps its identity (version, source): the clone is linked where a clone would be
    let absolute: DesignSystemFile = file;
    if (file.source.kind === 'git') {
      const clone = cloneFolder(dir);
      mkdirSync(path.dirname(clone), { recursive: true });
      symlinkSync(library, clone, 'dir');
    } else if (file.source.kind === 'folder') {
      absolute = { ...file, source: { kind: 'folder', path: library } };
    }
    writeFileSync(path.join(dir, 'design-system.json'), formatJson(absolute));
    for (const handWritten of HAND_WRITTEN) {
      if (existsSync(path.join(realDir, handWritten))) {
        copyFileSync(path.join(realDir, handWritten), path.join(dir, handWritten));
      }
    }
    linkModules(dir, libraryPackage(dir, absolute), library);
    const written = regenerate(dir);
    if (!written.ok) {
      cleanup();
      return written;
    }
    return ok({
      root,
      dir,
      catalogsDir: path.join(root, 'catalogs'),
      cleanup,
    });
  } catch (error) {
    cleanup();
    return err(error instanceof Error ? error.message : String(error));
  }
}

/**
 * Extracts the draft's catalog, and writes it to the workspace's `catalogs/` for the checks to read. A
 * folder that breaks extraction (props that can't be resolved) is an error, not an exception.
 */
export async function extractDraft(
  workspace: DraftWorkspace,
  file: DesignSystemFile,
): Promise<Result<ExtractOutput, string>> {
  try {
    const output = runExtract(await loadGenericSource(workspace.dir));
    if (!output.ok) return output;
    // The draft reads the library by its absolute path; the catalog says what saving it would say
    const { catalog } = output.value;
    const source =
      file.source.kind === 'folder' ? `folder:${file.source.path}` : catalog.designSystem.source;
    const result: ExtractOutput = {
      ...output.value,
      catalog: { ...catalog, designSystem: { ...catalog.designSystem, source } },
    };
    writeCatalog(workspace.catalogsDir, result);
    return ok(result);
  } catch (error) {
    return err(error instanceof Error ? error.message : String(error));
  }
}
