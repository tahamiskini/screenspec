import {
  type Catalog,
  type CatalogDiff,
  diffCatalogs,
  formatCatalogDiff,
  isEmptyDiff,
} from '@screen-builder/catalog';
import { createFileStore } from '@screen-builder/screens-store';
import { type Spec, type SpecIssue, validate } from '@screen-builder/spec';

/** A saved screen that was clean against the old catalog and has issues against the new one. */
export interface BrokenScreen {
  readonly name: string;
  readonly issues: readonly SpecIssue[];
}

/** What a design system upgrade does to the saved screens. */
export interface UpgradeReport {
  readonly diff: CatalogDiff;
  /** Screens clean against the old catalog and against the new one. */
  readonly unaffected: readonly string[];
  /** Screens clean against the old catalog with issues against the new one. */
  readonly broken: readonly BrokenScreen[];
  /** Screens not checked, with the reason: another design system, a file that can't be read, or issues already. */
  readonly skipped: readonly { readonly name: string; readonly reason: string }[];
}

/** The spec pinned to `catalog`, so only the components and props are compared, not the version number. */
function pinnedTo(spec: Spec, catalog: Catalog): Spec {
  const { name, version } = catalog.designSystem;
  return { ...spec, designSystem: { name, version } };
}

/**
 * Checks every saved screen of the old catalog's design system against both catalogs. A screen with issues
 * against the old one was already broken, so it is skipped rather than blamed on the upgrade.
 */
export async function checkUpgrade(
  screensDir: string,
  before: Catalog,
  after: Catalog,
): Promise<UpgradeReport> {
  const store = createFileStore({ dir: screensDir });
  const unaffected: string[] = [];
  const broken: BrokenScreen[] = [];
  const skipped: { name: string; reason: string }[] = [];

  for (const { name, designSystem } of await store.list()) {
    if (designSystem.name !== before.designSystem.name) {
      skipped.push({ name, reason: `uses ${designSystem.name}, not ${before.designSystem.name}` });
      continue;
    }
    const loaded = await store.load(name);
    if (!loaded.ok) {
      skipped.push({ name, reason: loaded.error.message });
      continue;
    }
    const { spec } = loaded.value;
    if (validate(pinnedTo(spec, before), before).length > 0) {
      skipped.push({ name, reason: 'already has issues against the old catalog' });
      continue;
    }
    const issues = validate(pinnedTo(spec, after), after);
    if (issues.length === 0) {
      unaffected.push(name);
    } else {
      broken.push({ name, issues });
    }
  }
  return { diff: diffCatalogs(before, after), unaffected, broken, skipped };
}

/** The lines `diff` prints: the catalog changes, then the screens an upgrade would break. */
export function formatUpgrade(report: UpgradeReport): string[] {
  const lines = formatCatalogDiff(report.diff);
  lines.push('', `Screens against ${report.diff.to}:`);
  if (report.broken.length === 0 && report.unaffected.length === 0 && report.skipped.length === 0) {
    lines.push('  no saved screens');
  }
  for (const { name, issues } of report.broken) {
    lines.push(`  ${name}: ${issues.length} ${issues.length === 1 ? 'issue' : 'issues'}`);
    for (const issue of issues) {
      lines.push(
        `    ${issue.path}: ${issue.message}${issue.suggestion ? ` (${issue.suggestion})` : ''}`,
      );
    }
  }
  if (report.unaffected.length > 0) {
    lines.push(`  ok: ${report.unaffected.join(', ')}`);
  }
  for (const { name, reason } of report.skipped) {
    lines.push(`  skipped ${name}: ${reason}`);
  }
  if (report.broken.length > 0) {
    lines.push(
      '',
      `${report.broken.length} saved ${report.broken.length === 1 ? 'screen' : 'screens'} would break.`,
    );
  } else if (!isEmptyDiff(report.diff)) {
    lines.push('', 'No saved screen breaks.');
  }
  return lines;
}
