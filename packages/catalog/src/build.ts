import { type CurationReport, curate } from './curate.ts';
import type { ResolvedCuration } from './curation.ts';
import { addExamples, type ComponentDocs, enrich } from './enrich.ts';
import { type Catalog, type ComponentDef, type DesignSystemId, IR_VERSION } from './ir.ts';
import { normalize } from './normalize.ts';

export interface BuildResult {
  readonly catalog: Catalog;
  readonly report: CurationReport;
}

/**
 * Normalizes, enriches from docs (usually Storybook) and curates extracted components into a catalog.
 * Examples are added last, against the curated slots.
 */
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
  const withExamples = components.map((component) =>
    addExamples(component, byName.get(component.name)),
  );
  return {
    catalog: {
      irVersion: IR_VERSION,
      designSystem,
      components: Object.fromEntries(withExamples.map((component) => [component.name, component])),
      types: {},
    },
    report,
  };
}

/** JSON with sorted object keys and a final newline, so committed files diff cleanly. */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(value, sortedReplacer, 2)}\n`;
}

/**
 * `stableStringify` that also sorts the values of every enum. TypeScript orders union members by load
 * order, so adding an unrelated component can reorder them; golden files sort them to keep diffs to real
 * changes. Drop the sorting here to see TypeScript's own order.
 */
export function goldenStringify(value: unknown): string {
  return `${JSON.stringify(value, (key, item) => sortedReplacer(key, sortEnum(item)), 2)}\n`;
}

function sortEnum(value: unknown): unknown {
  if (value && typeof value === 'object' && 'kind' in value && value.kind === 'enum') {
    const values = (value as { values?: unknown }).values;
    if (Array.isArray(values)) return { ...value, values: [...values].sort() };
  }
  return value;
}

function sortedReplacer(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  }
  return value;
}
