import path from 'node:path';
import { createCatalogsValidator, createFileStore } from '@screen-builder/screens-store';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, searchForWorkspaceRoot, type ViteDevServer } from 'vite';
import { folderSourcePaths } from './design-system-folders.ts';
import { createApiMiddleware } from './server/api-middleware.ts';
import { createCapture, handleCompare } from './server/compare-api.ts';
import { type DesignSystemsEnv, handleDesignSystems } from './server/design-systems-api.ts';
import { freshDesignSystems } from './server/fresh-design-systems.ts';
import { createPnpmInstaller } from './server/install.ts';
import { isPackageSpecifier, libraryBundle } from './server/library-preview.ts';
import { handleScreens } from './src/dev-api.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

/** Logs an error a handler threw to the dev server's log. */
const onError = (server: ViteDevServer) => (error: unknown) =>
  server.config.logger.error(String(error));

/**
 * Serves `/api/screens` from `<repo>/screens` during development (DESIGN.md §11), checking each save
 * against the catalog its spec names, from `<repo>/catalogs`. The `SCREENS_DIR`
 * environment variable points it at another folder (the end-to-end tests use a temporary one); a
 * relative path is resolved from the repository root.
 */
function screensApi(): Plugin {
  return {
    name: 'screen-builder:screens-api',
    configureServer(server) {
      const store = createFileStore({
        dir: path.resolve(ROOT, process.env.SCREENS_DIR || 'screens'),
        // Each spec is checked against the catalog it names; one without a catalog still saves.
        validate: createCatalogsValidator(path.join(ROOT, 'catalogs')),
      });
      server.middlewares.use(
        '/api/screens',
        createApiMiddleware(
          (method, url, body, headers) =>
            handleScreens(store, method, url, body, {
              ...(typeof headers['if-match'] === 'string' && { ifMatch: headers['if-match'] }),
              createOnly: headers['if-none-match'] === '*',
            }),
          onError(server),
        ),
      );
    },
  };
}

/**
 * Serves `/api/design-systems` (ADR 34): the list, and the wizard's link, inspect, draft, check and save
 * routes. Saving writes `design-systems/<name>/` and `catalogs/`, and runs `pnpm install` for that folder.
 */
function designSystemsApi(): Plugin {
  return {
    name: 'screen-builder:design-systems-api',
    configureServer(server) {
      const env: DesignSystemsEnv = {
        root: ROOT,
        catalogsDir: path.join(ROOT, 'catalogs'),
        screensDir: path.resolve(ROOT, process.env.SCREENS_DIR || 'screens'),
        installer: createPnpmInstaller(),
        // The wizard's live preview imports the linked library through /@fs/, which Vite serves only from allowed folders
        allowFolder: (folder) => {
          const { allow } = server.config.server.fs;
          if (!allow.includes(folder)) allow.push(folder);
        },
      };
      server.middlewares.use(
        '/api/design-systems',
        createApiMiddleware(async (method, url, body) => {
          const response = await handleDesignSystems(env, method, url, body);
          // A save adds files to the globs in src/design-systems.ts. Vite doesn't always notice files added
          // outside its root, so drop the cached modules: the next page load finds the new design system.
          if (method === 'PUT' && response.status === 200) server.moduleGraph.invalidateAll();
          return response;
        }, onError(server)),
      );
    },
  };
}

/**
 * Serves `/@library-preview/<name>/bundle.mjs?m=<specifiers>&f=<1 for the frame>` to the wizard's live preview
 * of an installed npm package: one ESM bundle of the package's modules and the folder's `frame.tsx`
 * (`server/library-preview.ts` says why it is a bundle). The module is virtual: Vite then rewrites the
 * bundle's `react` imports to the builder's own copy.
 */
function libraryPreview(): Plugin {
  const PREFIX = '/@library-preview/';
  const MARK = '/.library-preview/';
  return {
    name: 'screen-builder:library-preview',
    resolveId(id) {
      if (!id.startsWith(PREFIX)) return undefined;
      const [name, rest] = id.slice(PREFIX.length).split('/');
      if (!name || !/^[a-z][a-z0-9-]*$/.test(name) || !rest) return undefined;
      return `${path.join(ROOT, 'design-systems', name)}${MARK}${rest}`;
    },
    async load(id) {
      const at = id.indexOf(MARK);
      if (at < 0 || !id.startsWith(path.join(ROOT, 'design-systems'))) return undefined;
      const name = path.basename(id.slice(0, at));
      const params = new URLSearchParams(id.slice(id.indexOf('?') + 1));
      const modules = (params.get('m') ?? '').split(',').filter(Boolean);
      if (modules.length === 0 || modules.length > 200 || !modules.every(isPackageSpecifier)) {
        throw new Error('The preview bundle needs package specifiers.');
      }
      return await libraryBundle({ root: ROOT, name, modules, frame: params.get('f') === '1' });
    },
  };
}

/**
 * Keeps a change to a `design-system.json` from reloading the page. The builder reads them at load time
 * (`src/design-systems.ts`), so Vite would reload the whole page when a save rewrites one, and an upgrade
 * (a new tag in the file) would lose its "Written" message and the response of the request that wrote it.
 * The save's own message already says to reload the builder to use the change.
 */
function keepPageOnDesignSystemSave(): Plugin {
  return {
    name: 'screen-builder:keep-page-on-design-system-save',
    handleHotUpdate({ file }) {
      if (/\/design-systems\/[^/]+\/design-system\.json$/.test(file)) return [];
    },
  };
}

/**
 * Serves `POST /api/compare/<name>` (ADR 35): the saved screen, drawn by this dev server's own
 * `/preview.html`, against a URL, both taken in headless Chromium. The browser starts on the first request
 * and closes with the dev server.
 */
function compareApi(): Plugin {
  return {
    name: 'screen-builder:compare-api',
    configureServer(server) {
      const store = createFileStore({
        dir: path.resolve(ROOT, process.env.SCREENS_DIR || 'screens'),
      });
      const capture = createCapture();
      server.httpServer?.on('close', () => void capture.close());
      server.middlewares.use(
        '/api/compare',
        createApiMiddleware(
          (method, url, body, headers) =>
            handleCompare({ store, capture }, method, url, body, headers.host),
          onError(server),
        ),
      );
    },
  };
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    screensApi(),
    designSystemsApi(),
    libraryPreview(),
    keepPageOnDesignSystemSave(),
    freshDesignSystems({
      root: ROOT,
      list: path.resolve(import.meta.dirname, 'src/design-systems.ts'),
    }),
    compareApi(),
  ],
  // A library linked from a folder must use the builder's React, not its own copy (ADR 34)
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    port: 5180,
    // The library folders of the design systems found in design-systems/ may sit outside the repository
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), ...folderSourcePaths(ROOT)] },
  },
});
