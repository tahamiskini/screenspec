import type { Catalog } from '@screen-builder/catalog';
import type { IssueCode, SpecIssue } from './issues.ts';
import { SPEC_VERSION, type Spec } from './types.ts';
import { validate } from './validate.ts';

/** A problem in one of a component's examples, e.g. a story arg the catalog doesn't have. */
export interface ExampleIssue {
  readonly component: string;
  /** The example's name, e.g. "Full Width". */
  readonly example: string;
  /** The issue, with a path relative to the example, e.g. "props.variant". */
  readonly issue: SpecIssue;
}

/**
 * Problems with what an example sets. Examples come from stories whose JSX and callbacks were skipped,
 * so what they leave out (required props or slots, placement) isn't checked.
 */
const CHECKED: ReadonlySet<IssueCode> = new Set<IssueCode>([
  'unknown_prop',
  'invalid_value',
  'opaque_prop',
  'unknown_slot',
  'slot_not_multiple',
  'text_not_allowed',
]);

const NODE_PATH = 'regions.main[0].';

/** Validates every example in the catalog as a one-node screen and returns what it sets wrongly. */
export function checkExamples(catalog: Catalog): ExampleIssue[] {
  const issues: ExampleIssue[] = [];
  for (const component of Object.values(catalog.components)) {
    for (const example of component.examples) {
      const spec: Spec = {
        specVersion: SPEC_VERSION,
        designSystem: { name: catalog.designSystem.name, version: catalog.designSystem.version },
        name: 'Example',
        layout: 'single-column',
        regions: {
          main: [
            {
              component: component.name,
              props: example.props,
              ...(example.slots ? { slots: example.slots } : {}),
            },
          ],
        },
      };
      for (const issue of validate(spec, catalog)) {
        if (!CHECKED.has(issue.code)) continue;
        const path = issue.path.startsWith(NODE_PATH)
          ? issue.path.slice(NODE_PATH.length)
          : issue.path;
        issues.push({
          component: component.name,
          example: example.name,
          issue: { ...issue, path },
        });
      }
    }
  }
  return issues;
}
