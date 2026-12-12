import { type Catalog, err, ok, type Result } from '@screen-builder/catalog';

/** `mantine@9.9.0` for a catalog. */
export function catalogId(catalog: Catalog): string {
  return `${catalog.designSystem.name}@${catalog.designSystem.version}`;
}

const byVersion = new Intl.Collator('en', { numeric: true }).compare;

/** The catalogs ordered by design system name, then version, oldest first. */
function sorted(catalogs: readonly Catalog[]): Catalog[] {
  return [...catalogs].sort(
    (a, b) =>
      a.designSystem.name.localeCompare(b.designSystem.name) ||
      byVersion(a.designSystem.version, b.designSystem.version),
  );
}

/** The loaded catalog with this exact id, or why there is none. For checking a spec against its own catalog. */
export function findCatalog(catalogs: readonly Catalog[], id: string): Result<Catalog, string> {
  const found = catalogs.find((catalog) => catalogId(catalog) === id);
  return found
    ? ok(found)
    : err(`no catalog ${id} is loaded. Loaded: ${sorted(catalogs).map(catalogId).join(', ')}.`);
}

/** What a tool call can get wrong when choosing a design system. */
export interface DesignSystemError {
  readonly code: 'unknown_design_system' | 'design_system_required';
  readonly message: string;
}

/**
 * The catalog a tool call is about. `choice` is "mantine" (its newest loaded version) or "mantine@9.9.0".
 * It can be left out when only one design system is loaded; with several the error lists the choices.
 */
export function chooseCatalog(
  catalogs: readonly Catalog[],
  choice: string | undefined,
): Result<Catalog, DesignSystemError> {
  const ordered = sorted(catalogs);
  const names = new Set(ordered.map((catalog) => catalog.designSystem.name));
  const choices = ordered.map(catalogId).join(', ');
  const example = `"${ordered[0]?.designSystem.name}" or "${ordered[0] ? catalogId(ordered[0]) : ''}"`;

  if (choice === undefined) {
    const newest = ordered.at(-1);
    if (names.size === 1 && newest) return ok(newest);
    return err({
      code: 'design_system_required',
      message: `Several design systems are loaded, so say which one with designSystem, e.g. ${example}. Loaded: ${choices}.`,
    });
  }
  const exact = ordered.find((catalog) => catalogId(catalog) === choice);
  const newestOfName = ordered.filter((catalog) => catalog.designSystem.name === choice).at(-1);
  const found = exact ?? newestOfName;
  return found
    ? ok(found)
    : err({
        code: 'unknown_design_system',
        message: `No design system "${choice}" is loaded. Loaded: ${choices}. Use a name (the newest version) or name@version.`,
      });
}

/** The loaded design systems as text, e.g. "mantine 9.9.0, acme 1.0.0". */
export function describeCatalogs(catalogs: readonly Catalog[]): string {
  return sorted(catalogs)
    .map((catalog) => `${catalog.designSystem.name} ${catalog.designSystem.version}`)
    .join(', ');
}
