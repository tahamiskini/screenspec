import type { Catalog, ComponentMap } from '@screen-builder/catalog';
import { createSpec, type Spec, SUPPORTED_IR_VERSION } from '@screen-builder/spec';
import type { ElementType } from 'react';
import { withBuiltinParts } from './canvas/builtin-parts.tsx';

/** What a design system's component map module gives the builder, loaded lazily (ADR 27). */
export interface MapModule {
  readonly componentMap: ComponentMap<ElementType>;
  /** CSS text the design system needs inside the canvas frame, e.g. its reset and component styles. */
  readonly frameCss: string;
}

/** Lazy loaders for component maps, by design system name (`orbit`). */
export type MapLoaders = Readonly<Record<string, () => Promise<MapModule>>>;

/** Lazy loaders for catalog JSON, keyed by file path as `import.meta.glob` makes them. */
export type CatalogLoaders = Readonly<Record<string, () => Promise<unknown>>>;

/** A catalog and the component map that renders it, ready to use. */
export interface LoadedDesignSystem {
  /** `name@version` of the catalog, e.g. "orbit@1.0.0". */
  readonly id: string;
  readonly catalog: Catalog;
  readonly componentMap: ComponentMap<ElementType>;
  readonly frameCss: string;
  /**
   * The version the component map renders: the newest catalog of this design system, since catalogs are
   * extracted from the installed package. A catalog with another version is an older, pinned one.
   */
  readonly installedVersion: string;
}

/** Which catalogs and component maps this builder has, and how to load them. */
export interface DesignSystemSource {
  /** Every catalog found, as `name@version`, newest last within a name. */
  readonly catalogIds: readonly string[];
  /**
   * The catalogs a new screen can start from: the newest of each design system that has a component map,
   * in the order the maps are registered, without the unlisted ones. The first is the default when none was used before.
   */
  readonly forNewScreens: readonly string[];
  /** Loads a catalog and its component map. Rejects with a message fit for the user when either is missing. */
  load(id: string): Promise<LoadedDesignSystem>;
}

/** `{ name: 'orbit', version: '1.0.0' }` for "orbit@1.0.0". */
export function parseDesignSystemId(id: string): { name: string; version: string } {
  const at = id.lastIndexOf('@');
  return at <= 0 ? { name: id, version: '' } : { name: id.slice(0, at), version: id.slice(at + 1) };
}

/** `orbit@1.0.0` for a spec's `designSystem`. */
export function designSystemId(designSystem: { name: string; version: string }): string {
  return `${designSystem.name}@${designSystem.version}`;
}

/** A new, empty screen for a catalog id. */
export function emptySpec(id: string, name = 'Untitled'): Spec {
  return createSpec(parseDesignSystemId(id), name);
}

const byVersion = new Intl.Collator('en', { numeric: true }).compare;

/** Combines catalog files and component map loaders into a source. Pure: the loaders do the I/O. */
export function createDesignSystemSource(options: {
  readonly catalogs: CatalogLoaders;
  readonly maps: MapLoaders;
  /** Design system names left out of `forNewScreens`. Their screens still load. */
  readonly unlisted?: readonly string[];
  /**
   * Design systems whose library is cloned from git (ADR 36). The clone is gitignored, so on a fresh
   * checkout it is missing, and loading the component map fails: the error then says to fetch it. For every
   * other design system it says to run `pnpm install`.
   */
  readonly gitSources?: readonly string[];
  /**
   * What to do when a catalog or design system was added after this list was made, as the end of a sentence.
   * Default: reload the page. The MCP App preview is a built file, so it has to be built again.
   */
  readonly refresh?: string;
}): DesignSystemSource {
  const ifJustAdded = `If it was just added, ${options.refresh ?? 'reload this page'}.`;
  const loaders = new Map<string, () => Promise<unknown>>();
  for (const [file, load] of Object.entries(options.catalogs)) {
    const id = /([^/]+@[^/]+)\/catalog\.json$/.exec(file)?.[1];
    if (id) loaders.set(id, load);
  }
  const catalogIds = [...loaders.keys()].sort((a, b) => {
    const left = parseDesignSystemId(a);
    const right = parseDesignSystemId(b);
    return left.name.localeCompare(right.name) || byVersion(left.version, right.version);
  });
  const newest = new Map<string, string>();
  for (const id of catalogIds)
    newest.set(parseDesignSystemId(id).name, parseDesignSystemId(id).version);

  return {
    catalogIds,
    forNewScreens: Object.keys(options.maps).flatMap((name) => {
      if (options.unlisted?.includes(name)) return [];
      const version = newest.get(name);
      return version === undefined ? [] : [`${name}@${version}`];
    }),

    async load(id) {
      const { name, version } = parseDesignSystemId(id);
      const loadCatalog = loaders.get(id);
      if (!loadCatalog) {
        throw new Error(
          `This screen uses ${name} ${version}. There is no \`catalogs/${id}\` here. ${ifJustAdded}`,
        );
      }
      const loadMap = options.maps[name];
      if (!loadMap) {
        throw new Error(
          `This screen uses ${name} ${version}. No component map is registered for ${name}. ${ifJustAdded}`,
        );
      }
      const [catalog, map] = await Promise.all([
        loadCatalog(),
        loadMap().catch((cause: unknown) => {
          const fix = options.gitSources?.includes(name)
            ? `It comes from a git repository: if its clone is missing on this machine, run \`pnpm cli fetch --ds ${name}\`, then \`pnpm install\`, and reload.`
            : 'If it is not installed on this machine, run `pnpm install` in the repository and reload.';
          throw new Error(
            `The library of ${name} could not be loaded. ${fix} (${cause instanceof Error ? cause.message : String(cause)})`,
            { cause },
          );
        }),
      ]);
      if ((catalog as Catalog).irVersion !== SUPPORTED_IR_VERSION) {
        throw new Error(
          `${id} uses catalog format ${String((catalog as Catalog).irVersion)}, but this builder reads format ${SUPPORTED_IR_VERSION}. Re-run the extract command.`,
        );
      }
      return {
        id,
        ...withBuiltinParts({ catalog: catalog as Catalog, componentMap: map.componentMap }),
        frameCss: map.frameCss,
        installedVersion: newest.get(name) ?? version,
      };
    },
  };
}
