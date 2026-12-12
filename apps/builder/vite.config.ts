import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import type { Catalog } from '@screen-builder/catalog';
import { createFileStore } from '@screen-builder/screens-store';
import { validate } from '@screen-builder/spec';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { handleScreens } from './src/dev-api.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

/**
 * Serves `/api/screens` from `<repo>/screens` during development (DESIGN.md §11). The `SCREENS_DIR`
 * environment variable points it at another folder (the end-to-end tests use a temporary one); a
 * relative path is resolved from the repository root.
 */
function screensApi(): Plugin {
  return {
    name: 'screen-builder:screens-api',
    configureServer(server) {
      const catalog = JSON.parse(
        readFileSync(path.join(ROOT, 'catalogs/mantine@9.9.0/catalog.json'), 'utf8'),
      ) as Catalog;
      const store = createFileStore({
        dir: path.resolve(ROOT, process.env.SCREENS_DIR || 'screens'),
        validate: (spec) => validate(spec, catalog),
      });
      server.middlewares.use('/api/screens', (req, res) => {
        readJson(req)
          .then((body) => handleScreens(store, req.method ?? 'GET', req.url ?? '', body))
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
  server: { port: 5180 },
});
