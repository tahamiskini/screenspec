import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { failures } from '@screen-builder/check-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkDesignSystem, formatChecks } from './check.ts';
import {
  findDesignSystems,
  foundStackEmitter,
  generatedFiles,
  regenerate,
} from './design-systems.ts';
import { exportScreen, validateScreen } from './screens.ts';
import { REPO_ROOT, resolveSource, sourceNames } from './sources.ts';

const CATALOGS = path.join(REPO_ROOT, 'catalogs');

const found = Object.entries(findDesignSystems(REPO_ROOT));

describe('the design systems in design-systems/', () => {
  it('finds at least one, so the checks below run', () => {
    expect(found.length).toBeGreaterThan(0);
  });

  describe.each(found)('%s', (name, { dir, file }) => {
    it('has a design-system.json that parses', () => {
      expect(file, file.ok ? '' : file.error).toMatchObject({ ok: true });
    });

    it('has props.ts and components.ts that match what the generators produce now', () => {
      if (!file.ok) throw new Error(file.error);
      const generated = generatedFiles(dir, file.value);
      if (!generated.ok) throw new Error(generated.error);
      for (const [fileName, text] of Object.entries(generated.value)) {
        expect(
          readFileSync(path.join(dir, fileName), 'utf8'),
          `Run \`pnpm cli extract --ds ${name}\`.`,
        ).toBe(text);
      }
    });

    it('extracts with exit 0, so no curation rule is unused', () => {
      const out = mkdtempSync(path.join(tmpdir(), 'extract-out-'));
      try {
        const run = spawnSync(
          process.execPath,
          [path.join(REPO_ROOT, 'packages/cli/src/main.ts'), 'extract', '--ds', name, '--out', out],
          { cwd: REPO_ROOT, encoding: 'utf8' },
        );
        expect(run.stderr).toBe('');
        expect(run.status).toBe(0);
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    }, 120_000);

    it('has a catalog that passes every check', async () => {
      const checked = await checkDesignSystem(REPO_ROOT, name, CATALOGS);
      if (!checked.ok) throw new Error(checked.error);
      const report = formatChecks(name, checked.value.results).join('\n');
      expect(failures(checked.value.results), report).toEqual([]);
    }, 120_000);
  });
});

describe('the kite example screen', () => {
  const folders = { screens: path.join(REPO_ROOT, 'fixtures/screens'), catalogs: CATALOGS };

  it('validates against the current kite catalog', async () => {
    const result = await validateScreen(folders, 'kite-profile');
    expect(result).toMatchObject({ ok: true, value: { clean: true } });
  });

  it('exports TSX with the default and named imports and its own spacing', async () => {
    const result = await exportScreen(folders, 'kite-profile', 'tsx');
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toContain("import { Button, Card } from 'kite-ui';");
    expect(result.value).toContain("import Avatar from 'kite-ui/avatar';");
  });
});

describe('the acme example screens (ADR 36)', () => {
  const folders = { screens: path.join(REPO_ROOT, 'fixtures/screens'), catalogs: CATALOGS };

  it.each(['acme-sign-up', 'acme-account'])(
    '%s validates against the acme catalog',
    async (name) => {
      const result = await validateScreen(folders, name);
      expect(result).toMatchObject({ ok: true, value: { clean: true } });
    },
  );

  it('exports TSX with the card parts as members and the library imports', async () => {
    const result = await exportScreen(folders, 'acme-sign-up', 'tsx');
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toContain(
      "import { Alert, Button, Card, TextField } from '@acme/design-system';",
    );
    expect(result.value).toContain('<Card.Header>Create your account</Card.Header>');
    expect(result.value).toContain('<Card.Footer>');
  });
});

describe('discovery in a temporary folder', () => {
  let root: string;

  const write = (relative: string, text: string) => {
    const target = path.join(root, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  };
  const designSystem = (components: string[] = ['Foo']) =>
    JSON.stringify({
      source: { kind: 'folder', path: '../../lib' },
      components: components.map((name) => ({ name, import: { name } })),
      curation: {
        props: { dropInheritedFrom: [], keepInherited: [], dropMatching: [] },
        overrides: {},
      },
      spacing: { kind: 'flex' },
    });

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'screen-builder-ds-'));
    write('lib/package.json', JSON.stringify({ name: 'lib-ui', version: '1.0.0' }));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('lists folders with a design-system.json by name, with invalid ones as errors', () => {
    write('design-systems/b/design-system.json', designSystem());
    write('design-systems/a/design-system.json', '{ "source": 1 }');
    write('design-systems/c/notes.md', 'no design system here');
    const systems = findDesignSystems(root);
    expect(Object.keys(systems)).toEqual(['a', 'b']);
    expect(systems.a?.file.ok).toBe(false);
    expect(systems.b?.file.ok).toBe(true);
  });

  it('finds nothing when there is no design-systems folder', () => {
    expect(findDesignSystems(root)).toEqual({});
  });

  it('writes the generated files once, and again only when they change', () => {
    write('design-systems/x/design-system.json', designSystem());
    const dir = path.join(root, 'design-systems/x');
    expect(regenerate(dir)).toEqual({ ok: true, value: ['props.ts', 'components.ts'] });
    expect(readFileSync(path.join(dir, 'props.ts'), 'utf8')).toContain(
      "import type { Foo } from 'lib-ui';",
    );
    expect(regenerate(dir)).toEqual({ ok: true, value: [] });
    write('design-systems/x/design-system.json', designSystem(['Foo', 'Bar']));
    expect(regenerate(dir)).toEqual({ ok: true, value: ['props.ts', 'components.ts'] });
  });

  it('imports frame.tsx in components.ts only when the folder has one', () => {
    write('design-systems/x/design-system.json', designSystem());
    const dir = path.join(root, 'design-systems/x');
    regenerate(dir);
    expect(readFileSync(path.join(dir, 'components.ts'), 'utf8')).not.toContain('frame.tsx');
    write('design-systems/x/frame.tsx', 'export const Frame = () => null;');
    regenerate(dir);
    expect(readFileSync(path.join(dir, 'components.ts'), 'utf8')).toContain('./frame.tsx');
  });

  it('reports an invalid design-system.json as an error value', () => {
    write('design-systems/x/design-system.json', '{ "source": 1 }');
    const dir = path.join(root, 'design-systems/x');
    expect(regenerate(dir).ok).toBe(false);
  });

  it('refuses a folder named like a hand-written adapter', async () => {
    write('design-systems/mantine/design-system.json', designSystem());
    const result = await resolveSource('mantine', root);
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? '' : result.error).toContain('hand-written adapter');
  });

  it('lists hand-written adapters first, then the folders', () => {
    write('design-systems/x/design-system.json', designSystem());
    expect(sourceNames(root)).toEqual(['mantine', 'shadcn', 'x']);
  });

  it('names the known design systems for an unknown name', async () => {
    const result = await resolveSource('nope', root);
    expect(result.ok ? '' : result.error).toContain('Known: mantine, shadcn');
  });

  it('has no stack emitter for flex spacing', () => {
    write('design-systems/x/design-system.json', designSystem());
    expect(foundStackEmitter(root, 'x')).toBeUndefined();
  });

  it('reports a library that has no package.json as a failed check', async () => {
    write('design-systems/x/design-system.json', designSystem());
    rmSync(path.join(root, 'lib'), { recursive: true });
    const checked = await checkDesignSystem(root, 'x', path.join(root, 'catalogs'));
    expect(checked.ok && checked.value.failed).toBe(true);
  });

  it('reports a missing catalog with the command that makes it', async () => {
    write('design-systems/x/design-system.json', designSystem());
    const checked = await checkDesignSystem(root, 'x', path.join(root, 'catalogs'));
    if (!checked.ok) throw new Error(checked.error);
    expect(failures(checked.value.results).map((result) => result.fix)).toContain(
      'Run `pnpm cli extract --ds x`.',
    );
  });
});
