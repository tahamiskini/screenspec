import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listNpmVersions } from './npm.ts';
import {
  ACME_TOO_NEW,
  type NpmRegistry,
  npmIsolatedEnv,
  publishAcme,
  startNpmRegistry,
  writeNpmrc,
} from './testing/npm-registry.ts';

let registry: NpmRegistry;
const home = mkdtempSync(path.join(tmpdir(), 'screen-builder-npm-home-'));

beforeAll(async () => {
  registry = await startNpmRegistry();
  await publishAcme(registry);
}, 120_000);

afterAll(async () => {
  await registry?.close();
  rmSync(home, { recursive: true, force: true });
});

const status = async (pathname: string, token?: string) =>
  (
    await fetch(`${registry.origin}/${pathname}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
  ).status;

describe('the test registry', () => {
  it('needs a login for @acme only, until the user is revoked', async () => {
    const { user, token } = await registry.addUser();
    expect(await status('@acme%2fdesign-system')).toBe(401);
    expect(await status('@acme%2fdesign-system', 'not-a-token-of-this-registry')).toBe(401);
    expect(await status('@acme%2fdesign-system', token)).toBe(200);
    expect(await status('clsx')).toBe(200);
    registry.revoke(user);
    expect(await status('@acme%2fdesign-system', token)).toBe(401);
    expect(registry.log.join('\n')).not.toContain(token);
  });

  it('has no uplink: what was not published does not exist', async () => {
    expect(await status('left-pad')).toBe(404);
  });

  it('gives pnpm publish times that make the last version too new', async () => {
    const { token } = await registry.addUser();
    writeNpmrc(home, registry, token);
    const listed = await listNpmVersions(home, '@acme/design-system', {
      env: npmIsolatedEnv(home),
    });
    expect(listed.ok && listed.value.versions.map((v) => [v.version, v.tooNew])).toEqual([
      [ACME_TOO_NEW, true],
      ['1.1.0', false],
      ['1.0.0', false],
    ]);
  }, 30_000);
});
