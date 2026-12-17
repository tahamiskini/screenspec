import type { CheckResult, DesignSystemFile } from '@screen-builder/catalog';
import { useEffect, useRef } from 'react';
import { useCheckDraft, useSaveDesignSystem } from '../design-systems-queries.ts';
import type { RenderReport } from './use-wizard.ts';

/**
 * The `render` check of each chosen component, from what the previews reported. A component the person
 * never saw drawn is a warning, not a failure: the check only fails what was seen failing.
 */
export function renderResults(
  names: readonly string[],
  reportOf: (name: string) => RenderReport | undefined,
  designSystem: string,
): CheckResult[] {
  return names.map((component): CheckResult => {
    const report = reportOf(component);
    if (report === true) {
      return { stage: 'render', component, status: 'pass', message: 'Drawn in the canvas frame' };
    }
    if (typeof report === 'string') {
      return {
        stage: 'render',
        component,
        status: 'fail',
        message: report,
        fix: `Add what ${component} needs to a frame.tsx in design-systems/${designSystem}/, or switch it off in step 3.`,
      };
    }
    return {
      stage: 'render',
      component,
      status: 'warn',
      message: 'Not drawn yet',
      fix: 'Open step 3 to draw it.',
    };
  });
}

/**
 * Runs the check kit on the draft when the last step opens (and again on request), and saves it. The
 * server's results never include `render`; `rendered` adds it from the browser.
 */
export function useCheckAndSave(
  name: string,
  file: DesignSystemFile | undefined,
  rendered: readonly CheckResult[],
  active: boolean,
) {
  const check = useCheckDraft();
  const save = useSaveDesignSystem();
  const started = useRef(false);

  function run() {
    if (file) check.mutate({ name, file });
  }

  // Effect: asks the server once when the step opens. The ref keeps StrictMode's second run from asking twice.
  useEffect(() => {
    if (!active || started.current || !file) return;
    started.current = true;
    check.mutate({ name, file });
  }, [active, file, name, check]);

  const results = check.data ? [...check.data.results, ...rendered] : [];
  return {
    check,
    save,
    run,
    results,
    failed: results.some((result) => result.status === 'fail'),
    saveNow: () => file && save.mutate({ name, file }),
  };
}

/** The results grouped by component, with the ones about no component (General) first. */
export function groupResults(results: readonly CheckResult[], order: readonly string[]) {
  const groups = new Map<string, CheckResult[]>([['', []]]);
  for (const name of order) groups.set(name, []);
  for (const result of results) {
    const key = result.component ?? '';
    groups.set(key, [...(groups.get(key) ?? []), result]);
  }
  return [...groups.entries()]
    .filter(([, list]) => list.length > 0)
    .map(([component, list]) => ({ component, results: list }));
}
