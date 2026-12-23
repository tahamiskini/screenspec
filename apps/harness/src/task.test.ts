import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTask } from './runner/load-task.ts';
import { PLAIN_TASK, promptFor, TaskFileSchema } from './task.ts';

describe('promptFor', () => {
  it('is nothing but the task for a screen without a task folder', () => {
    expect(promptFor('login')).toBe('Implement the `login` screen as `src/Screen.tsx`.');
  });

  it('adds the Figma link and the note, and asks for a change when there is a page to start from', () => {
    const task = { ...PLAIN_TASK, start: 'export function Screen() {}', note: 'A note.' };
    expect(
      promptFor('mui-invite', { task, figmaUrl: 'https://figma.test/x' }).split('\n\n'),
    ).toEqual([
      expect.stringContaining('Update `src/Screen.tsx` to match the new design'),
      'The design in Figma: https://figma.test/x',
      'A note.',
    ]);
  });
});

describe('loadTask', () => {
  it('gives the defaults to a screen without a folder', async () => {
    expect(await loadTask('login')).toEqual(PLAIN_TASK);
  });

  it('reads the tasks of this repository', async () => {
    const invite = await loadTask('mui-invite');
    expect(invite.behaviour).toHaveLength(5);
    expect(invite.start).toContain('useState');
    const usage = await loadTask('mui-usage');
    expect(usage).toMatchObject({ target: 'reference', behaviour: [] });
    expect(usage.note).not.toContain('\n');
  });

  it('refuses a reference target without a reference', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'harness-tasks-'));
    await mkdir(path.join(dir, 'x'));
    await writeFile(path.join(dir, 'x/task.json'), '{ "target": "reference" }');
    await expect(loadTask('x', dir)).rejects.toThrow('no Reference.tsx');
  });

  it('refuses a step it does not know', () => {
    const file = { behaviour: [{ name: 'x', steps: [{ hover: 'Send' }] }] };
    expect(TaskFileSchema.safeParse(file).success).toBe(false);
  });
});
