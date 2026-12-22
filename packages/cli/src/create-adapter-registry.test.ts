/** `create-adapter --package` with the real pnpm and a private registry that needs a login (ADR 36). */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type NpmRegistry,
  npmIsolatedEnv,
  publishAcme,
  startNpmRegistry,
  writeNpmrc,
} from '@screen-builder/adapter-generic/npm-registry';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createNpmAdapter } from './create-adapter.ts';

let registry: NpmRegistry;
const base = mkdtempSync(path.join(tmpdir(), 'screen-builder-cli-npm-'));
const root = path.join(base, 'repo');
const home = path.join(base, 'home');

beforeAll(async () => {
  registry = await startNpmRegistry();
  await publishAcme(registry);
  mkdirSync(path.join(root, 'catalogs'), { recursive: true });
  writeFileSync(path.join(root, 'package.json'), '{"name":"root","private":true}\n');
  writeFileSync(
    path.join(root, 'pnpm-workspace.yaml'),
    'packages:\n  - "design-systems/*"\n  - "packages/*"\nsavePrefix: ""\n',
  );
  for (const name of ['adapter-generic', 'catalog']) {
    mkdirSync(path.join(root, 'packages', name), { recursive: true });
    writeFileSync(
      path.join(root, 'packages', name, 'package.json'),
      `{"name":"@screen-builder/${name}","version":"0.0.0","private":true}\n`,
    );
  }
}, 120_000);

afterAll(async () => {
  await registry?.close();
  rmSync(base, { recursive: true, force: true });
});

it('installs the newest version that is old enough and writes the folder', {
  timeout: 60_000,
}, async () => {
  const { token } = await registry.addUser();
  writeNpmrc(home, registry, token, { everything: true });
  const created = await createNpmAdapter({
    root,
    catalogsDir: path.join(root, 'catalogs'),
    name: 'acme-cli',
    package: '@acme/design-system',
    npm: { env: npmIsolatedEnv(home) },
  });
  expect(created.ok ? created.value.version : created.error).toBe('1.1.0');
  const file = readFileSync(path.join(root, 'design-systems/acme-cli/design-system.json'), 'utf8');
  expect(JSON.parse(file).source).toEqual({
    kind: 'npm',
    package: '@acme/design-system',
    version: '1.1.0',
  });
  expect(file).not.toContain(token);
});

it('says how to sign in, and writes no folder', { timeout: 30_000 }, async () => {
  writeNpmrc(home, registry, undefined, { everything: true });
  const created = await createNpmAdapter({
    root,
    catalogsDir: path.join(root, 'catalogs'),
    name: 'acme-none',
    package: '@acme/design-system',
    npm: { env: npmIsolatedEnv(home) },
  });
  expect(created.ok ? '' : created.error).toContain(`npm login --registry ${registry.origin}`);
  expect(existsSync(path.join(root, 'design-systems/acme-none'))).toBe(false);
});
