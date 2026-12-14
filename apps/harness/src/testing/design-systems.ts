import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { mantineMap } from '@screen-builder/adapter-mantine/components';
import { shadcnMap } from '@screen-builder/adapter-shadcn/components';
import type { Catalog, ComponentMap } from '@screen-builder/catalog';
import type { Spec } from '@screen-builder/spec';

const ROOT = path.resolve(import.meta.dirname, '../../../..');

/** A design system as the scorer's tests use it: its committed catalog and its component map. */
export interface TestDesignSystem {
  readonly catalog: Catalog;
  readonly componentMap: ComponentMap<unknown>;
}

function readCatalog(prefix: string): Catalog {
  const folder = readdirSync(path.join(ROOT, 'catalogs'))
    .filter((name) => name.startsWith(`${prefix}@`))
    .sort()
    .at(-1);
  return JSON.parse(
    readFileSync(path.join(ROOT, 'catalogs', folder ?? '', 'catalog.json'), 'utf8'),
  ) as Catalog;
}

/** The committed Mantine and shadcn catalogs, with the real component maps. */
export const mantine: TestDesignSystem = {
  catalog: readCatalog('mantine'),
  componentMap: mantineMap,
};

/** The committed shadcn catalog, with its component map. */
export const shadcn: TestDesignSystem = { catalog: readCatalog('shadcn'), componentMap: shadcnMap };

/** The design systems above by the name a spec gives. */
export const designSystems: Readonly<Record<string, TestDesignSystem | undefined>> = {
  mantine,
  shadcn,
};

/** A saved example screen from `screens/`. */
export function readScreen(name: string): Spec {
  return JSON.parse(
    readFileSync(path.join(ROOT, 'screens', `${name}.screen.json`), 'utf8'),
  ) as Spec;
}

/** The TSX export golden file the builder's tests keep for a screen. */
export function readGoldenTsx(name: string): string {
  return readFileSync(path.join(ROOT, 'apps/builder/src/__golden__/tsx', `${name}.tsx`), 'utf8');
}
