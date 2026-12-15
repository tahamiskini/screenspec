import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createStore } from './screens.ts';
import type { ScreensStore, Validator } from './store.ts';
import { versionOf } from './version.ts';

const SUFFIX = '.screen.json';

export interface FileStoreOptions {
  /** The screens folder, e.g. "<repo>/screens". Created on first save. */
  readonly dir: string;
  /** Checks specs on load, list and save. Defaults to a shape check only. */
  readonly validate?: Validator;
}

/** A store backed by `<dir>/<name>.screen.json` files. */
export function createFileStore({ dir, validate }: FileStoreOptions): ScreensStore {
  const fileFor = (name: string) => path.join(dir, `${name}${SUFFIX}`);

  return createStore(
    {
      async names() {
        const files = await ifExists(() => readdir(dir));
        return (files ?? [])
          .filter((file) => file.endsWith(SUFFIX))
          .map((file) => file.slice(0, -SUFFIX.length));
      },
      read: (name) => ifExists(() => readFile(fileFor(name), 'utf8')),
      async write(name, text) {
        await mkdir(dir, { recursive: true });
        // Write then rename, so a crash never leaves a half-written screen.
        const temp = `${fileFor(name)}.${process.pid}.${randomUUID()}.tmp`;
        await writeFile(temp, text);
        await rename(temp, fileFor(name));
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
