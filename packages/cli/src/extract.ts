import {
  type BuildResult,
  buildCatalog,
  type ComponentDef,
  type DesignSystemSource,
} from '@screen-builder/catalog';

export interface ExtractOutput extends BuildResult {
  /** Everything the adapter found, before normalization and curation. */
  readonly raw: readonly ComponentDef[];
}

/** Extracts the curated components of a design system and builds its catalog. */
export function runExtract(source: DesignSystemSource): ExtractOutput {
  const raw = source.extract(source.curation.components);
  return { raw, ...buildCatalog(source.identify(), raw, source.curation) };
}

/** The folder a catalog is written to, e.g. "mantine@9.9.0". */
export function catalogFolder(output: BuildResult): string {
  const { name, version } = output.catalog.designSystem;
  return `${name}@${version}`;
}
