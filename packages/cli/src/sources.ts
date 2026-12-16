import path from 'node:path';
import { mantine } from '@screen-builder/adapter-mantine';
import { shadcn } from '@screen-builder/adapter-shadcn';
import { type DesignSystemSource, err, ok, type Result } from '@screen-builder/catalog';
import { findDesignSystems, loadGenericSource, regenerate } from './design-systems.ts';

/** The repository root: where `design-systems/` and `catalogs/` are. */
export const REPO_ROOT = path.join(import.meta.dirname, '../../..');

/** A design system the CLI knows, with its default Storybook. */
export interface RegisteredSource {
  readonly source: DesignSystemSource;
  /** Absolute path of the Storybook project that documents it, if any. `--storybook` overrides it. */
  readonly storybook?: string;
}

/** Hand-written adapters. Adding one means adding an entry here; a design system folder needs no entry. */
export const SOURCES: Readonly<Record<string, RegisteredSource>> = {
  mantine: { source: mantine, storybook: path.join(REPO_ROOT, 'apps/storybook') },
  shadcn: { source: shadcn },
};

/** The names a folder shares with a hand-written adapter: an error, since a name is one design system. */
function clashes(root: string): string[] {
  return Object.keys(findDesignSystems(root)).filter((name) => name in SOURCES);
}

/** Every design system name: the hand-written adapters, then the folders found under `<root>/design-systems`. */
export function sourceNames(root: string = REPO_ROOT): string[] {
  return [...new Set([...Object.keys(SOURCES), ...Object.keys(findDesignSystems(root))])];
}

/**
 * The source for a design system name: a hand-written adapter, or a found folder, whose generated
 * `props.ts` and `components.ts` are brought up to date first. Fails for an unknown name, a name taken by
 * both, or a folder that can't be read.
 */
export async function resolveSource(
  name: string,
  root: string = REPO_ROOT,
): Promise<Result<RegisteredSource, string>> {
  if (clashes(root).includes(name)) {
    return err(
      `"${name}" is both a hand-written adapter and a folder in design-systems/. Rename the folder.`,
    );
  }
  const registered = SOURCES[name];
  if (registered) return ok(registered);
  const found = findDesignSystems(root)[name];
  if (!found)
    return err(`Unknown design system "${name}". Known: ${sourceNames(root).join(', ')}.`);
  if (!found.file.ok) return found.file;
  const generated = regenerate(found.dir);
  if (!generated.ok) return generated;
  for (const file of generated.value) console.log(`Wrote design-systems/${name}/${file}`);
  return ok({ source: await loadGenericSource(found.dir, found.file.value) });
}
