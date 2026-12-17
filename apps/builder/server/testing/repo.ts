import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { libraryPackage, readDesignSystem } from '@screen-builder/adapter-generic';
import type { DesignSystemFile } from '@screen-builder/catalog';
import type { DesignSystemsEnv } from '../design-systems-api.ts';
import { linkModules } from '../draft-workspace.ts';
import type { Installer } from '../install.ts';

const REPO = path.resolve(import.meta.dirname, '../../../..');

/** A temporary repository: a copy of the small fixture library, empty `design-systems/`, `catalogs/` and `screens/`. */
export interface TempRepo {
  readonly env: DesignSystemsEnv;
  readonly root: string;
  /** The library folder, outside the repository's own folders, like a team's own checkout. */
  readonly library: string;
  /** The file of a design system that describes the library, with `source.path` relative to `design-systems/<name>`. */
  readonly file: (name: string) => DesignSystemFile;
  /** The packages the fake installer was asked to install. */
  readonly installs: string[];
}

/** An installer that links modules the way pnpm would, without running it. */
function fakeInstaller(root: string, library: string, installs: string[]): Installer {
  return async ({ packageName }) => {
    installs.push(packageName);
    const name = packageName.replace('@screen-builder/design-system-', '');
    const dir = path.join(root, 'design-systems', name);
    linkModules(dir, libraryPackage(dir, readDesignSystemOrThrow(dir)), library);
    return { ok: true, lines: ['Done'] };
  };
}

function readDesignSystemOrThrow(dir: string): DesignSystemFile {
  const read = readDesignSystem(dir);
  if (!read.ok) throw new Error(read.error);
  return read.value;
}

/** Copies the fixture library to a temporary folder next to a new temporary repository. */
export function makeRepo(options: { installer?: Installer } = {}): TempRepo {
  const base = mkdtempSync(path.join(tmpdir(), 'screen-builder-api-'));
  const root = path.join(base, 'repo');
  const library = path.join(base, 'libs', 'kite-ui');
  for (const folder of ['design-systems', 'catalogs', 'screens']) {
    mkdirSync(path.join(root, folder), { recursive: true });
  }
  const fixture = path.join(REPO, 'fixtures/kite-ui');
  cpSync(fixture, library, {
    recursive: true,
    filter: (source) => !source.includes('node_modules'),
  });
  symlinkSync(path.join(fixture, 'node_modules'), path.join(library, 'node_modules'));
  // The generated folders extend the repository's tsconfig
  writeFileSync(
    path.join(root, 'tsconfig.base.json'),
    JSON.stringify({ extends: path.join(REPO, 'tsconfig.base.json') }),
  );

  const kite = readDesignSystemOrThrow(path.join(REPO, 'design-systems/kite'));
  const installs: string[] = [];
  const env: DesignSystemsEnv = {
    root,
    catalogsDir: path.join(root, 'catalogs'),
    screensDir: path.join(root, 'screens'),
    installer: options.installer ?? fakeInstaller(root, library, installs),
  };
  return {
    env,
    root,
    library,
    installs,
    file: (name) => {
      const { listed: _listed, ...rest } = kite;
      return {
        ...rest,
        source: {
          kind: 'folder',
          path: path.relative(path.join(root, 'design-systems', name), library),
        },
      };
    },
  };
}

/** A hand-written adapter's catalog, which only has to be readable. */
export function writeBuiltInCatalog(root: string, name: string, version: string, count: number) {
  const folder = path.join(root, 'catalogs', `${name}@${version}`);
  mkdirSync(folder, { recursive: true });
  const components = Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `C${index}`,
      { name: `C${index}`, props: {}, slots: {}, examples: [], origin: { file: 'x', symbol: 'x' } },
    ]),
  );
  writeFileSync(
    path.join(folder, 'catalog.json'),
    JSON.stringify({
      irVersion: 3,
      designSystem: { name, version, source: `npm:@${name}/core` },
      components,
      types: {},
    }),
  );
}
