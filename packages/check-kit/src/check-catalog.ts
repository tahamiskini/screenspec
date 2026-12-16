import type { Catalog, CheckResult } from '@screen-builder/catalog';
import { checkExamples, SUPPORTED_IR_VERSION } from '@screen-builder/spec';

/**
 * Checks the catalog on its own: a format this version reads, story examples the validator accepts, and
 * components that have something to edit.
 */
export function checkCatalog(catalog: Catalog): CheckResult[] {
  const results: CheckResult[] = [];
  const version = catalog.irVersion as number;
  results.push(
    version === SUPPORTED_IR_VERSION
      ? {
          stage: 'catalog',
          status: 'pass',
          message: `The catalog uses format ${version}, which this version reads.`,
        }
      : {
          stage: 'catalog',
          status: 'fail',
          message: `The catalog uses format ${version}, but this version of Screen Builder reads format ${SUPPORTED_IR_VERSION}.`,
          fix: 'Run the extract command again.',
        },
  );

  const bad = checkExamples(catalog);
  for (const { component, example, issue } of bad) {
    results.push({
      stage: 'catalog',
      component,
      status: 'fail',
      message: `The example "${example}" of ${component} is not valid: ${issue.path}: ${issue.message}`,
      fix: `Change the story, or drop or rename the prop in the curation, then extract again.`,
    });
  }
  if (bad.length === 0) {
    results.push({ stage: 'catalog', status: 'pass', message: 'Every story example is valid.' });
  }

  for (const [name, def] of Object.entries(catalog.components)) {
    if (Object.keys(def.props).length + Object.keys(def.slots).length > 0) continue;
    results.push({
      stage: 'catalog',
      component: name,
      status: 'warn',
      message: `${name} has no props and no slots, so there is nothing to edit.`,
      fix: `Check that the curation doesn't drop every prop of ${name}, and that its props type is the right one.`,
    });
  }
  return results;
}
