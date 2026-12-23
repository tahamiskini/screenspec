import {
  type Catalog,
  type ComponentDef,
  type ImportRef,
  type StackEmitter,
  templateStack,
} from '@screen-builder/catalog';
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
 * and the MCP server). It gives the same imports, and the same components at their own width, as the component
 * map.
 */
export function catalogImports(catalog: Catalog): ImportTable {
  return Object.fromEntries(
    Object.values(catalog.components).map((component) => [
      component.name,
      {
        import: componentImport(catalog, component),
        ...(component.inline ? { inline: component.inline } : {}),
      },
    ]),
  );
}

/** How the catalog says to write a `@stack`, or undefined when it doesn't. */
export function catalogStack(catalog: Catalog): StackEmitter | undefined {
  return catalog.stack && templateStack(catalog.stack);
}
