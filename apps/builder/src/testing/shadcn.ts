import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { shadcnMap } from '@screen-builder/adapter-shadcn/components';
import type { Catalog } from '@screen-builder/catalog';

const CATALOGS = path.resolve(import.meta.dirname, '../../../../catalogs');

/** The newest committed shadcn catalog and the component map that renders it, for tests. */
const folder = readdirSync(CATALOGS)
  .filter((name) => name.startsWith('shadcn@'))
  .sort()
  .at(-1);

export const catalog = JSON.parse(
  readFileSync(path.join(CATALOGS, folder ?? '', 'catalog.json'), 'utf8'),
) as Catalog;

export const componentMap = shadcnMap;
