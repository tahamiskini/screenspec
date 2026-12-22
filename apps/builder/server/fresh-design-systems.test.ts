// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freshDesignSystems } from './fresh-design-systems.ts';

let root: string;
let server: ViteDevServer;

function write(file: string, text: string) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text);
}

/** The code the browser gets for a module when it loads the page anew. */
async function reload(url: string): Promise<string> {
  await server.transformIndexHtml('/', '<html></html>');
  return (await server.transformRequest(url))?.code ?? '';
}

const LIST = '/src/design-systems.ts';
const components = () => `/@fs${root}/design-systems/kit/components.ts`;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'fresh-design-systems-')));
  write('app/index.html', '');
  write(
    `app${LIST}`,
    `export const catalogs = import.meta.glob('../../catalogs/*/catalog.json');
export const maps = import.meta.glob('../../design-systems/*/components.ts');`,
  );
  write('catalogs/old@1.0.0/catalog.json', '{}');
  server = await createServer({
    configFile: false,
    root: path.join(root, 'app'),
    logLevel: 'silent',
    plugins: [freshDesignSystems({ root, list: path.join(root, 'app', LIST) })],
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false, fs: { allow: [root] } },
  });
});

afterEach(async () => {
  await server.close();
  rmSync(root, { recursive: true, force: true });
});

function addKit() {
  write('catalogs/kit@1.0.0/catalog.json', '{}');
  write('design-systems/kit/package.json', '{"dependencies":{"kit-ui":"1.0.0"}}');
  write('design-systems/kit/components.ts', "export { Button } from 'kit-ui';");
}

describe('freshDesignSystems', () => {
  it('finds a catalog and design system added while the server runs, on the next page load', async () => {
    const before = await reload(LIST);
    expect(before).toContain('old@1.0.0');
    expect(before).not.toContain('kit');

    addKit();

    const after = await reload(LIST);
    expect(after).toContain('catalogs/kit@1.0.0/catalog.json');
    expect(after).toContain('design-systems/kit/components.ts');
  });

  it('names the packages that are not installed, and loads the module once they are', async () => {
    addKit();
    expect(await reload(components())).toContain('throw new Error("Not installed: kit-ui")');

    write('design-systems/kit/node_modules/kit-ui/package.json', '{"main":"index.js"}');
    write('design-systems/kit/node_modules/kit-ui/index.js', 'export const Button = 1;');

    const installed = await reload(components());
    expect(installed).toContain('node_modules/kit-ui/index.js');
    expect(installed).not.toContain('Not installed');
  });
});
