import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type FileLockTimes, withFileLock } from './file-lock.ts';
import { createStore } from './screens.ts';
import type { ScreensStore, Validator } from './store.ts';
import { versionOf } from './version.ts';

const SUFFIX = '.screen.json';

export interface FileStoreOptions {
  /** The screens folder, e.g. "<repo>/screens". Created on first save. */
  readonly dir: string;
  /** Checks specs on load, list and save. Defaults to a shape check only. */
  readonly validate?: Validator;
  /** How long a save waits for another program, for tests. */
  readonly lockTimes?: FileLockTimes;
}

/**
 * A store backed by `<dir>/<name>.screen.json` files. The builder and the MCP server are separate processes
 * that save to the same folder, so a save holds `<name>.screen.json.lock` while it checks and writes.
 */
export function createFileStore({ dir, validate, lockTimes }: FileStoreOptions): ScreensStore {
  const fileFor = (name: string) => path.join(dir, `${name}${SUFFIX}`);
  const read = (name: string) => ifExists(() => readFile(fileFor(name), 'utf8'));

  return createStore(
    {
      async names() {
        const files = await ifExists(() => readdir(dir));
        return (files ?? [])
          .filter((file) => file.endsWith(SUFFIX))
          .map((file) => file.slice(0, -SUFFIX.length));
      },
      read,
      async update(name, decide) {
        await mkdir(dir, { recursive: true });
        const result = await withFileLock(
          `${fileFor(name)}.lock`,
          async (isHeld) => {
            const text = decide(await read(name));
            if (text === undefined) return 'done';
            // Write then rename, so a crash never leaves a half-written screen.
            const temp = `${fileFor(name)}.${process.pid}.${randomUUID()}.tmp`;
            await writeFile(temp, text);
            if (!(await isHeld())) {
              await rm(temp, { force: true });
              return 'busy';
            }
            await rename(temp, fileFor(name));
            return 'done';
          },
          lockTimes,
        );
        return result.locked ? result.value : 'busy';
      },
    },
    validate,
    versionOf,
  );
}

/** Runs a file operation, returning undefined when the file or folder doesn't exist. */
async function ifExists<T>(operation: () => Promise<T>): Promise<T | undefined> {
  try {
    return await operation();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}
