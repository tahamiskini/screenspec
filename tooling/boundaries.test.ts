/**
 * Package boundaries (docs/DESIGN.md §4). Each workspace package may depend only on the packages listed here.
 * pnpm's strict node_modules already stops imports of undeclared packages; this test stops undeclared
 * *declarations*, so a boundary can't be crossed by adding a line to a package.json.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALLOWED: Record<string, string[]> = {
  catalog: [],
  spec: ['catalog'],
  'extract-ts': ['catalog'],
  'storybook-source': ['catalog'],
  'check-kit': ['catalog', 'spec'],
  'adapter-generic': ['catalog', 'extract-ts'],
  'adapter-mantine': ['catalog', 'extract-ts', 'check-kit'],
  'adapter-shadcn': ['catalog', 'extract-ts', 'check-kit'],
  'screens-store': ['catalog', 'spec'],
  screenshot: ['catalog', 'spec'],
  cli: [
    'catalog',
    'spec',
    'extract-ts',
    'storybook-source',
    'check-kit',
    'adapter-generic',
    'adapter-mantine',
    'adapter-shadcn',
    'screens-store',
    'screenshot',
  ],
  'mcp-server': ['catalog', 'spec', 'screens-store', 'screenshot'],
  // `cli` and `adapter-generic` serve the dev API (apps/builder/server) and the wizard's suggestions
  builder: [
    'catalog',
    'spec',
    'screens-store',
    'adapter-mantine',
    'adapter-shadcn',
    'adapter-generic',
    'cli',
    'screenshot',
  ],
  storybook: [],
  demo: [],
  harness: [
    'catalog',
    'spec',
    'screens-store',
    'adapter-generic',
    'adapter-mantine',
    'adapter-shadcn',
    'screenshot',
  ],
  'harness-template-mantine': [],
  'harness-template-shadcn': [],
  'harness-template-mui': [],
  'harness-storybook-mui': [],
};

/**
 * Rules by folder group, for packages that are found, not registered (ADR 34). A design system under
 * `design-systems/` may name a design system and use the generic adapter; a library under `fixtures/` is a
 * stand-in for someone else's code and may depend on no workspace package.
 */
const GROUP_ALLOWED: Record<string, string[]> = {
  'design-systems': ['catalog', 'adapter-generic'],
  fixtures: [],
};

/** External packages that must never appear in a package's dependencies. */
const FORBIDDEN_EXTERNAL: Record<string, string[]> = {
  'mcp-server': ['typescript'], // loads committed JSON; stays small and fast to start
};

const SCOPE = '@screen-builder/';
const root = join(import.meta.dirname, '..');

interface PackageJson {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

function workspacePackages(): { dir: string; group: string; pkg: PackageJson }[] {
  return [
    'packages',
    'apps',
    'apps/harness',
    'apps/harness/templates',
    ...Object.keys(GROUP_ALLOWED),
  ].flatMap((group) =>
    readdirSync(join(root, group), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => existsSync(join(root, group, entry.name, 'package.json')))
      .map((entry) => {
        const dir = join(group, entry.name);
        const pkg = JSON.parse(
          readFileSync(join(root, dir, 'package.json'), 'utf8'),
        ) as PackageJson;
        return { dir, group, pkg };
      }),
  );
}

function allDependencies(pkg: PackageJson): string[] {
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
}

const packages = workspacePackages();

/** The workspace packages a rule is written for by name: everything outside the found groups. */
const registered = packages.filter(({ group }) => !(group in GROUP_ALLOWED));

/** The workspace packages a group's rule covers. */
const found = packages.filter(({ group }) => group in GROUP_ALLOWED);

/** The packages a workspace package may depend on. */
function allowedFor({ group, pkg }: { group: string; pkg: PackageJson }): string[] {
  return GROUP_ALLOWED[group] ?? ALLOWED[pkg.name.replace(SCOPE, '')] ?? [];
}

describe('package boundaries', () => {
  it('every registered workspace package has a boundary rule, and every rule has a package', () => {
    const names = registered.map(({ pkg }) => pkg.name.replace(SCOPE, '')).sort();
    expect(names).toEqual(Object.keys(ALLOWED).sort());
  });

  it('finds the design systems and fixtures that the group rules cover', () => {
    expect(found.map(({ dir }) => dir)).toEqual(
      expect.arrayContaining([
        'design-systems/kite',
        'fixtures/kite-ui',
        'design-systems/acme',
        'fixtures/acme-design-system',
      ]),
    );
  });

  it.each(found.filter(({ group }) => group === 'design-systems'))(
    '$dir is named after its folder, which is its design system name',
    ({ dir, pkg }) => {
      expect(pkg.name).toBe(`${SCOPE}design-system-${dir.replace('design-systems/', '')}`);
    },
  );

  it.each(packages)('$dir depends only on allowed workspace packages', (entry) => {
    const internal = allDependencies(entry.pkg)
      .filter((dep) => dep.startsWith(SCOPE))
      .map((dep) => dep.replace(SCOPE, ''));
    const allowed = allowedFor(entry);
    const notAllowed = internal.filter((dep) => !allowed.includes(dep));
    expect(notAllowed, `${entry.pkg.name} may not depend on these packages`).toEqual([]);
  });

  it.each(packages)('$dir uses workspace:* for internal packages', ({ pkg }) => {
    const ranges = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })
      .filter(([dep]) => dep.startsWith(SCOPE))
      .filter(([, range]) => range !== 'workspace:*');
    expect(ranges).toEqual([]);
  });

  it.each(packages)('$dir avoids forbidden external packages', ({ pkg }) => {
    const self = pkg.name.replace(SCOPE, '');
    const forbidden = FORBIDDEN_EXTERNAL[self] ?? [];
    expect(allDependencies(pkg).filter((dep) => forbidden.includes(dep))).toEqual([]);
  });
});

describe('pinned versions', () => {
  const manifests = [
    {
      dir: '.',
      group: '.',
      pkg: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as PackageJson,
    },
    ...packages,
  ];

  it.each(manifests)('$dir pins exact external versions', ({ pkg, dir }) => {
    // A design system links its library's folder (ADR 34), and the demo app uses the acme fixture (ADR 36):
    // `link:` and `workspace:` point at a folder of this repository, they are not version ranges
    const linked = dir.startsWith('design-systems/') ? /^(?:link|workspace):/ : /^workspace:/;
    const loose = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })
      .filter(([dep]) => !dep.startsWith(SCOPE))
      .filter(([, range]) => !linked.test(range) && !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(range));
    expect(loose).toEqual([]);
  });
});

describe('design system names in the builder (ADR 3, ADR 27)', () => {
  const src = join(root, 'apps/builder/src');
  /** Sources the builder ships: not tests, test helpers, golden files or the registry, which names them. */
  const shipped = (readdirSync(src, { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file))
    .filter(
      (file) => !/\.test\.tsx?$|^testing[\\/]|^__golden__[\\/]|^design-systems\.ts$/.test(file),
    );
  const names = readdirSync(join(root, 'catalogs')).map((folder) => folder.split('@')[0] ?? '');

  it('finds the sources and the design systems it checks', () => {
    expect(shipped).toContain(
      'design-systems.ts'.replace('design-systems', 'design-system-source'),
    );
    expect(names).toContain('mantine');
  });

  it.each(shipped)('%s names no design system', (file) => {
    const text = readFileSync(join(src, file), 'utf8');
    const found = names.filter((name) => new RegExp(`\\b${name}\\b`, 'i').test(text));
    expect(found, `${relative(root, join(src, file))} must stay design-system neutral`).toEqual([]);
  });
});
