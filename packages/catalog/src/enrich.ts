import type { UnusedRule } from './curate.ts';
import type { Curation, ResolvedCuration } from './curation.ts';
import type { ComponentDef, Example, Literal } from './ir.ts';
import { err, ok, type Result } from './result.ts';

/**
 * What documentation (usually Storybook) says about one component. `storybook-source` returns this
 * shape; the catalog doesn't depend on it.
 */
export interface ComponentDocs {
  /** Catalog name, e.g. "Button" or "CardSection". */
  readonly name: string;
  readonly category?: string;
  readonly description?: string;
  /** Id of the story the component was found in. */
  readonly story: string;
  readonly examples: readonly DocsExample[];
}

/** A named set of example values, not yet split into props and slots. */
export interface DocsExample {
  readonly name: string;
  readonly args: Readonly<Record<string, Literal>>;
}

/** The curation with its component list resolved, plus rules that matched nothing. */
export interface ResolvedComponents {
  readonly curation: ResolvedCuration;
  readonly unused: readonly UnusedRule[];
}

/**
 * Resolves `components: { from: 'storybook' }` to the documented component names. An explicit list is
 * kept as it is. Fails when the curation asks for Storybook and there is none.
 */
export function resolveComponents(
  curation: Curation,
  docs: readonly ComponentDocs[] | undefined,
): Result<ResolvedComponents, string> {
  const { components } = curation;
  if (isList(components)) {
    return ok({ curation: { ...curation, components }, unused: [] });
  }
  if (!docs) {
    return err('The curation takes its components from Storybook, but no Storybook was given.');
  }
  const exclude = components.exclude ?? [];
  const documented = docs.map((doc) => doc.name);
  const unused = exclude
    .filter((name) => !documented.includes(name))
    .map((name) => ({
      path: `components.exclude.${name}`,
      message: `${name} is not documented in Storybook`,
    }));
  return ok({
    curation: { ...curation, components: documented.filter((name) => !exclude.includes(name)) },
    unused,
  });
}

function isList(components: Curation['components']): components is readonly string[] {
  return Array.isArray(components);
}

/**
 * Adds a component's category, description and story from its docs. Runs before curation, so a
 * curation `description` still wins.
 */
export function enrich(component: ComponentDef, docs: ComponentDocs | undefined): ComponentDef {
  if (!docs) return component;
  return {
    ...component,
    ...(docs.category !== undefined ? { category: docs.category } : {}),
    ...(docs.description !== undefined ? { description: docs.description } : {}),
    origin: { ...component.origin, story: docs.story },
  };
}

/**
 * Adds a component's examples from its docs. Runs after curation, so each arg is sorted into props or
 * slots against the final slots (curation can add some): text for a slot becomes slot content.
 */
export function addExamples(
  component: ComponentDef,
  docs: ComponentDocs | undefined,
): ComponentDef {
  if (!docs) return component;
  return { ...component, examples: docs.examples.map((example) => toExample(component, example)) };
}

function toExample(component: ComponentDef, example: DocsExample): Example {
  const props: Record<string, Literal> = {};
  const slots: Record<string, string[]> = {};
  for (const [name, value] of Object.entries(example.args)) {
    if (name in component.slots && typeof value === 'string') slots[name] = [value];
    else props[name] = value;
  }
  return {
    name: example.name,
    props,
    ...(Object.keys(slots).length > 0 ? { slots } : {}),
  };
}
