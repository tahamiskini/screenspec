import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { type Catalog, err, ok, type Result } from '@screen-builder/catalog';
import {
  checkShape,
  type Spec,
  type SpecIssue,
  SUPPORTED_IR_VERSION,
  validate,
} from '@screen-builder/spec';
import type { Validator } from './store.ts';

/** A catalog id such as `mantine@9.9.0`. Safe to join onto the catalogs folder. */
const CATALOG_ID = /^[\w.-]+@[\w.-]+$/;

/** Parsed catalogs by file, with the modification time they were read at, so a re-extract is picked up. */
const cache = new Map<string, { readonly mtimeMs: number; readonly catalog: Catalog }>();

/** Reads `catalog.json` from a catalog folder such as `catalogs/mantine@9.9.0`. Cached until the file changes. */
export function readCatalogFolder(folder: string): Result<Catalog, string> {
  const file = path.join(folder, 'catalog.json');
  try {
    const mtimeMs = statSync(file).mtimeMs;
    const cached = cache.get(file);
    if (cached?.mtimeMs === mtimeMs) {
      return ok(cached.catalog);
    }
    const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;
    if (catalog.irVersion !== SUPPORTED_IR_VERSION) {
      return err(
        `${file} uses catalog format ${String(catalog.irVersion)}, but this version of Screen Builder reads format ${SUPPORTED_IR_VERSION}. Re-run the extract command.`,
      );
    }
    cache.set(file, { mtimeMs, catalog });
    return ok(catalog);
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'not found' : String(error);
    return err(
      `No catalog at ${file} (${reason}). Run \`pnpm extract\`, or pass a catalog folder or --catalogs.`,
    );
  }
}

/**
 * Reads `<catalogs>/<name>@<version>/catalog.json`. The name and version come from a screen file, so they
 * must stay inside the catalogs folder.
 */
export function readCatalog(catalogsDir: string, id: string): Result<Catalog, string> {
  if (!CATALOG_ID.test(id)) {
    return err(`"${id}" is not a catalog id like mantine@9.9.0.`);
  }
  const catalog = readCatalogFolder(path.join(catalogsDir, id));
  return catalog.ok ? catalog : err(catalog.error.replace('No catalog at', `No catalog ${id} at`));
}

/** The ids of the catalog folders in `catalogsDir` that hold a `catalog.json`, sorted. */
export function listCatalogIds(catalogsDir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(catalogsDir);
  } catch {
    return [];
  }
  return entries
    .filter(
      (entry) => CATALOG_ID.test(entry) && isFile(path.join(catalogsDir, entry, 'catalog.json')),
    )
    .sort();
}

/**
 * A validator that checks each spec against the catalog it names, read from `catalogsDir`. A spec whose
 * catalog can't be read gets one `designSystem` issue instead, so it still saves and loads.
 */
export function createCatalogsValidator(catalogsDir: string): Validator {
  return createLookupValidator((id) => readCatalog(catalogsDir, id));
}

/**
 * Like {@link createCatalogsValidator}, for catalogs found some other way (the MCP server keeps the ones it
 * loaded at start). `lookup` takes `name@version` and returns the catalog, or why there is none.
 */
export function createLookupValidator(lookup: (id: string) => Result<Catalog, string>): Validator {
  return (input) => {
    const shapeIssues = checkShape(input);
    if (shapeIssues.length > 0) {
      return shapeIssues;
    }
    const { name, version } = (input as Spec).designSystem;
    const catalog = lookup(`${name}@${version}`);
    return catalog.ok ? validate(input, catalog.value) : [missingCatalogIssue(catalog.error)];
  };
}

function missingCatalogIssue(reason: string): SpecIssue {
  return {
    path: 'designSystem',
    code: 'catalog_mismatch',
    message: `This screen can't be checked: ${reason}`,
  };
}

function isFile(file: string): boolean {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}
