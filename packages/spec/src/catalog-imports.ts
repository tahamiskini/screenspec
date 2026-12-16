import type { Catalog, ComponentDef, ImportRef } from '@screen-builder/catalog';
import type { ImportTable } from './export-tsx.ts';

/**
 * How to import one component, from its own `module` or else the catalog's npm source, and the component's
 * symbol ("Table.Tr" is `Table` with member `Tr`),
 * and a `default` kind for a default export.
 */
export function componentImport(catalog: Catalog, component: ComponentDef): ImportRef {
  const from = component.module ?? catalog.designSystem.source.replace(/^npm:/, '');
  const [name = component.name, member] = component.origin.symbol.split('.');
  return {
    from,
    name,
    ...(member ? { member } : {}),
    ...(component.importKind === 'default' ? { kind: 'default' as const } : {}),
  };
}

/**
 * Imports for the TSX export, built from the catalog alone, for callers without a component map (the CLI
 * and the MCP server). For npm design systems this gives the same imports as the component map.
 */
export function catalogImports(catalog: Catalog): ImportTable {
  return Object.fromEntries(
    Object.values(catalog.components).map((component) => [
      component.name,
      { import: componentImport(catalog, component) },
    ]),
  );
}
