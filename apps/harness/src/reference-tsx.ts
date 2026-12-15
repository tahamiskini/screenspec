import { mantineStack } from '@screen-builder/adapter-mantine';
import { shadcnStack } from '@screen-builder/adapter-shadcn';
import type { Catalog, StackEmitter } from '@screen-builder/catalog';
import { catalogImports, type Spec, toTsx } from '@screen-builder/spec';

/** How each design system writes a `@stack`, as the CLI's `export` command does. */
const STACK_EMITTERS: Readonly<Record<string, StackEmitter>> = {
  mantine: mantineStack,
  shadcn: shadcnStack,
};

/**
 * The TSX export of a screen: what the fake agent writes. It is the same call the CLI's `export tsx`
 * makes, so it matches the builder's golden files.
 */
export function referenceTsx(spec: Spec, catalog: Catalog): string {
  return toTsx(spec, catalogImports(catalog), STACK_EMITTERS[spec.designSystem.name]);
}
