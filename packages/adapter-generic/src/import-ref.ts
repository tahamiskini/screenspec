import type { ImportRef, ImportSpec } from '@screen-builder/catalog';

/** The import of `design-system.json` as the catalog's {@link ImportRef}, with `from` defaulting to the package. */
export function toImportRef(spec: ImportSpec, packageName: string): ImportRef {
  return {
    from: spec.from ?? packageName,
    name: spec.name,
    ...(spec.member ? { member: spec.member } : {}),
    ...(spec.kind === 'default' ? { kind: 'default' as const } : {}),
  };
}

/** How an import is written as an expression, e.g. `Card.Section`. */
export function refText(ref: Pick<ImportRef, 'name' | 'member'>): string {
  return ref.member ? `${ref.name}.${ref.member}` : ref.name;
}
