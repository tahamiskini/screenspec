import { createFileStore, readCatalog } from '@screen-builder/screens-store';
import { loadDesignSystemNames } from './design-system-names.ts';
import { loadTask } from './load-task.ts';
import type { LoadedScreen } from './run-one.ts';

/** Loads the saved screens by name with their catalogs and the design system's names. Throws when one is missing. */
export async function loadScreens(
  names: readonly string[],
  screensDir: string,
  catalogsDir: string,
): Promise<Map<string, LoadedScreen>> {
  const store = createFileStore({ dir: screensDir });
  const screens = new Map<string, LoadedScreen>();
  for (const name of names) {
    const loaded = await store.load(name);
    if (!loaded.ok) throw new Error(`Screen ${name}: ${loaded.error.message}`);
    const { spec } = loaded.value;
    const id = `${spec.designSystem.name}@${spec.designSystem.version}`;
    const catalog = readCatalog(catalogsDir, id);
    if (!catalog.ok) throw new Error(`Screen ${name}: ${catalog.error}`);
    const names = await loadDesignSystemNames(catalogsDir, id, spec.designSystem.name);
    const task = await loadTask(name);
    screens.set(name, { name, spec, catalog: catalog.value, task, ...(names ? { names } : {}) });
  }
  return screens;
}
