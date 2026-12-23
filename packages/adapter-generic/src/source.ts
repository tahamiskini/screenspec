import path from 'node:path';
import type {
  ComponentDef,
  DesignSystemFile,
  DesignSystemId,
  DesignSystemSource,
} from '@screen-builder/catalog';
import { extractComponent, loadProgram, type PropsEntry } from '@screen-builder/extract-ts';
import { toImportRef } from './import-ref.ts';
import { catalogSource, libraryPackage, libraryVersion, readDesignSystem } from './library.ts';
import { stackTemplate } from './stack.ts';
import { toCuration } from './to-curation.ts';

/** Options for {@link createGenericSource}. */
export interface GenericSourceOptions {
  /** The parsed `design-system.json`, when the caller has already read it. Otherwise it is read from `dir`. */
  readonly file?: DesignSystemFile;
}

/** The module `props.ts` is read from, relative to the design system folder. */
export const PROPS_MODULE = './props.ts';

/**
 * The CLI's view of a design system folder: its identity, extraction from the generated `props.ts` (as
 * shadcn/ui's adapter does) and the curation from `design-system.json`. Throws, when the source is first
 * used, if the folder has no valid `design-system.json` or its library has no package.json.
 */
export function createGenericSource(
  dir: string,
  options: GenericSourceOptions = {},
): DesignSystemSource {
  const load = (): DesignSystemFile => {
    if (options.file) return options.file;
    const read = readDesignSystem(dir);
    if (!read.ok) throw new Error(read.error);
    return read.value;
  };

  return {
    identify(): DesignSystemId {
      const file = load();
      const name = path.basename(path.resolve(dir));
      return { name, version: libraryVersion(dir, file), source: catalogSource(file) };
    },

    extract(components: readonly string[]): ComponentDef[] {
      const file = load();
      const packageName = libraryPackage(dir, file);
      const wanted = new Set(components);
      const chosen = file.components.filter((entry) => wanted.has(entry.name));
      const refs = new Map(
        chosen.map((entry) => [entry.name, toImportRef(entry.import, packageName)]),
      );
      const entries: PropsEntry[] = chosen
        .map((entry) => entry.name)
        .sort()
        .map((component) => {
          const ref = refs.get(component);
          return {
            component,
            module: PROPS_MODULE,
            propsType: `${component}Props`,
            symbol: ref?.member ? `${ref.name}.${ref.member}` : (ref?.name ?? component),
          };
        });
      // Loaded in name order: TypeScript orders union members by when it first sees them
      const loaded = loadProgram({ cwd: dir, entries });
      const byName = new Map(
        entries.map((entry) => [entry.component, extractComponent(loaded, entry)]),
      );
      return components.flatMap((name): ComponentDef[] => {
        const def = byName.get(name);
        const ref = refs.get(name);
        const entry = chosen.find((candidate) => candidate.name === name);
        if (!def || !ref || !entry) return [];
        return [
          {
            ...def,
            module: ref.from,
            ...(ref.kind === 'default' ? { importKind: 'default' as const } : {}),
            ...(entry.category ? { category: entry.category } : {}),
            ...(entry.inline ? { inline: entry.inline } : {}),
          },
        ];
      });
    },

    get curation() {
      return toCuration(load());
    },

    get stack() {
      const file = load();
      return stackTemplate(file.spacing, libraryPackage(dir, file));
    },
  };
}

/** What a design system's optional `adapter.ts` may export. */
export interface AdapterOverride {
  /** Returns a source that changes parts of extraction or the curation of `base`. */
  readonly source?: (base: DesignSystemSource) => DesignSystemSource;
}

/** The source with the folder's `adapter.ts` applied, when it exports `source`. Loading the module is the caller's job. */
export function withOverride(
  base: DesignSystemSource,
  override?: AdapterOverride,
): DesignSystemSource {
  return override?.source ? override.source(base) : base;
}
