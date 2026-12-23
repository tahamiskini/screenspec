import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  type BuildResult,
  buildCatalog,
  type ComponentDef,
  type DesignSystemSource,
  ok,
  type Result,
  resolveComponents,
  stableStringify,
  summarize,
} from '@screen-builder/catalog';
import { checkExamples, type ExampleIssue } from '@screen-builder/spec';
import type { Skipped, StorybookResult } from '@screen-builder/storybook-source';

export interface ExtractOutput extends BuildResult {
  /** Everything the adapter found, before normalization and curation. */
  readonly raw: readonly ComponentDef[];
  /** Story values left out because they couldn't be read statically. */
  readonly skipped: readonly Skipped[];
  /** Story examples that set something the catalog doesn't allow. */
  readonly exampleIssues: readonly ExampleIssue[];
}

/**
 * Extracts a design system's components, enriches them from its Storybook when there is one, and
 * builds the catalog. Fails when the curation needs a Storybook and none is given.
 */
export function runExtract(
  source: DesignSystemSource,
  storybook?: StorybookResult,
): Result<ExtractOutput, string> {
  const resolved = resolveComponents(source.curation, storybook?.components);
  if (!resolved.ok) return resolved;
  const { curation, unused } = resolved.value;

  const raw = source.extract(curation.components);
  const built = buildCatalog(source.identify(), raw, curation, storybook?.components);
  return ok({
    raw,
    catalog: source.stack ? { ...built.catalog, stack: source.stack } : built.catalog,
    report: { ...built.report, unused: [...unused, ...built.report.unused] },
    skipped: storybook?.skipped ?? [],
    exampleIssues: checkExamples(built.catalog),
  });
}

/** The folder a catalog is written to, e.g. "mantine@9.9.0". */
export function catalogFolder(output: BuildResult): string {
  const { name, version } = output.catalog.designSystem;
  return `${name}@${version}`;
}

/**
 * Writes `raw.json` and `catalog.json` to `<catalogsDir>/<name>@<version>/` and returns that folder. The
 * folder is the catalog's id, so nothing outside `catalogsDir` is touched.
 */
export function writeCatalog(catalogsDir: string, output: ExtractOutput): string {
  const folder = path.resolve(catalogsDir, catalogFolder(output));
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'raw.json'), stableStringify(summarize(output.raw)));
  writeFileSync(path.join(folder, 'catalog.json'), stableStringify(output.catalog));
  return folder;
}
