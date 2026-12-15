import type { Catalog } from '@screen-builder/catalog';
import { catalogImports, type Spec } from '@screen-builder/spec';
import { type ParseOptions, parseScreenTsx } from './parse-screen-tsx.ts';
import { scoreRun } from './score.ts';
import { toSpec } from './to-spec.ts';
import type { BuildOutcome, RunScore } from './types.ts';

/** What {@link scoreCode} returns: the score as scored, the same with the build gate applied, and the extracted spec. */
export interface ScoredCode {
  /** The scores of the code, whether or not it built. */
  readonly score: RunScore;
  /** Zero for each score that is not about the build, when `typecheck` or `build` failed. */
  readonly gated: Pick<RunScore, 'components' | 'props' | 'invalidProps' | 'spacing'>;
  /** The spec read back from the code. */
  readonly extracted: Spec;
  readonly parseProblems: readonly string[];
}

/** The parser's view of a design system: the catalog's own imports, which equal the component map's. */
export function parseOptionsFor(catalog: Catalog): ParseOptions {
  return {
    catalog,
    componentMap: {
      designSystem: catalog.designSystem.name,
      components: Object.fromEntries(
        Object.entries(catalogImports(catalog)).map(([name, entry]) => [
          name,
          { render: null, import: entry.import },
        ]),
      ),
    },
  };
}

/**
 * Reads the agent's `Screen.tsx` back into a spec and scores it against the saved screen. A build that
 * failed gates every other score to 0 (ADR 31, decision 4); the ungated score is kept for debugging.
 */
export function scoreCode(
  expected: Spec,
  catalog: Catalog,
  source: string,
  builds: BuildOutcome,
): ScoredCode {
  const { screen, issues } = parseScreenTsx(source, parseOptionsFor(catalog));
  const score = scoreRun(expected, screen, { catalog, builds });
  const built = builds.typecheck && builds.build;
  return {
    score,
    gated: built ? score : { components: 0, props: 0, invalidProps: 0, spacing: 0 },
    extracted: toSpec(screen, catalog.designSystem, expected.name),
    parseProblems: issues.map((issue) => issue.message),
  };
}
