import {
  type ImportSpec,
  type SpacingFile,
  type StackEmitter,
  type StackTemplate,
  templateStack,
} from '@screen-builder/catalog';
import { toImportRef } from './import-ref.ts';

/**
 * The spacing of `design-system.json` as the catalog holds it, with the import's module filled in, or
 * undefined for `flex`.
 */
export function stackTemplate(spacing: SpacingFile, packageName = ''): StackTemplate | undefined {
  if (spacing.kind === 'flex') return undefined;
  return {
    import: toImportRef(spacing.import as ImportSpec, packageName),
    gap: spacing.gap,
    ...(spacing.gapUnit === undefined ? {} : { gapUnit: spacing.gapUnit }),
    ...(spacing.direction ? { direction: spacing.direction } : {}),
  };
}

/**
 * Writes the built-in `@stack` as the design system's own spacing component, or returns undefined for
 * `flex`, so the TSX export writes its default `div` with an inline style.
 */
export function stackEmitter(spacing: SpacingFile, packageName = ''): StackEmitter | undefined {
  const template = stackTemplate(spacing, packageName);
  return template && templateStack(template);
}
