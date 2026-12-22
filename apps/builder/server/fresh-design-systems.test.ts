// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const start = (optimizeDeps: { noDiscovery: boolean }) =>
  createServer({
    configFile: false,
    root: path.join(root, 'app'),
    logLevel: 'silent',
    plugins: [freshDesignSystems({ root, list: path.join(root, 'app', LIST) })],
    optimizeDeps,
    server: { middlewareMode: true, ws: false, fs: { allow: [root] } },
  });

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'fresh-design-systems-')));
  write('app/index.html', '');
  write(
    `app${LIST}`,
    `export const catalogs = import.meta.glob('../../catalogs/*/catalog.json');
export const maps = import.meta.glob('../../design-systems/*/components.ts');`,
  );
  write('catalogs/old@1.0.0/catalog.json', '{}');
  server = await start({ noDiscovery: true });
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

  it('serves the code of the version that is installed now, after an upgrade', async () => {
    await server.close();
    const install = (version: string) => {
      const store = `node_modules/.pnpm/kit-ui@${version}/node_modules/kit-ui`;
      write(`${store}/package.json`, '{"name":"kit-ui","main":"index.js"}');
      write(`${store}/index.js`, `export const Button = 'release ${version}';`);
      const link = path.join(root, 'design-systems/kit/node_modules/kit-ui');
      mkdirSync(path.dirname(link), { recursive: true });
      rmSync(link, { force: true });
      symlinkSync(path.join(root, store), link);
    };
    /** The address of the bundle Vite made of kit-ui, and its code. */
    const bundle = async () => {
      const url = /"([^"]*kit-ui\.js\?v=[^"]*)"/.exec(await reload(components()))?.[1] ?? '';
      expect(url).toContain('.vite/deps');
      return { url, code: (await server.transformRequest(url))?.code };
    };
    addKit();
    install('1.0.0');
    server = await start({ noDiscovery: false });

    const first = await bundle();
    expect(first.code).toContain('release 1.0.0');
    // Nothing changed: the same bundle, not a new one per page load
    expect((await bundle()).url).toBe(first.url);

    install('2.0.0');
    // Vite bundles again, then reloads the page: the address it settles on is a new one, or the browser would
    // answer it from its cache
    await vi.waitFor(async () => {
      const second = await bundle();
      expect(second.code).toContain('release 2.0.0');
      expect(second.url).not.toBe(first.url);
      expect((await bundle()).url).toBe(second.url);
    });
  });
});
