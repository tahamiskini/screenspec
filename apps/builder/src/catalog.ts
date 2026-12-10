import { mantineMap } from '@screen-builder/adapter-mantine/components';
import type { Catalog } from '@screen-builder/catalog';
import { createSpec, type Spec } from '@screen-builder/spec';
import catalogJson from '../../../catalogs/mantine@9.9.0/catalog.json';

/** The design system the builder edits. v1 has one (DESIGN.md §1). */
export const catalog = catalogJson as unknown as Catalog;

export const componentMap = mantineMap;

/** A new, empty screen for this catalog. */
export function emptySpec(name = 'Untitled'): Spec {
  const { name: ds, version } = catalog.designSystem;
  return createSpec({ name: ds, version }, name);
}
