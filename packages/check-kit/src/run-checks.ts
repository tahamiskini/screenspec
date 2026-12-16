import type { CheckResult } from '@screen-builder/catalog';
import { checkCatalog } from './check-catalog.ts';
import { checkMap } from './check-map.ts';
import { type CheckTsxOptions, checkTsx } from './check-tsx.ts';

/** Every check that needs a catalog and a component map: {@link checkCatalog}, {@link checkMap} and {@link checkTsx}. */
export function runChecks(options: CheckTsxOptions): CheckResult[] {
  return [
    ...checkCatalog(options.catalog),
    ...checkMap(options.catalog, options.map),
    ...checkTsx(options),
  ];
}

/** The results that are failures, which stop a design system from being saved. */
export function failures(results: readonly CheckResult[]): CheckResult[] {
  return results.filter((result) => result.status === 'fail');
}
