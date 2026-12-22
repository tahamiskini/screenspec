import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Spec, SpecIssue } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { createFileStore } from './file-store.ts';
import { createMemoryStore } from './memory-store.ts';
import type { ScreensStore, Validator } from './store.ts';
import type { SaveRequest } from './testing/save-process.ts';
import { versionOf } from './version.ts';

const spec: Spec = {
  specVersion: 1,
  name: 'Login',
  layout: 'single-column',
  designSystem: { name: 'mantine', version: '9.9.0' },
  regions: { header: [], main: [{ id: 'n1', component: 'Button', slots: { children: ['Go'] } }] },
};

/** Reports one issue per Button, so tests can see validation results come through. */
const validate: Validator = (input) => {
  const text = JSON.stringify(input);
  const count = text.split('"Button"').length - 1;
  return Array.from(
    { length: count },
    (): SpecIssue => ({
      path: 'regions',
      code: 'unknown_component',
      message: 'test issue',
    }),
  );
};

type Setup = (files?: Record<string, string>) => Promise<{
  store: ScreensStore;
  /** The raw text saved for a screen, if any. */
  raw: (name: string) => Promise<string | undefined>;
}>;

const fileSetup: Setup = async (files = {}) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
  for (const [name, text] of Object.entries(files)) {
    await writeFile(path.join(dir, `${name}.screen.json`), text);
  }
  return {
    store: createFileStore({ dir, validate }),
    raw: (name) => readFile(path.join(dir, `${name}.screen.json`), 'utf8').catch(() => undefined),
  };
};

const memorySetup: Setup = async (files = {}) => {
  const texts = { ...files };
  const store = createMemoryStore(texts, validate);
  return {
    store,
    // The memory store copies its input, so read saved text back through a save-free path.
    raw: async (name) => {
      const loaded = await store.load(name);
      return loaded.ok ? `${JSON.stringify(loaded.value.spec)}` : undefined;
    },
  };
};

describe.each<[string, Setup]>([
  ['file store', fileSetup],
  ['memory store', memorySetup],
])('%s', (_name, setup) => {
  it('saves and loads a screen, returning validation issues without blocking the save', async () => {
    const { store } = await setup();
    const saved = await store.save('login', spec);
    expect(saved).toEqual({
      ok: true,
      value: {
        issues: [expect.objectContaining({ message: 'test issue' })],
        version: expect.stringMatching(/^[0-9a-f]{16}$/),
      },
    });
    const loaded = await store.load('login');
    expect(loaded.ok && loaded.value.spec).toEqual(spec);
    expect(loaded.ok && loaded.value.issues).toHaveLength(1);
  });

  it('lists screens by name, with title, layout, design system and issue count', async () => {
    const { store } = await setup();
    await store.save('signup', { ...spec, name: 'Sign up', regions: { header: [], main: [] } });
    await store.save('login', spec);
    expect(await store.list()).toEqual([
      {
        name: 'login',
        title: 'Login',
        layout: spec.layout,
        designSystem: spec.designSystem,
        issueCount: 1,
        version: expect.stringMatching(/^[0-9a-f]{16}$/),
      },
      {
        name: 'signup',
        title: 'Sign up',
        layout: spec.layout,
        designSystem: spec.designSystem,
        issueCount: 0,
        version: expect.stringMatching(/^[0-9a-f]{16}$/),
      },
    ]);
  });

  it('lists nothing when there are no screens', async () => {
    const { store } = await setup();
    expect(await store.list()).toEqual([]);
  });

  it.each(['../secrets', 'Login', 'login page', '', '-login', 'a'.repeat(65)])(
    'rejects the name %j',
    async (name) => {
      const { store } = await setup();
      expect((await store.save(name, spec)).ok).toBe(false);
      const loaded = await store.load(name);
      expect(loaded.ok || loaded.error.code).toBe('invalid_name');
    },
  );

  it('rejects saving something that is not a spec', async () => {
    const { store } = await setup();
    const saved = await store.save('login', { component: 'Button' });
    expect(saved.ok || saved.error.code).toBe('invalid_shape');
    expect(await store.list()).toEqual([]);
  });

  it.each<[string, string, string]>([
    ['a missing screen', 'other', 'not_found'],
    ['a broken file', 'broken', 'invalid_json'],
    ['a file that is not a spec', 'wrong', 'invalid_shape'],
  ])('reports %s on load and leaves it out of the list', async (_case, name, code) => {
    const { store } = await setup({ broken: '{ "specVersion": ', wrong: '{ "hello": 1 }' });
    const loaded = await store.load(name);
    expect(loaded.ok || loaded.error.code).toBe(code);
    expect(await store.list()).toEqual([]);
  });

  it('gives the same version on save, load and list, and a new one when the screen changes', async () => {
    const { store } = await setup();
    const saved = await store.save('login', spec);
    const version = saved.ok ? saved.value.version : undefined;
    const loaded = await store.load('login');
    expect(loaded.ok && loaded.value.version).toBe(version);
    expect((await store.list())[0]?.version).toBe(version);

    const changed = await store.save('login', { ...spec, name: 'Sign in' });
    expect(changed.ok && changed.value.version).not.toBe(version);
  });

  it('replaces a screen only with the version it has now', async () => {
    const { store } = await setup();
    const first = await store.save('login', spec);
    const v1 = first.ok ? first.value.version : '';
    const second = await store.save('login', { ...spec, name: 'Two' }, { expectedVersion: v1 });
    expect(second.ok).toBe(true);
    const v2 = second.ok ? second.value.version : '';

    const stale = await store.save('login', { ...spec, name: 'Three' }, { expectedVersion: v1 });
    expect(stale).toEqual({
      ok: false,
      error: { code: 'conflict', message: expect.any(String), currentVersion: v2 },
    });
    const loaded = await store.load('login');
    expect(loaded.ok && loaded.value.spec.name).toBe('Two');
  });

  it('refuses an expected version when the screen does not exist', async () => {
    const { store } = await setup();
    const saved = await store.save('login', spec, { expectedVersion: 'abc' });
    expect(saved.ok || saved.error.code).toBe('conflict');
    expect(await store.list()).toEqual([]);
  });

  it('creates only when createOnly and there is no screen', async () => {
    const { store } = await setup();
    expect((await store.save('login', spec, { createOnly: true })).ok).toBe(true);
    const again = await store.save('login', { ...spec, name: 'Other' }, { createOnly: true });
    expect(again.ok || again.error.code).toBe('conflict');
    const loaded = await store.load('login');
    expect(loaded.ok && loaded.value.spec.name).toBe('Login');
  });

  it('lets only one of two saves with the same version win', async () => {
    const { store } = await setup();
    const first = await store.save('login', spec);
    const expectedVersion = first.ok ? first.value.version : '';
    const results = await Promise.all([
      store.save('login', { ...spec, name: 'A' }, { expectedVersion }),
      store.save('login', { ...spec, name: 'B' }, { expectedVersion }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it('saves with sorted keys, so files diff cleanly', async () => {
    const { store, raw } = await setup();
    await store.save('login', spec);
    const text = await raw('login');
    expect(Object.keys(JSON.parse(text ?? '{}'))).toEqual([
      'designSystem',
      'layout',
      'name',
      'regions',
      'specVersion',
    ]);
  });
});

describe('file store', () => {
  it('writes 2-space JSON with a final newline and leaves no temp files', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    const store = createFileStore({ dir: path.join(dir, 'screens') });
    await store.save('login', spec);
    const text = await readFile(path.join(dir, 'screens', 'login.screen.json'), 'utf8');
    expect(text.startsWith('{\n  "designSystem"')).toBe(true);
    expect(text.endsWith('}\n')).toBe(true);
    expect(await readdir(path.join(dir, 'screens'))).toEqual(['login.screen.json']);
  });

  it('gives the version of the file bytes, so a change made outside the store is seen', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    const store = createFileStore({ dir });
    const saved = await store.save('login', spec);
    const version = saved.ok ? saved.value.version : '';
    expect(version).toBe(versionOf(await readFile(path.join(dir, 'login.screen.json'), 'utf8')));

    await writeFile(path.join(dir, 'login.screen.json'), JSON.stringify({ ...spec, name: 'Hand' }));
    const stale = await store.save('login', spec, { expectedVersion: version });
    expect(stale.ok || stale.error.code).toBe('conflict');
  });

  // The builder and the MCP server each have a store of their own on the same folder
  it('lets only one of two stores with the same version win', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    const stores = [createFileStore({ dir }), createFileStore({ dir })];
    for (let round = 0; round < 25; round++) {
      const first = await createFileStore({ dir }).save('login', spec);
      const expectedVersion = first.ok ? first.value.version : '';
      const results = await Promise.all(
        stores.map((store, i) =>
          store.save('login', { ...spec, name: `${i}` }, { expectedVersion }),
        ),
      );
      expect(results.map((result) => result.ok || result.error.code).sort()).toEqual([
        'conflict',
        true,
      ]);
    }
  });

  it('lets only one of two stores create a screen', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    const results = await Promise.all(
      [1, 2, 3].map(() => createFileStore({ dir }).save('login', spec, { createOnly: true })),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it('lets only one of two processes with the same version win', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    const store = createFileStore({ dir });
    const start = () =>
      fork(path.join(import.meta.dirname, 'testing/save-process.ts'), [dir], { execArgv: [] });
    const processes = [start(), start()];
    const answer = async (child: ChildProcess) => (await once(child, 'message'))[0];
    try {
      await Promise.all(processes.map(answer));
      for (let round = 0; round < 25; round++) {
        const first = await store.save('login', spec);
        const expectedVersion = first.ok ? first.value.version : '';
        const answers = Promise.all(processes.map(answer));
        for (const [i, child] of processes.entries()) {
          child.send({
            name: 'login',
            spec: { ...spec, name: `${i}` },
            expectedVersion,
          } satisfies SaveRequest);
        }
        expect((await answers).sort()).toEqual(['conflict', 'saved']);
      }
    } finally {
      for (const child of processes) child.kill();
    }
  });

  it('writes nothing while another program holds the screen, and says so', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    const store = createFileStore({ dir, lockTimes: { waitMs: 50 } });
    await writeFile(path.join(dir, 'login.screen.json.lock'), '');
    const saved = await store.save('login', spec);
    expect(saved.ok || saved.error.code).toBe('busy');
    expect(await readdir(dir)).toEqual(['login.screen.json.lock']);
    expect((await store.save('other', spec)).ok).toBe(true);
  });

  it('ignores files that are not screens', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    await writeFile(path.join(dir, 'README.md'), '# notes');
    await writeFile(path.join(dir, 'Bad Name.screen.json'), JSON.stringify(spec));
    expect(await createFileStore({ dir }).list()).toEqual([]);
  });
});
