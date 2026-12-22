import { createStore } from './screens.ts';
import type { ScreensStore, Validator } from './store.ts';
import { versionOf } from './version.ts';

/**
 * A store kept in memory, with the same rules as the file store. For tests of the builder API and the
 * MCP server. `files` maps screen names to file text.
 */
export function createMemoryStore(
  files: Readonly<Record<string, string>> = {},
  validate?: Validator,
): ScreensStore {
  const texts = new Map(Object.entries(files));
  return createStore(
    {
      names: async () => [...texts.keys()],
      read: async (name) => texts.get(name),
      update: async (name, decide) => {
        const text = decide(texts.get(name));
        if (text !== undefined) texts.set(name, text);
        return 'done';
      },
    },
    validate,
    versionOf,
  );
}
