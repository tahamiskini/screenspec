import { type CurationReport, curate } from './curate.ts';
import type { ResolvedCuration } from './curation.ts';
import { type ComponentDocs, enrich } from './enrich.ts';
import { type Catalog, type ComponentDef, type DesignSystemId, IR_VERSION } from './ir.ts';
import { normalize } from './normalize.ts';

export interface BuildResult {
  readonly catalog: Catalog;
  readonly report: CurationReport;
}

/** Normalizes, enriches from docs (usually Storybook) and curates extracted components into a catalog. */
export function buildCatalog(
  designSystem: DesignSystemId,
  extracted: readonly ComponentDef[],
  curation: ResolvedCuration,
  docs: readonly ComponentDocs[] = [],
): BuildResult {
  const byName = new Map(docs.map((doc) => [doc.name, doc]));
  const enriched = extracted.map((component) =>
    enrich(normalize(component), byName.get(component.name)),
  );
  const { components, report } = curate(enriched, curation);
  return {
    catalog: {
      irVersion: IR_VERSION,
      designSystem,
      components: Object.fromEntries(components.map((component) => [component.name, component])),
      types: {},
    },
    report,
  };
}

/** JSON with sorted object keys and a final newline, so committed files diff cleanly. */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(value, sortedReplacer, 2)}\n`;
}

function sortedReplacer(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  }
  return value;
}
