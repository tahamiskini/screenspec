import { mantineMap } from '@screen-builder/adapter-mantine/components';
import type { Catalog } from '@screen-builder/catalog';
import { createSpec, type Spec } from '@screen-builder/spec';
import catalogJson from '../../../../catalogs/mantine@9.9.0/catalog.json';
import { withBuiltinParts } from '../canvas/builtin-parts.tsx';
import type { LoadedDesignSystem } from '../design-system-source.ts';

/** The real Mantine catalog and component map, for tests that check behaviour against them. */
export const catalog = catalogJson as unknown as Catalog;

export const componentMap = mantineMap;

/** The Mantine catalog and map as the builder loads them (no frame CSS: jsdom ignores it). */
export const mantine: LoadedDesignSystem = {
  id: 'mantine@9.9.0',
  ...withBuiltinParts({ catalog, componentMap }),
  frameCss: '',
  installedVersion: '9.9.0',
};

/** A new, empty Mantine screen. */
export function emptySpec(name = 'Untitled'): Spec {
  return createSpec(
    { name: catalog.designSystem.name, version: catalog.designSystem.version },
    name,
  );
}
