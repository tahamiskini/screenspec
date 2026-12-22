import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { type DevEnvironment, normalizePath, type Plugin } from 'vite';
import { folderSourcePaths } from '../design-system-folders.ts';

/** The names in the `dependencies` of `<dir>/package.json`. */
function dependenciesOf(dir: string): string[] {
  const file = path.join(dir, 'package.json');
  if (!existsSync(file)) return [];
  const { dependencies = {} } = JSON.parse(readFileSync(file, 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  return Object.keys(dependencies);
}

/** The packages in the `dependencies` of `<dir>/package.json` that are not in `<dir>/node_modules`. */
function notInstalled(dir: string): string[] {
  // A link to a git clone that is not there counts as missing too: existsSync follows links
  return dependenciesOf(dir).filter((name) => !existsSync(path.join(dir, 'node_modules', name)));
}

/** Where each installed dependency of each design system really is: `<folder>/<name>/node_modules/<package>` to its real path. */
function installedPackages(folder: string): Map<string, string> {
  const found = new Map<string, string>();
  if (!existsSync(folder)) return found;
  for (const entry of readdirSync(folder)) {
    const dir = path.join(folder, entry);
    for (const name of dependenciesOf(dir)) {
      const link = path.join(dir, 'node_modules', name);
      if (existsSync(link)) found.set(link, normalizePath(realpathSync(link)));
    }
  }
  return found;
}

/**
 * Makes Vite forget the package folders in `moved`: where it found them, and the bundles it made of them. It
 * keeps one bundle per package name and does not look at the version again until it restarts, so after an
 * upgrade it would go on serving the old code. The next import bundles the version that is installed now.
 */
async function forgetPackages(
  { pluginContainer, depsOptimizer, moduleGraph }: DevEnvironment,
  moved: readonly string[],
): Promise<void> {
  // What Vite itself does when a package.json it watches changes; it doesn't watch node_modules
  for (const folder of moved) {
    await pluginContainer.watchChange(`${folder}/package.json`, { event: 'update' });
  }
  if (depsOptimizer) {
    const { metadata } = depsOptimizer;
    const old = new Set(
      Object.values(metadata.optimized).filter(
        ({ src }) => src && moved.some((folder) => normalizePath(src).startsWith(`${folder}/`)),
      ),
    );
    for (const { id } of old) delete metadata.optimized[id];
    metadata.depInfoList = metadata.depInfoList.filter((info) => !old.has(info));
    // The address of a bundle is made from this hash, and browsers keep a bundle for as long as its address stays
    // the same. Vite makes the hash from the lockfile, which need not change when the installed files do
    if (old.size > 0) metadata.hash += '-moved';
  }
  // Modules served so far name the old files
  moduleGraph.invalidateAll();
}

/**
 * Makes a page reload enough after a design system was added, installed or upgraded while the dev server runs.
 *
 * - Every page load lists the catalogs and design systems that are on disk now. Vite keeps the expanded
 *   `import.meta.glob` lists of `list` and only notices new files inside its own root, so a folder added by a
 *   git pull or the CLI would stay unknown until a restart. This runs when a page is requested instead of
 *   watching the folders: a watcher would also reload open pages, which loses unsaved edits.
 * - The `components.ts` of a design system whose packages are not installed becomes a module that throws and
 *   names them, so the builder's own message is shown. Left to Vite, its error overlay covers that message, and
 *   it remembers the failed lookup after the packages are installed.
 * - A package that was at another version at the last page load is bundled again ({@link forgetPackages}).
 */
export function freshDesignSystems(options: {
  /** The repository root, with `design-systems/` in it. */
  readonly root: string;
  /** The module whose `import.meta.glob` calls list the catalogs and design systems. */
  readonly list: string;
}): Plugin {
  const list = normalizePath(options.list);
  const folder = normalizePath(path.join(options.root, 'design-systems'));
  /** The `components.ts` modules replaced because packages were missing, to be tried again. */
  const replaced = new Set<string>();
  /** Where the packages were at the last page load. */
  let installed = new Map<string, string>();
  return {
    name: 'screen-builder:fresh-design-systems',
    apply: 'serve',
    configureServer() {
      installed = installedPackages(folder);
    },
    load(id) {
      const dir = path.posix.dirname(id);
      if (path.posix.basename(id) !== 'components.ts' || path.posix.dirname(dir) !== folder) return;
      const missing = notInstalled(dir);
      if (missing.length === 0) return;
      replaced.add(id);
      return `throw new Error(${JSON.stringify(`Not installed: ${missing.join(', ')}`)});`;
    },
    async transformIndexHtml(_html, { server }) {
      if (!server) return;
      const { moduleGraph } = server.environments.client;
      for (const id of [list, ...replaced]) {
        const module = moduleGraph.getModuleById(id);
        if (module) moduleGraph.invalidateModule(module);
      }
      replaced.clear();
      const now = installedPackages(folder);
      const moved = [...installed].flatMap(([link, was]) => {
        const is = now.get(link);
        return is !== undefined && is !== was ? [was] : [];
      });
      // A package that is gone stays known: it may come back at another version
      installed = new Map([...installed, ...now]);
      if (moved.length > 0) await forgetPackages(server.environments.client, moved);
      // A new design system's library may sit in a folder outside the repository
      const { allow } = server.config.server.fs;
      for (const source of folderSourcePaths(options.root)) {
        if (!allow.includes(source)) allow.push(source);
      }
    },
  };
}
