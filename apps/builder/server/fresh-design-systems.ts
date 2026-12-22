import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { normalizePath, type Plugin } from 'vite';
import { folderSourcePaths } from '../design-system-folders.ts';

/** The packages in the `dependencies` of `<dir>/package.json` that are not in `<dir>/node_modules`. */
function notInstalled(dir: string): string[] {
  const file = path.join(dir, 'package.json');
  if (!existsSync(file)) return [];
  const { dependencies = {} } = JSON.parse(readFileSync(file, 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  // A link to a git clone that is not there counts as missing too: existsSync follows links
  return Object.keys(dependencies).filter(
    (name) => !existsSync(path.join(dir, 'node_modules', name)),
  );
}

/**
 * Makes a page reload enough after a design system was added or installed while the dev server runs.
 *
 * - Every page load lists the catalogs and design systems that are on disk now. Vite keeps the expanded
 *   `import.meta.glob` lists of `list` and only notices new files inside its own root, so a folder added by a
 *   git pull or the CLI would stay unknown until a restart. This runs when a page is requested instead of
 *   watching the folders: a watcher would also reload open pages, which loses unsaved edits.
 * - The `components.ts` of a design system whose packages are not installed becomes a module that throws and
 *   names them, so the builder's own message is shown. Left to Vite, its error overlay covers that message, and
 *   it remembers the failed lookup after the packages are installed.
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
  return {
    name: 'screen-builder:fresh-design-systems',
    apply: 'serve',
    load(id) {
      const dir = path.posix.dirname(id);
      if (path.posix.basename(id) !== 'components.ts' || path.posix.dirname(dir) !== folder) return;
      const missing = notInstalled(dir);
      if (missing.length === 0) return;
      replaced.add(id);
      return `throw new Error(${JSON.stringify(`Not installed: ${missing.join(', ')}`)});`;
    },
    transformIndexHtml(_html, { server }) {
      if (!server) return;
      const { moduleGraph } = server.environments.client;
      for (const id of [list, ...replaced]) {
        const module = moduleGraph.getModuleById(id);
        if (module) moduleGraph.invalidateModule(module);
      }
      replaced.clear();
      // A new design system's library may sit in a folder outside the repository
      const { allow } = server.config.server.fs;
      for (const source of folderSourcePaths(options.root)) {
        if (!allow.includes(source)) allow.push(source);
      }
    },
  };
}
