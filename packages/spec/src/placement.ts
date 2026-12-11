import type { Catalog, ComponentDef } from '@screen-builder/catalog';
import type { IssueCode } from './issues.ts';

/** Where an item is placed: in a region, or in a slot of a component. */
export type Placement =
  | { readonly region: string }
  | { readonly parent: string; readonly slot: string };

/** Why a component can't go somewhere. */
export interface PlacementProblem {
  readonly code: Extract<IssueCode, 'invalid_parent' | 'invalid_child'>;
  /** One sentence. */
  readonly message: string;
  readonly got: string;
  readonly allowed?: readonly string[];
}

/**
 * Checks a component against its parent's rules (what the slot accepts, the parent's allowed children)
 * and its own (allowed parents). Used by the validator and by the builder to offer what fits.
 */
export function placementProblems(
  catalog: Catalog,
  def: ComponentDef,
  placement: Placement,
): PlacementProblem[] {
  const problems: PlacementProblem[] = [];
  const parentName = 'parent' in placement ? placement.parent : undefined;
  const parents = def.containment?.parents;
  if (parents && (!parentName || !parents.includes(parentName))) {
    problems.push({
      code: 'invalid_parent',
      message: `${def.name} must be placed directly inside ${parents.join(' or ')}.`,
      got: parentName ?? `region "${'region' in placement ? placement.region : ''}"`,
      allowed: parents,
    });
  }
  if (!('parent' in placement)) {
    return problems;
  }
  const parentDef = catalog.components[placement.parent];
  const slot = parentDef?.slots[placement.slot];
  const accepted = slot && typeof slot.accepts === 'object' ? slot.accepts.components : undefined;
  const allowed = accepted ?? parentDef?.containment?.children;
  if (slot?.accepts === 'text') {
    problems.push({
      code: 'invalid_child',
      message: `${placement.parent}.${placement.slot} only accepts text.`,
      got: def.name,
    });
  } else if (allowed && !allowed.includes(def.name)) {
    problems.push({
      code: 'invalid_child',
      message: `${placement.parent}.${placement.slot} can't contain ${def.name}.`,
      got: def.name,
      allowed,
    });
  }
  return problems;
}
