import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PLAIN_TASK, type Task, TaskFileSchema } from '../task.ts';
import { TASKS_DIR } from './paths.ts';

/** A file's text, or `undefined` when there is no such file. */
async function readOptional(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Reads `tasks/<screen>/`. Throws when `task.json` is not valid or its target has no file. */
export async function loadTask(screen: string, tasksDir = TASKS_DIR): Promise<Task> {
  const read = (name: string) => readOptional(path.join(tasksDir, screen, name));
  const [json, note, start, reference] = await Promise.all([
    read('task.json'),
    read('note.md'),
    read('Start.tsx'),
    read('Reference.tsx'),
  ]);
  const parsed = TaskFileSchema.safeParse(json === undefined ? PLAIN_TASK : JSON.parse(json));
  if (!parsed.success) throw new Error(`Task ${screen}: ${parsed.error.message}`);
  if (parsed.data.target === 'reference' && reference === undefined) {
    throw new Error(`Task ${screen}: its target is the reference, and it has no Reference.tsx`);
  }
  return {
    ...parsed.data,
    ...(note === undefined ? {} : { note: note.trim().replaceAll(/(?<!\n)\n(?!\n)/g, ' ') }),
    ...(start === undefined ? {} : { start }),
    ...(reference === undefined ? {} : { reference }),
  };
}
