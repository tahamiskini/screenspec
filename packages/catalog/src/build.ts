import { type CurationReport, curate } from './curate.ts';
import type { Curation } from './curation.ts';
import { type Catalog, type ComponentDef, type DesignSystemId, IR_VERSION } from './ir.ts';
import { normalize } from './normalize.ts';

export interface BuildResult {
  readonly catalog: Catalog;
  readonly report: CurationReport;
}

/** Normalizes and curates extracted components into a catalog. */
export function buildCatalog(
  designSystem: DesignSystemId,
  extracted: readonly ComponentDef[],
  curation: Curation,
): BuildResult {
  const { components, report } = curate(extracted.map(normalize), curation);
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
