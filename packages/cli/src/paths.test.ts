import { describe, expect, it } from 'vitest';
import { pathForDisplay, pathFrom } from './paths.ts';

describe('pathFrom', () => {
  it.each([
    ['inside the repo, next to the target', '/r', '/r/docs', '/r/docs/screens', 'screens'],
    ['inside the repo, climbing within it', '/r', '/r/docs', '/r/screens', '../screens'],
    ['the same folder', '/r', '/r', '/r', '.'],
    ['a target outside the repo', '/r', '/r/docs', '/x/screens', '/x/screens'],
    ['a folder outside the repo', '/r', '/p/app', '/r/screens', '/r/screens'],
    ['a sibling folder with the same prefix', '/r', '/r-other', '/r/screens', '/r/screens'],
  ])('%s', (_label, root, fromDir, target, expected) => {
    expect(pathFrom(fromDir, target, root)).toBe(expected);
  });
});

describe('pathForDisplay', () => {
  it.each([
    ['inside the cwd', '/w/docs/AGENTS.md', '/w', 'docs/AGENTS.md'],
    ['outside the cwd', '/tmp/x/CLAUDE.md', '/w', '/tmp/x/CLAUDE.md'],
    ['above the cwd', '/AGENTS.md', '/w', '/AGENTS.md'],
  ])('%s', (_label, target, cwd, expected) => {
    expect(pathForDisplay(target, cwd)).toBe(expected);
  });
});
