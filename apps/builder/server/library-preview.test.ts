// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { isPackageSpecifier, libraryBundle } from './library-preview.ts';

const root = mkdtempSync(path.join(tmpdir(), 'library-preview-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function write(file: string, text: string) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text);
}

const LIBRARY = 'design-systems/kit/node_modules/kit-ui';
write('design-systems/kit/package.json', '{"name":"ds-kit","type":"module"}');
write(
  `${LIBRARY}/package.json`,
  JSON.stringify({
    name: 'kit-ui',
    version: '1.0.0',
    type: 'module',
    exports: { '.': './index.js', './pigment': './pigment.js' },
    peerDependencies: { 'kit-pigment': '^1.0.0' },
    peerDependenciesMeta: { 'kit-pigment': { optional: true } },
  }),
);
write(`${LIBRARY}/index.js`, "export const Button = 'button';\n");
write(
  `${LIBRARY}/pigment.js`,
  "import { styled } from 'kit-pigment/styled';\nexport default styled('div');\n",
);

describe('libraryBundle', () => {
  it('keeps the other modules when one imports an optional peer that is not installed', async () => {
    const code = await libraryBundle({
      root,
      name: 'kit',
      modules: ['kit-ui', 'kit-ui/pigment'],
      frame: false,
    });
    write('bundle.mjs', code);
    const bundle = await import(
      /* @vite-ignore */ pathToFileURL(path.join(root, 'bundle.mjs')).href
    );

    expect(bundle.modules['kit-ui'].Button).toBe('button');
    expect(bundle.modules['kit-ui/pigment']).toBeUndefined();
    expect(bundle.failures['kit-ui/pigment']).toContain('kit-pigment/styled');
  });

  it('refuses a path as a specifier', () => {
    expect(isPackageSpecifier('@mui/material/Button')).toBe(true);
    expect(isPackageSpecifier('../secrets')).toBe(false);
    expect(isPackageSpecifier('a/../../b')).toBe(false);
  });
});
