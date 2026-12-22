import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { handleDesignSystems } from './design-systems-api.ts';
import { makeRepo, type TempRepo, writeBuiltInCatalog } from './testing/repo.ts';

const repos: TempRepo[] = [];
function repo(options?: Parameters<typeof makeRepo>[0]) {
  const made = makeRepo(options);
  repos.push(made);
  return made;
}
afterAll(() => {
  for (const { root } of repos) rmSync(path.dirname(root), { recursive: true, force: true });
});

const call = (r: TempRepo, method: string, url: string, body?: unknown) =>
  handleDesignSystems(r.env, method, url, body);

/** Every file under the repository, relative, sorted, without node_modules. */
function files(root: string): string[] {
  return (readdirSync(root, { recursive: true, withFileTypes: true }) as import('node:fs').Dirent[])
    .filter((entry) => entry.isFile() && !entry.parentPath.includes('node_modules'))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
    .sort();
}

describe('GET /api/design-systems', () => {
  it('lists built-in design systems, then found ones, and hides unlisted ones', async () => {
    const r = repo();
    writeBuiltInCatalog(r.root, 'alpha', '1.0.0', 3);
    expect((await call(r, 'GET', '')).body).toEqual([
      {
        name: 'alpha',
        builtIn: true,
        source: { kind: 'catalog', label: 'npm:@alpha/core' },
        catalogVersion: '1.0.0',
        components: 3,
        changed: false,
        status: 'current',
      },
    ]);

    const saved = await call(r, 'PUT', '/zed', { file: r.file('zed') });
    expect(saved.status).toBe(200);
    // an unlisted design system is still found, but not shown
    const hidden = { ...r.file('hidden'), listed: false };
    await call(r, 'PUT', '/hidden', { file: hidden });

    const list = (await call(r, 'GET', '')).body as { name: string }[];
    expect(list.map((item) => item.name)).toEqual(['alpha', 'zed']);
    expect(list[1]).toMatchObject({
      name: 'zed',
      builtIn: false,
      source: { kind: 'folder', path: '../../../libs/kite-ui' },
      components: 3,
      changed: false,
      status: 'current',
      catalogVersion: expect.stringMatching(/^0\.1\.0-[0-9a-f]{8}$/),
    });
    expect(list[1]).toHaveProperty(
      'installedVersion',
      (list[1] as unknown as { catalogVersion: string }).catalogVersion,
    );
  }, 120_000);

  it('says a folder changed when the library no longer matches its catalog', async () => {
    const r = repo();
    await call(r, 'PUT', '/zed', { file: r.file('zed') });
    writeFileSync(path.join(r.library, 'src/extra.ts'), 'export const extra = 1;\n');
    const [item] = (await call(r, 'GET', '')).body as Record<string, unknown>[];
    expect(item).toMatchObject({ status: 'changed', changed: true });
    expect(item?.installedVersion).not.toBe(item?.catalogVersion);
  }, 120_000);

  it('shows a design system without a catalog, and one whose library is gone', async () => {
    const r = repo();
    await call(r, 'PUT', '/zed', { file: r.file('zed') });
    rmSync(path.join(r.root, 'catalogs'), { recursive: true });
    expect(((await call(r, 'GET', '')).body as { status: string }[])[0]?.status).toBe('no-catalog');
    rmSync(path.join(r.library, 'package.json'));
    expect(((await call(r, 'GET', '')).body as { status: string }[])[0]?.status).toBe('error');
  }, 120_000);
});

describe('POST /api/design-systems/link', () => {
  it('reads a library folder, by absolute or repository-relative path, and writes nothing', async () => {
    const r = repo();
    const before = files(r.root);
    const relative = path.relative(r.root, r.library);
    for (const text of [r.library, relative]) {
      expect(await call(r, 'POST', '/link', { name: 'acme', path: text })).toEqual({
        status: 200,
        body: {
          packageName: 'kite-ui',
          version: '0.1.0',
          catalogVersion: expect.stringMatching(/^0\.1\.0-[0-9a-f]{8}$/),
          folder: r.library,
          sourcePath: r.library,
          exportKeys: ['.', './avatar', './styles.css'],
          moduleFiles: {
            'kite-ui': path.join(r.library, 'src/index.ts'),
            'kite-ui/avatar': path.join(r.library, 'src/avatar.tsx'),
            'kite-ui/styles.css': path.join(r.library, 'src/styles.css'),
          },
          typesEntry: 'src/index.ts',
          hasStorybook: false,
        },
      });
    }
    expect(files(r.root)).toEqual(before);
  });

  it('gives a path relative to the design system folder for a library inside the repository', async () => {
    const r = repo();
    mkdirSync(path.join(r.root, 'fixtures/inside'), { recursive: true });
    writeFileSync(
      path.join(r.root, 'fixtures/inside/package.json'),
      JSON.stringify({ name: 'inside', version: '1.0.0' }),
    );
    const response = await call(r, 'POST', '/link', { name: 'acme', path: 'fixtures/inside' });
    expect(response.body).toMatchObject({ sourcePath: '../../fixtures/inside', exportKeys: ['.'] });
  });

  it.each([
    ['an uppercase name', { name: 'Acme', path: '.' }, 400, 'invalid_name'],
    ['a name with a slash', { name: '../x', path: '.' }, 400, 'invalid_name'],
    ['a name that starts with a digit', { name: '1x', path: '.' }, 400, 'invalid_name'],
    ['a route name', { name: 'check', path: '.' }, 400, 'invalid_name'],
    ['a missing field', { name: 'acme' }, 422, 'invalid_body'],
    ['an extra field', { name: 'acme', path: '.', more: 1 }, 422, 'invalid_body'],
    ['no body', undefined, 400, 'invalid_json'],
  ])('refuses %s', async (_name, body, status, code) => {
    const r = repo();
    expect(await call(r, 'POST', '/link', body)).toEqual({
      status,
      body: { code, message: expect.any(String) },
    });
  });

  it('refuses a name already taken by a folder or a catalog, and a path that is not a library', async () => {
    const r = repo();
    writeBuiltInCatalog(r.root, 'alpha', '1.0.0', 1);
    await call(r, 'PUT', '/zed', { file: r.file('zed') });
    expect(await call(r, 'POST', '/link', { name: 'alpha', path: r.library })).toMatchObject({
      status: 409,
      body: { code: 'name_taken' },
    });
    expect(await call(r, 'POST', '/link', { name: 'zed', path: r.library })).toMatchObject({
      status: 409,
      body: { code: 'name_taken' },
    });
    expect(
      await call(r, 'POST', '/link', { name: 'acme', path: path.join(r.root, 'nope') }),
    ).toMatchObject({
      status: 422,
      body: { code: 'not_a_library' },
    });
    expect(await call(r, 'POST', '/link', { name: 'acme', path: r.root })).toMatchObject({
      status: 422,
      body: { code: 'not_a_library', message: expect.stringContaining('no package.json') },
    });
  }, 120_000);
});

describe('POST /api/design-systems/inspect', () => {
  it('returns the exports with props, providers and CSS, and writes nothing', async () => {
    const r = repo();
    const before = files(r.root);
    const response = await call(r, 'POST', '/inspect', { name: 'acme', path: r.library });
    expect(response.status).toBe(200);
    const body = response.body as {
      exports: { name: string; module: string; propsRead: boolean }[];
      providers: { name: string }[];
      cssFiles: string[];
      problems: string[];
    };
    expect(body.exports.map(({ name, module }) => [name, module])).toEqual([
      ['Avatar', 'kite-ui/avatar'],
      ['Button', 'kite-ui'],
      ['Card', 'kite-ui'],
      ['ThemeProvider', 'kite-ui'],
    ]);
    expect(body.exports.every((item) => item.propsRead)).toBe(true);
    expect(body.providers.map((item) => item.name)).toEqual(['ThemeProvider']);
    expect(body.cssFiles).toEqual(['kite-ui/styles.css']);
    expect(body.problems).toEqual([]);
    expect(files(r.root)).toEqual(before);
  });

  it('reports a Storybook that could not be read, and still inspects', async () => {
    const r = repo();
    const response = await call(r, 'POST', '/inspect', {
      name: 'acme',
      path: r.library,
      storybookDir: path.join(r.root, 'no-storybook'),
    });
    expect(response.status).toBe(200);
    expect((response.body as { problems: string[] }).problems[0]).toContain(
      'Storybook was not read',
    );
  });

  it('passes the Storybook examples on as story args', async () => {
    const r = repo();
    const env = {
      ...r.env,
      readStorybook: () => ({
        ok: true as const,
        value: {
          skipped: [],
          components: [
            {
              name: 'Button',
              symbol: 'Button',
              story: 'button--primary',
              files: [],
              examples: [
                { name: 'Primary', story: 'button--primary', args: { variant: 'outline' } },
              ],
            },
          ],
        },
      }),
    };
    const response = await handleDesignSystems(env, 'POST', '/inspect', {
      name: 'acme',
      path: r.library,
      storybookDir: 'anywhere',
    });
    const { exports } = response.body as { exports: { name: string; storyArgs?: unknown }[] };
    expect(exports.find((item) => item.name === 'Button')?.storyArgs).toEqual({
      variant: ['outline'],
    });
  });

  it('refuses a folder that is not a library', async () => {
    const r = repo();
    expect(await call(r, 'POST', '/inspect', { name: 'acme', path: r.root })).toMatchObject({
      status: 422,
      body: { code: 'not_a_library' },
    });
  });
});

describe('POST /api/design-systems/draft and /check', () => {
  it('builds the catalog and the open decisions in memory, and writes nothing', async () => {
    const r = repo();
    const before = files(r.root);
    const response = await call(r, 'POST', '/draft', { name: 'acme', file: r.file('acme') });
    expect(response.status).toBe(200);
    const body = response.body as {
      catalog: {
        components: Record<string, { props: Record<string, unknown> }>;
        designSystem: { name: string };
      };
      report: { dropped: Record<string, number>; unused: unknown[] };
      openDecisions: unknown[];
      openDecisionCounts: Record<string, number>;
    };
    expect(body.catalog.designSystem).toMatchObject({
      name: 'acme',
      source: 'folder:../../../libs/kite-ui',
    });
    expect(Object.keys(body.catalog.components)).toEqual(['Button', 'Avatar', 'Card']);
    expect(Object.keys(body.catalog.components.Button?.props ?? {})).toEqual(
      expect.arrayContaining(['variant', 'size', 'disabled']),
    );
    expect(body.report.unused).toEqual([]);
    expect(body.openDecisionCounts).toEqual({ Button: 0, Avatar: 0, Card: 0 });
    expect(files(r.root)).toEqual(before);
  }, 120_000);

  it('adds the decisions the wizard sends to the open ones', async () => {
    const r = repo();
    const response = await call(r, 'POST', '/draft', {
      name: 'acme',
      file: r.file('acme'),
      decisions: {
        suggestedParts: [
          {
            name: 'CardSection',
            owner: 'Card',
            via: 'static',
            importName: 'Card',
            member: 'Section',
          },
        ],
      },
    });
    expect((response.body as { openDecisionCounts: unknown }).openDecisionCounts).toEqual({
      Button: 0,
      Avatar: 0,
      Card: 1,
    });
  }, 120_000);

  it.each([
    [
      'a file that is not a design system',
      { name: 'acme', file: { source: 1 } },
      422,
      'invalid_file',
    ],
    ['a bad name', { name: 'Acme', file: {} }, 400, 'invalid_name'],
    ['an unknown field', { name: 'acme', file: {}, extra: 1 }, 422, 'invalid_body'],
  ])('refuses %s', async (_name, body, status, code) => {
    const r = repo();
    for (const route of ['/draft', '/check']) {
      expect(await call(r, 'POST', route, body)).toMatchObject({ status, body: { code } });
    }
  });

  it('refuses an npm source that is not installed, and a library that is not there', async () => {
    const r = repo();
    const npm = {
      ...r.file('acme'),
      source: { kind: 'npm' as const, package: 'kite-ui', version: '1.0.0' },
    };
    const notInstalled = await call(r, 'POST', '/draft', { name: 'acme', file: npm });
    expect(notInstalled).toMatchObject({ status: 422, body: { code: 'not_a_library' } });
    expect(JSON.stringify(notInstalled.body)).toContain('kite-ui is not installed');
    const missing = { ...r.file('acme'), source: { kind: 'folder' as const, path: '/nowhere' } };
    expect(await call(r, 'POST', '/check', { name: 'acme', file: missing })).toMatchObject({
      status: 422,
      body: { code: 'not_a_library' },
    });
  });

  it('runs the check kit against the draft, and reports a component whose import does not exist', async () => {
    const r = repo();
    const good = await call(r, 'POST', '/check', { name: 'acme', file: r.file('acme') });
    expect(good.status).toBe(200);
    const { results, failed } = good.body as {
      results: { stage: string; status: string }[];
      failed: boolean;
    };
    expect(failed).toBe(false);
    expect(results.map((result) => result.stage)).toEqual(
      expect.arrayContaining(['discovery', 'catalog', 'export', 'import']),
    );
    expect(results.every((result) => result.stage !== 'render')).toBe(true);

    const file = r.file('acme');
    const broken = {
      ...file,
      components: [...file.components, { name: 'Ghost', import: { name: 'Ghost' } }],
    };
    const bad = await call(r, 'POST', '/check', { name: 'acme', file: broken });
    expect((bad.body as { failed: boolean }).failed).toBe(true);
    expect(
      (bad.body as { results: { component?: string; status: string }[] }).results.filter(
        (result) => result.component === 'Ghost' && result.status === 'fail',
      ).length,
    ).toBeGreaterThan(0);
  }, 180_000);
});

describe('PUT /api/design-systems/<name>', () => {
  it('writes the folder and the catalog, installs, and checks', async () => {
    const r = repo();
    const response = await call(r, 'PUT', '/acme', { file: r.file('acme') });
    expect(response).toEqual({
      status: 200,
      body: {
        catalogId: expect.stringMatching(/^acme@0\.1\.0-[0-9a-f]{8}$/),
        created: true,
        results: expect.any(Array),
        failed: false,
        install: { ok: true, lines: ['Done'] },
        restartNeeded: true,
      },
    });
    expect(r.installs).toEqual(['@screen-builder/design-system-acme']);

    const written = files(r.root);
    const catalog = (response.body as { catalogId: string }).catalogId;
    expect(written).toEqual([
      `catalogs/${catalog}/catalog.json`,
      `catalogs/${catalog}/raw.json`,
      'design-systems/acme/components.ts',
      'design-systems/acme/design-system.json',
      'design-systems/acme/package.json',
      'design-systems/acme/props.ts',
      'design-systems/acme/tsconfig.json',
      'tsconfig.base.json',
    ]);
    const pkg = JSON.parse(
      readFileSync(path.join(r.root, 'design-systems/acme/package.json'), 'utf8'),
    );
    expect(pkg).toMatchObject({
      name: '@screen-builder/design-system-acme',
      dependencies: {
        '@screen-builder/adapter-generic': 'workspace:*',
        '@screen-builder/catalog': 'workspace:*',
        '@types/react': '19.3.3',
        'kite-ui': 'link:../../../libs/kite-ui',
        react: '19.3.1',
      },
    });
    expect(readFileSync(path.join(r.root, 'design-systems/acme/props.ts'), 'utf8')).toContain(
      'export type ButtonProps = ComponentProps<typeof Button>',
    );
    expect(
      JSON.parse(readFileSync(path.join(r.root, 'design-systems/acme/design-system.json'), 'utf8')),
    ).toEqual(r.file('acme'));
  }, 180_000);

  it('updates an existing design system, and never touches frame.tsx or adapter.ts', async () => {
    const r = repo();
    await call(r, 'PUT', '/acme', { file: r.file('acme') });
    const dir = path.join(r.root, 'design-systems/acme');
    writeFileSync(path.join(dir, 'frame.tsx'), '// mine\n');
    writeFileSync(path.join(dir, 'adapter.ts'), '// mine too\nexport {};\n');
    const file = r.file('acme');
    const second = await call(r, 'PUT', '/acme', {
      file: { ...file, components: file.components.slice(0, 2) },
    });
    expect(second.body).toMatchObject({ created: false, failed: false });
    expect(readFileSync(path.join(dir, 'frame.tsx'), 'utf8')).toBe('// mine\n');
    expect(readFileSync(path.join(dir, 'adapter.ts'), 'utf8')).toBe('// mine too\nexport {};\n');
    expect(readFileSync(path.join(dir, 'components.ts'), 'utf8')).toContain(
      "import * as frame from './frame.tsx'",
    );
    expect(readFileSync(path.join(dir, 'design-system.json'), 'utf8')).not.toContain('"Card"');
  }, 180_000);

  it('answers 422 when the install fails, keeps the folder, and writes no catalog', async () => {
    const r = repo({ installer: async () => ({ ok: false, lines: ['ERR_PNPM_FETCH_404'] }) });
    const response = await call(r, 'PUT', '/acme', { file: r.file('acme') });
    expect(response).toEqual({
      status: 422,
      body: {
        code: 'install_failed',
        message: expect.any(String),
        install: { ok: false, lines: ['ERR_PNPM_FETCH_404'] },
      },
    });
    expect(existsSync(path.join(r.root, 'design-systems/acme/design-system.json'))).toBe(true);
    expect(readdirSync(path.join(r.root, 'catalogs'))).toEqual([]);
  });

  it.each([
    ['a bad name', 'Acme', { file: {} }, 400, 'invalid_name'],
    ['a name with dots', '..', { file: {} }, 400, 'invalid_name'],
    ['no body', 'acme', undefined, 400, 'invalid_json'],
    ['an invalid file', 'acme', { file: { source: 1 } }, 422, 'invalid_file'],
    ['an extra field', 'acme', { file: {}, more: 1 }, 422, 'invalid_body'],
  ])('refuses %s without writing', async (_name, name, body, status, code) => {
    const r = repo();
    const before = files(r.root);
    expect(await call(r, 'PUT', `/${name}`, body)).toMatchObject({ status, body: { code } });
    expect(files(r.root)).toEqual(before);
  });

  it('refuses a name a hand-written adapter has, an npm source that is not installed and a library that is not there', async () => {
    const r = repo();
    writeBuiltInCatalog(r.root, 'alpha', '1.0.0', 1);
    const before = files(r.root);
    expect(await call(r, 'PUT', '/alpha', { file: r.file('alpha') })).toMatchObject({
      status: 409,
      body: { code: 'name_taken' },
    });
    const npm = {
      ...r.file('acme'),
      source: { kind: 'npm' as const, package: 'x', version: '1.0.0' },
    };
    expect(await call(r, 'PUT', '/acme', { file: npm })).toMatchObject({
      status: 422,
      body: { code: 'not_a_library' },
    });
    const missing = { ...r.file('acme'), source: { kind: 'folder' as const, path: '/nowhere' } };
    expect(await call(r, 'PUT', '/acme', { file: missing })).toMatchObject({
      status: 422,
      body: { code: 'not_a_library' },
    });
    expect(files(r.root)).toEqual(before);
    expect(r.installs).toEqual([]);
  });

  it('writes only inside its own folders, whatever the library path says', async () => {
    const r = repo();
    await call(r, 'PUT', '/acme', { file: r.file('acme') });
    const outside = files(r.root).filter(
      (file) =>
        !file.startsWith('design-systems/acme/') &&
        !file.startsWith('catalogs/acme@') &&
        file !== 'tsconfig.base.json',
    );
    expect(outside).toEqual([]);
  }, 180_000);
});

describe('GET /api/design-systems/<name>', () => {
  it('returns the saved file with its versions, and 404 for built-in and unknown ones', async () => {
    const r = repo();
    writeBuiltInCatalog(r.root, 'alpha', '1.0.0', 1);
    await call(r, 'PUT', '/acme', { file: r.file('acme') });
    const found = await call(r, 'GET', '/acme');
    expect(found).toEqual({
      status: 200,
      body: {
        name: 'acme',
        file: r.file('acme'),
        packageName: 'kite-ui',
        libraryFolder: r.library,
        hasFrame: false,
        hasAdapter: false,
        installedVersion: expect.any(String),
        catalogVersion: expect.any(String),
        status: 'current',
      },
    });
    expect(await call(r, 'GET', '/alpha')).toMatchObject({
      status: 404,
      body: { code: 'not_found', message: expect.stringContaining('built-in') },
    });
    expect(await call(r, 'GET', '/nope')).toMatchObject({ status: 404 });
  }, 180_000);
});

describe('POST /api/design-systems/<name>/diff', () => {
  it('reports what a new extraction changes and the saved screens it would break, writing nothing', async () => {
    const r = repo();
    await call(r, 'PUT', '/acme', { file: r.file('acme') });
    const saved = (await call(r, 'GET', '/acme')).body as { catalogVersion: string };
    // A saved screen that sets Button's `size`
    writeFileSync(
      path.join(r.root, 'screens/profile.screen.json'),
      JSON.stringify({
        specVersion: 1,
        name: 'Profile',
        designSystem: { name: 'acme', version: saved.catalogVersion },
        layout: 'single-column',
        regions: { main: [{ id: 'n1', component: 'Button', props: { size: 'sm' }, slots: {} }] },
      }),
    );
    // The library renames the prop
    const button = path.join(r.library, 'src/button.tsx');
    writeFileSync(button, readFileSync(button, 'utf8').replaceAll('size', 'scale'));
    const before = files(r.root);

    const response = await call(r, 'POST', '/acme/diff', {});
    expect(response.status).toBe(200);
    const body = response.body as {
      before: string;
      after: string;
      lines: string[];
      report: { broken: { name: string }[]; diff: unknown };
    };
    expect(body.before).toBe(`acme@${saved.catalogVersion}`);
    expect(body.after).not.toBe(body.before);
    expect(body.lines.join('\n')).toContain('size');
    expect(body.report).toMatchObject({
      broken: [{ name: 'profile' }],
    });
    expect(files(r.root)).toEqual(before);
  }, 180_000);

  it('is empty when nothing changed, and refuses what it cannot compare', async () => {
    const r = repo();
    await call(r, 'PUT', '/acme', { file: r.file('acme') });
    const same = await call(r, 'POST', '/acme/diff', { file: r.file('acme') });
    const unchanged = same.body as { before: string; after: string; lines: string[] };
    expect(unchanged.after).toBe(unchanged.before);
    expect(unchanged.lines.join('\n')).not.toContain('~');
    expect(await call(r, 'POST', '/nope/diff', {})).toMatchObject({ status: 404 });
    expect(await call(r, 'POST', '/acme/diff', { file: { source: 1 } })).toMatchObject({
      status: 422,
      body: { code: 'invalid_file' },
    });
  }, 180_000);
});

describe('routing', () => {
  it.each([
    ['PUT', '', 405],
    ['DELETE', '/acme', 405],
    ['GET', '/link', 400],
    ['POST', '/acme', 405],
    ['GET', '/acme/diff', 404],
    ['POST', '/a/b/c', 404],
  ])('answers %s %s with %s', async (method, url, status) => {
    expect((await call(repo(), method, url, {})).status).toBe(status);
  });
});
