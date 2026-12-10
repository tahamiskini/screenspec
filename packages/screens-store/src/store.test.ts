import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Spec, SpecIssue } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { createFileStore } from './file-store.ts';
import { createMemoryStore } from './memory-store.ts';
import type { ScreensStore, Validator } from './store.ts';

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
      value: { issues: [expect.objectContaining({ message: 'test issue' })] },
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
      },
      {
        name: 'signup',
        title: 'Sign up',
        layout: spec.layout,
        designSystem: spec.designSystem,
        issueCount: 0,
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

  it('ignores files that are not screens', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
    await writeFile(path.join(dir, 'README.md'), '# notes');
    await writeFile(path.join(dir, 'Bad Name.screen.json'), JSON.stringify(spec));
    expect(await createFileStore({ dir }).list()).toEqual([]);
  });
});
