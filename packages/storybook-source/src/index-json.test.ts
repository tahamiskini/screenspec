import { describe, expect, it } from 'vitest';
import { parseIndex, storyFiles } from './index-json.ts';

const story = (id: string, importPath: string) => ({
  type: 'story',
  subtype: 'story',
  id,
  title: 'Buttons/Button',
  name: 'Primary',
  importPath,
  componentPath: './node_modules/@mantine/core/esm/index.mjs',
  tags: ['dev', 'autodocs'],
  exportName: 'Primary',
});

describe('parseIndex', () => {
  it('returns the stories and leaves out docs entries', () => {
    const index = {
      v: 5,
      entries: {
        'buttons-button--docs': {
          id: 'buttons-button--docs',
          title: 'Buttons/Button',
          name: 'Docs',
          importPath: './src/Button.stories.tsx',
          type: 'docs',
          tags: ['autodocs'],
          storiesImports: [],
        },
        'buttons-button--primary': story('buttons-button--primary', './src/Button.stories.tsx'),
      },
    };
    expect(parseIndex(index)).toEqual({
      ok: true,
      value: [
        {
          id: 'buttons-button--primary',
          title: 'Buttons/Button',
          name: 'Primary',
          importPath: './src/Button.stories.tsx',
          exportName: 'Primary',
          tags: ['dev', 'autodocs'],
        },
      ],
    });
  });

  it.each([
    ['not an object', 'index'],
    ['missing entries', { v: 5 }],
    ['an entry without a title', { v: 5, entries: { a: { id: 'a', name: 'A', type: 'story' } } }],
  ])('rejects an index that is %s', (_case, index) => {
    const result = parseIndex(index);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/^index.json is not a Storybook index/);
  });

  it('rejects an unsupported format version', () => {
    expect(parseIndex({ v: 4, entries: {} })).toEqual({
      ok: false,
      error: 'index.json has format version 4; supported: 5',
    });
  });

  it('rejects a story without an exportName', () => {
    const { exportName: _, ...entry } = story('a--b', './a.stories.tsx');
    expect(parseIndex({ v: 5, entries: { 'a--b': entry } })).toEqual({
      ok: false,
      error: 'index.json story "a--b" has no exportName',
    });
  });
});

describe('storyFiles', () => {
  it('lists each story file once, in index order', () => {
    const index = {
      v: 5,
      entries: {
        a: story('a', './b.stories.tsx'),
        b: story('b', './a.stories.tsx'),
        c: story('c', './b.stories.tsx'),
      },
    };
    const result = parseIndex(index);
    if (!result.ok) throw new Error(result.error);
    expect(storyFiles(result.value)).toEqual(['./b.stories.tsx', './a.stories.tsx']);
  });
});
