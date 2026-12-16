import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { createCatalogsValidator, createFileStore } from '@screen-builder/screens-store';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, searchForWorkspaceRoot } from 'vite';
import { folderSourcePaths } from './design-system-folders.ts';
import { handleScreens } from './src/dev-api.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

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
      server.middlewares.use('/api/screens', (req, res) => {
        readJson(req)
          .then((body) =>
            handleScreens(store, req.method ?? 'GET', req.url ?? '', body, {
              ...(typeof req.headers['if-match'] === 'string' && {
                ifMatch: req.headers['if-match'],
              }),
              createOnly: req.headers['if-none-match'] === '*',
            }),
          )
          .then(({ status, body }) => {
            res.statusCode = status;
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify(body));
          })
          .catch((error: unknown) => {
            server.config.logger.error(String(error));
            res.statusCode = 500;
            res.end(JSON.stringify({ message: 'Internal error, see the dev server log.' }));
          });
      });
    },
  };
}

/** The parsed JSON body, or undefined when it is empty or not JSON. */
async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return undefined;
  }
}

export default defineConfig({
  plugins: [tailwindcss(), react(), screensApi()],
  // A library linked from a folder must use the builder's React, not its own copy (ADR 34)
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    port: 5180,
    // The library folders of the design systems found in design-systems/ may sit outside the repository
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), ...folderSourcePaths(ROOT)] },
  },
});
