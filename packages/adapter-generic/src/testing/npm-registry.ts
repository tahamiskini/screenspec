/**
 * A private npm registry for tests (ADR 36 decision 3): Verdaccio in this process, on 127.0.0.1, where
 * `@acme/*` needs a logged-in user. It has no uplinks, so it works offline: everything an install needs is
 * published to it first. A user can be revoked while it runs, which is how a test takes access away. Tests
 * point pnpm at a user configuration of their own ({@link npmUserEnv}), never at the developer's `~/.npmrc`.
 */
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { ACME_FIXTURE, releaseAcme110 } from './acme.ts';

export { ACME_NEW_TONE } from './acme.ts';

/** The scope that needs a login. */
export const PRIVATE_SCOPE = '@acme';

/** A user of the registry and the token it signs in with. The token is made by the registry for this run. */
export interface NpmLogin {
  readonly user: string;
  readonly token: string;
}

/** A running registry. */
export interface NpmRegistry {
  /** `http://127.0.0.1:<port>`. */
  readonly origin: string;
  readonly port: number;
  /** Creates a user and returns the token `npm login` would have stored. */
  addUser(user?: string): Promise<NpmLogin>;
  /** Removes the user: the token it already has stops working at the next request. */
  revoke(user: string): void;
  /**
   * Publishes the package in `folder` (without `node_modules`, `scripts`, `private` and `publishConfig`),
   * with its own name and version, and records `published` as the time it was published.
   */
  publish(folder: string, published: Date): Promise<void>;
  /** One line per request, `GET /@acme%2fdesign-system 401`: never the headers, so it can't hold a token. */
  readonly log: readonly string[];
  /** Stops the server and deletes its storage and users. */
  close(): Promise<void>;
}

/** Options for {@link startNpmRegistry}. */
export interface NpmRegistryOptions {
  /** Port to listen on. Default: a free one. */
  readonly port?: number;
}

/** Refuses anything that is not a registry on this machine: nothing is ever published anywhere else. */
function assertLocal(origin: string): void {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
    throw new Error(`Refusing to publish to ${origin}: only a registry on 127.0.0.1 is allowed.`);
  }
}

interface Manifest {
  name: string;
  version: string;
  [field: string]: unknown;
}

/** Starts a registry with no users and no packages. */
export async function startNpmRegistry(options: NpmRegistryOptions = {}): Promise<NpmRegistry> {
  // Loaded here, so that importing this module (a Playwright config does) stays cheap
  const { runServer } = await import('verdaccio');
  const root = mkdtempSync(path.join(tmpdir(), 'screen-builder-registry-'));
  const htpasswd = path.join(root, 'htpasswd');
  const storage = path.join(root, 'storage');
  writeFileSync(htpasswd, '');
  const server: Server = await runServer({
    configPath: path.join(root, 'config.yaml'),
    storage,
    auth: { htpasswd: { file: htpasswd, max_users: 100 } },
    security: { api: { legacy: true } },
    // No uplinks and no `proxy`: a package that was not published here does not exist
    uplinks: {},
    packages: {
      [`${PRIVATE_SCOPE}/*`]: { access: '$authenticated', publish: '$authenticated' },
      '**': { access: '$all', publish: '$authenticated' },
    },
    web: { enable: false },
    middlewares: { audit: { enabled: false } },
    log: { type: 'stdout', format: 'json', level: 'fatal' },
  } as never);
  const log: string[] = [];
  server.on('request', (request, response) => {
    response.on('finish', () => {
      log.push(`${request.method} ${request.url?.split('?')[0]} ${response.statusCode}`);
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', () => resolve());
  });
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;

  const addUser = async (user = `u${randomUUID().slice(0, 8)}`): Promise<NpmLogin> => {
    const response = await fetch(`${origin}/-/user/org.couchdb.user:${user}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: user, password: randomUUID() }),
    });
    const body = (await response.json()) as { token?: string };
    if (!body.token) throw new Error(`Could not add ${user}: HTTP ${response.status}`);
    return { user, token: body.token };
  };
  let publisher: NpmLogin | undefined;

  const publish = async (folder: string, published: Date): Promise<void> => {
    assertLocal(origin);
    publisher ??= await addUser('publisher');
    const work = mkdtempSync(path.join(root, 'pack-'));
    const copy = path.join(work, 'package');
    cpSync(folder, copy, {
      recursive: true,
      filter: (source) => path.basename(source) !== 'node_modules',
    });
    const file = path.join(copy, 'package.json');
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Manifest;
    // No scripts, so packing runs nothing of the package's
    for (const field of ['private', 'scripts', 'publishConfig', 'devDependencies']) {
      delete manifest[field];
    }
    writeFileSync(file, JSON.stringify(manifest, null, 2));
    const { stdout } = await promisify(execFile)(
      'pnpm',
      ['pack', '--pack-destination', work, '--json'],
      // Nothing is sent anywhere, and still the developer's configuration is not read
      { cwd: copy, env: { ...process.env, ...npmUserEnv(work) } },
    );
    const { filename } = JSON.parse(stdout) as { filename: string };
    const tarball = readFileSync(path.resolve(work, filename));
    const { name, version } = manifest;
    const attachment = `${name}-${version}.tgz`;
    const response = await fetch(`${origin}/${name.replace('/', '%2f')}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${publisher.token}` },
      body: JSON.stringify({
        _id: name,
        name,
        'dist-tags': { latest: version },
        versions: {
          [version]: {
            ...manifest,
            _id: `${name}@${version}`,
            dist: {
              shasum: createHash('sha1').update(tarball).digest('hex'),
              integrity: `sha512-${createHash('sha512').update(tarball).digest('base64')}`,
              tarball: `${origin}/${name}/-/${path.basename(attachment)}`,
            },
          },
        },
        _attachments: {
          [attachment]: {
            content_type: 'application/octet-stream',
            data: tarball.toString('base64'),
            length: tarball.length,
          },
        },
      }),
    });
    if (!response.ok) {
      throw new Error(`Could not publish ${name}@${version}: HTTP ${response.status}`);
    }
    // The registry says when a version was published; a test says "long ago" or "just now"
    const stored = path.join(storage, name, 'package.json');
    const packument = JSON.parse(readFileSync(stored, 'utf8')) as {
      time: Record<string, string>;
    };
    packument.time[version] = published.toISOString();
    writeFileSync(stored, JSON.stringify(packument));
    rmSync(work, { recursive: true, force: true });
  };

  return {
    origin,
    port,
    addUser,
    revoke: (user) => {
      const lines = readFileSync(htpasswd, 'utf8').split('\n');
      writeFileSync(htpasswd, lines.filter((line) => !line.startsWith(`${user}:`)).join('\n'));
    },
    publish,
    log,
    close: async () => {
      await new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      });
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** The version of the fixture that is published "just now", so that it is younger than the release age. */
export const ACME_TOO_NEW = '1.2.0';

/** A folder of the repository's installed packages, as pnpm laid them out. */
function installed(from: string, name: string): string {
  return realpathSync(path.join(from, 'node_modules', name));
}

/**
 * Publishes `@acme/design-system` 1.0.0 and 1.1.0 (old) and {@link ACME_TOO_NEW} (now) from the fixture, and
 * what installing it needs from this repository's `node_modules` (`clsx`, `react`, `@types/react`,
 * `csstype`), all old, so an install works offline with pnpm's default release age.
 */
export async function publishAcme(registry: NpmRegistry): Promise<void> {
  const longAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const types = installed(ACME_FIXTURE, '@types/react');
  for (const folder of [
    installed(ACME_FIXTURE, 'clsx'),
    installed(ACME_FIXTURE, 'react'),
    types,
    realpathSync(path.join(types, '../../csstype')),
  ]) {
    await registry.publish(folder, longAgo);
  }
  const work = mkdtempSync(path.join(tmpdir(), 'screen-builder-acme-'));
  try {
    const release = (version: string) => {
      const folder = path.join(work, version);
      mkdirSync(folder);
      cpSync(ACME_FIXTURE, folder, {
        recursive: true,
        filter: (source) => path.basename(source) !== 'node_modules',
      });
      return folder;
    };
    await registry.publish(release('1.0.0'), longAgo);
    const second = release('1.1.0');
    releaseAcme110(second);
    await registry.publish(second, new Date(longAgo.getTime() + 60_000));
    const third = release(ACME_TOO_NEW);
    releaseAcme110(third);
    const manifest = path.join(third, 'package.json');
    writeFileSync(
      manifest,
      readFileSync(manifest, 'utf8').replace('"version": "1.1.0"', `"version": "${ACME_TOO_NEW}"`),
    );
    await registry.publish(third, new Date());
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Writes `<home>/.npmrc`, the user configuration of a test: the `@acme` scope goes to the registry (and
 * with `everything`, every other package too), and the token is stored as `npm login` stores it.
 */
export function writeNpmrc(
  home: string,
  registry: Pick<NpmRegistry, 'origin'>,
  token: string | undefined,
  options: { readonly everything?: boolean } = {},
): string {
  const host = registry.origin.replace(/^http:/, '');
  const file = path.join(home, '.npmrc');
  mkdirSync(home, { recursive: true });
  writeFileSync(
    file,
    [
      `${PRIVATE_SCOPE}:registry=${registry.origin}/`,
      ...(options.everything ? [`registry=${registry.origin}/`] : []),
      ...(token === undefined ? [] : [`${host}/:_authToken=${token}`]),
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
  return file;
}

/**
 * The environment that makes pnpm read `<home>/.npmrc` and nothing of the developer's: `npmrc-auth-file`
 * (which wins over `npm_config_userconfig` and the global config file in pnpm 11) and `XDG_CONFIG_HOME`
 * (pnpm's `auth.ini` and `config.yaml`). Set it on a dev server's process, or pass it as `NpmOptions.env`.
 */
export function npmUserEnv(home: string): Record<string, string> {
  return {
    PNPM_CONFIG_NPMRC_AUTH_FILE: path.join(home, '.npmrc'),
    XDG_CONFIG_HOME: path.join(home, '.config'),
  };
}

/** {@link npmUserEnv}, with `HOME`, and pnpm's store, cache and state in `home` too: nothing is shared with the machine. */
export function npmIsolatedEnv(home: string): Record<string, string> {
  return {
    ...npmUserEnv(home),
    HOME: home,
    XDG_CACHE_HOME: path.join(home, '.cache'),
    XDG_DATA_HOME: path.join(home, '.local/share'),
    XDG_STATE_HOME: path.join(home, '.local/state'),
    PNPM_CONFIG_STORE_DIR: path.join(home, 'store'),
    PNPM_CONFIG_CACHE_DIR: path.join(home, 'cache'),
    PNPM_CONFIG_STATE_DIR: path.join(home, 'state'),
  };
}
