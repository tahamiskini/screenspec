import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type Catalog, err, ok, type Result, stableStringify } from '@screen-builder/catalog';
import { createFileStore } from '@screen-builder/screens-store';
import {
  catalogImports,
  type Spec,
  type SpecIssue,
  SUPPORTED_IR_VERSION,
  toJsonSchema,
  toMarkdown,
  toTsx,
  validate,
} from '@screen-builder/spec';

/** The formats `export` writes. */
export const EXPORT_FORMATS = ['markdown', 'tsx', 'json'] as const;

/** One of {@link EXPORT_FORMATS}. */
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** Where a command finds screens and catalogs. */
export interface Folders {
  /** The screens folder, e.g. "screens". */
  readonly screens: string;
  /** The catalogs folder, e.g. "catalogs". */
  readonly catalogs: string;
}

/** A saved screen with the issues the catalog finds in it. */
export interface CheckedScreen {
  readonly name: string;
  readonly spec: Spec;
  readonly catalog: Catalog;
  readonly issues: readonly SpecIssue[];
}

/** Narrows a flag value to an export format. */
export function isExportFormat(value: string): value is ExportFormat {
  return (EXPORT_FORMATS as readonly string[]).includes(value);
}

/** Reads `catalog.json` from a catalog folder such as `catalogs/mantine@9.9.0`. */
export function readCatalogFolder(folder: string): Result<Catalog, string> {
  const file = path.join(folder, 'catalog.json');
  let catalog: Catalog;
  try {
    catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'not found' : String(error);
    return err(
      `No catalog at ${file} (${reason}). Run \`pnpm extract\`, or pass a catalog folder or --catalogs.`,
    );
  }
  if (catalog.irVersion !== SUPPORTED_IR_VERSION) {
    return err(
      `${file} uses catalog format ${String(catalog.irVersion)}, but this CLI reads format ${SUPPORTED_IR_VERSION}. Re-run the extract command.`,
    );
  }
  return ok(catalog);
}

/**
 * Reads `<catalogs>/<name>@<version>/catalog.json`. The name and version come from a screen file, so they
 * must stay inside the catalogs folder.
 */
export function readCatalog(catalogsDir: string, id: string): Result<Catalog, string> {
  if (!/^[\w.-]+@[\w.-]+$/.test(id)) {
    return err(`"${id}" is not a catalog id like mantine@9.9.0.`);
  }
  const catalog = readCatalogFolder(path.join(catalogsDir, id));
  return catalog.ok ? catalog : err(catalog.error.replace('No catalog at', `No catalog ${id} at`));
}

/** A catalog named on the command line: a folder that holds `catalog.json`, or an id under `catalogsDir`. */
export function resolveCatalog(catalogsDir: string, arg: string): Result<Catalog, string> {
  return existsSync(path.join(arg, 'catalog.json'))
    ? readCatalogFolder(arg)
    : readCatalog(catalogsDir, arg);
}

/** Loads a saved screen and the catalog its spec names, and validates the one against the other. */
export async function loadChecked(
  folders: Folders,
  screen: string,
): Promise<Result<CheckedScreen, string>> {
  const store = createFileStore({ dir: folders.screens });
  const loaded = await store.load(screen);
  if (!loaded.ok) {
    if (loaded.error.code === 'not_found') {
      const names = (await store.list()).map((entry) => entry.name);
      return err(`${loaded.error.message} Saved screens: ${names.join(', ') || 'none'}.`);
    }
    return err(loaded.error.message);
  }
  const { spec } = loaded.value;
  const { name, version } = spec.designSystem;
  const catalog = readCatalog(folders.catalogs, `${name}@${version}`);
  if (!catalog.ok) {
    return err(catalog.error);
  }
  return ok({
    name: screen,
    spec,
    catalog: catalog.value,
    issues: validate(spec, catalog.value),
  });
}

/** One saved screen as Markdown, TSX or JSON text. */
export async function exportScreen(
  folders: Folders,
  screen: string,
  format: string,
): Promise<Result<string, string>> {
  if (!isExportFormat(format)) {
    return err(`Unknown format "${format}". Use ${EXPORT_FORMATS.join(', ')}.`);
  }
  const checked = await loadChecked(folders, screen);
  if (!checked.ok) {
    return checked;
  }
  const { spec, issues, catalog } = checked.value;
  switch (format) {
    case 'markdown':
      return ok(toMarkdown(spec, issues));
    case 'tsx':
      return ok(toTsx(spec, catalogImports(catalog)));
    case 'json':
      return ok(`${JSON.stringify(spec, null, 2)}\n`);
  }
}

/** The lines `validate` prints, and whether the screen is clean. */
export async function validateScreen(
  folders: Folders,
  screen: string,
): Promise<Result<{ readonly lines: string[]; readonly clean: boolean }, string>> {
  const checked = await loadChecked(folders, screen);
  if (!checked.ok) {
    return checked;
  }
  const { issues } = checked.value;
  if (issues.length === 0) {
    return ok({ lines: [`${screen}: no issues`], clean: true });
  }
  return ok({
    lines: issues.map(
      (issue) =>
        `${issue.path}: ${issue.message}${issue.suggestion ? ` (${issue.suggestion})` : ''}`,
    ),
    clean: false,
  });
}

/** The JSON Schema for specs written against one catalog, as stable JSON text. */
export function schemaFor(catalogsDir: string, id: string): Result<string, string> {
  const catalog = readCatalog(catalogsDir, id);
  return catalog.ok ? ok(stableStringify(toJsonSchema(catalog.value))) : catalog;
}
