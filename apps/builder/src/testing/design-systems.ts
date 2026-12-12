import { createDesignSystemSource, type LoadedDesignSystem } from '../design-system-source.ts';

/**
 * A design system source over loaded design systems, like the registry is over files and lazy imports.
 */
export function testSource(
  loaded: readonly LoadedDesignSystem[],
  /** Design systems that have a catalog but no component map registered. */
  withoutMap: readonly LoadedDesignSystem[] = [],
) {
  return createDesignSystemSource({
    catalogs: Object.fromEntries(
      [...loaded, ...withoutMap].map((design) => [
        `catalogs/${design.id}/catalog.json`,
        async () => design.catalog,
      ]),
    ),
    maps: Object.fromEntries(
      loaded.map((design) => [
        design.catalog.designSystem.name,
        async () => ({ componentMap: design.componentMap, frameCss: design.frameCss }),
      ]),
    ),
  });
}
