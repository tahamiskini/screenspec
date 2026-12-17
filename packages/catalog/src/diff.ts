import type { Catalog, ComponentDef, Containment, SlotAccepts, TypeNode } from './ir.ts';
import { typeText } from './summarize.ts';

/** One change inside a component that exists in both catalogs. */
export type ComponentChange =
  | {
      readonly kind: 'prop-added';
      readonly prop: string;
      readonly type: string;
      readonly required: boolean;
    }
  | { readonly kind: 'prop-removed'; readonly prop: string }
  | {
      readonly kind: 'prop-type-changed';
      readonly prop: string;
      readonly from: string;
      readonly to: string;
      /** Allowed values the new type gained, when both types are lists of values. */
      readonly valuesAdded: readonly (string | number)[];
      /** Allowed values the new type lost, when both types are lists of values. */
      readonly valuesRemoved: readonly (string | number)[];
    }
  | { readonly kind: 'prop-required-changed'; readonly prop: string; readonly required: boolean }
  | { readonly kind: 'slot-added'; readonly slot: string }
  | { readonly kind: 'slot-removed'; readonly slot: string }
  | {
      readonly kind: 'slot-changed';
      readonly slot: string;
      /** What differs, e.g. `accepts: any → text`. */
      readonly detail: string;
    }
  | {
      readonly kind: 'containment-changed';
      readonly field: 'parents' | 'children';
      readonly from: string;
      readonly to: string;
    };

/** Everything that changed in one component. */
export interface ComponentDiff {
  readonly name: string;
  readonly changes: readonly ComponentChange[];
}

/** The differences between two catalogs. Every list is sorted by name. */
export interface CatalogDiff {
  readonly from: string;
  readonly to: string;
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly changed: readonly ComponentDiff[];
}

/** True when the two catalogs have no differences that matter to a spec. */
export function isEmptyDiff(diff: CatalogDiff): boolean {
  return diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0;
}

const byName = (a: string, b: string) => a.localeCompare(b);
const idOf = (catalog: Catalog) => `${catalog.designSystem.name}@${catalog.designSystem.version}`;

/** Replaces `ref` nodes with the shared type they name, so two catalogs compare by meaning. */
function resolve(type: TypeNode, types: Catalog['types'], seen: readonly string[] = []): TypeNode {
  const next = (node: TypeNode) => resolve(node, types, seen);
  switch (type.kind) {
    case 'ref': {
      const target = types[type.name];
      return target && !seen.includes(type.name)
        ? resolve(target, types, [...seen, type.name])
        : type;
    }
    case 'array':
      return { kind: 'array', items: next(type.items) };
    case 'record':
      return { kind: 'record', values: next(type.values) };
    case 'union':
      return { kind: 'union', members: type.members.map(next) };
    case 'object':
      return {
        kind: 'object',
        closed: type.closed,
        props: Object.fromEntries(
          Object.entries(type.props).map(([key, field]) => [
            key,
            { required: field.required, type: next(field.type) },
          ]),
        ),
      };
    default:
      return type;
  }
}

function listText(values: readonly string[] | undefined): string {
  return values ? `[${values.join(', ')}]` : 'any';
}

function acceptsText(accepts: SlotAccepts): string {
  return typeof accepts === 'string' ? accepts : `components ${listText(accepts.components)}`;
}

function containmentChanges(
  oldValue: Containment | undefined,
  newValue: Containment | undefined,
): ComponentChange[] {
  const changes: ComponentChange[] = [];
  for (const field of ['parents', 'children'] as const) {
    const from = oldValue?.[field];
    const to = newValue?.[field];
    if (JSON.stringify(from) !== JSON.stringify(to)) {
      changes.push({ kind: 'containment-changed', field, from: listText(from), to: listText(to) });
    }
  }
  return changes;
}

function diffComponent(
  name: string,
  before: ComponentDef,
  beforeTypes: Catalog['types'],
  after: ComponentDef,
  afterTypes: Catalog['types'],
): ComponentDiff {
  const changes: ComponentChange[] = [];

  for (const prop of Object.keys(after.props).sort(byName)) {
    const next = after.props[prop];
    const prev = before.props[prop];
    if (!next) {
      continue;
    }
    const nextType = resolve(next.type, afterTypes);
    if (!prev) {
      changes.push({
        kind: 'prop-added',
        prop,
        type: typeText(nextType),
        required: next.required,
      });
      continue;
    }
    const prevType = resolve(prev.type, beforeTypes);
    if (JSON.stringify(prevType) !== JSON.stringify(nextType)) {
      const bothLists = prevType.kind === 'enum' && nextType.kind === 'enum';
      changes.push({
        kind: 'prop-type-changed',
        prop,
        from: typeText(prevType),
        to: typeText(nextType),
        valuesAdded: bothLists ? nextType.values.filter((v) => !prevType.values.includes(v)) : [],
        valuesRemoved: bothLists ? prevType.values.filter((v) => !nextType.values.includes(v)) : [],
      });
    }
    if (prev.required !== next.required) {
      changes.push({ kind: 'prop-required-changed', prop, required: next.required });
    }
  }
  for (const prop of Object.keys(before.props).sort(byName)) {
    if (!(prop in after.props)) {
      changes.push({ kind: 'prop-removed', prop });
    }
  }

  for (const slot of Object.keys(after.slots).sort(byName)) {
    const next = after.slots[slot];
    const prev = before.slots[slot];
    if (!next) {
      continue;
    }
    if (!prev) {
      changes.push({ kind: 'slot-added', slot });
      continue;
    }
    const details = [
      prev.required !== next.required && `required: ${prev.required} → ${next.required}`,
      prev.multiple !== next.multiple && `multiple: ${prev.multiple} → ${next.multiple}`,
      JSON.stringify(prev.accepts) !== JSON.stringify(next.accepts) &&
        `accepts: ${acceptsText(prev.accepts)} → ${acceptsText(next.accepts)}`,
    ].filter(Boolean);
    if (details.length > 0) {
      changes.push({ kind: 'slot-changed', slot, detail: details.join('; ') });
    }
  }
  for (const slot of Object.keys(before.slots).sort(byName)) {
    if (!(slot in after.slots)) {
      changes.push({ kind: 'slot-removed', slot });
    }
  }

  changes.push(...containmentChanges(before.containment, after.containment));
  return { name, changes };
}

/**
 * What changed between two catalogs: components added and removed, and for components in both, props, slots
 * and containment. `ref` types are resolved first, so moving a type into or out of `types` is not a change.
 * Descriptions, examples and origins are ignored: they don't affect whether a spec is valid.
 */
export function diffCatalogs(before: Catalog, after: Catalog): CatalogDiff {
  const oldNames = Object.keys(before.components);
  const newNames = Object.keys(after.components);
  const changed: ComponentDiff[] = [];
  for (const name of newNames.filter((n) => n in before.components).sort(byName)) {
    const prev = before.components[name];
    const next = after.components[name];
    if (prev && next) {
      const diff = diffComponent(name, prev, before.types, next, after.types);
      if (diff.changes.length > 0) {
        changed.push(diff);
      }
    }
  }
  return {
    from: idOf(before),
    to: idOf(after),
    added: newNames.filter((n) => !(n in before.components)).sort(byName),
    removed: oldNames.filter((n) => !(n in after.components)).sort(byName),
    changed,
  };
}

/** One change as a line of text, e.g. `prop size: removed`. */
export function describeChange(change: ComponentChange): string {
  switch (change.kind) {
    case 'prop-added':
      return `+ prop ${change.prop}: ${change.type}${change.required ? ' (required)' : ''}`;
    case 'prop-removed':
      return `- prop ${change.prop}`;
    case 'prop-type-changed': {
      const values = [
        change.valuesAdded.length > 0 && `added ${change.valuesAdded.join(', ')}`,
        change.valuesRemoved.length > 0 && `removed ${change.valuesRemoved.join(', ')}`,
      ].filter(Boolean);
      return values.length > 0
        ? `~ prop ${change.prop}: values ${values.join('; ')}`
        : `~ prop ${change.prop}: ${change.from} → ${change.to}`;
    }
    case 'prop-required-changed':
      return `~ prop ${change.prop}: now ${change.required ? 'required' : 'optional'}`;
    case 'slot-added':
      return `+ slot ${change.slot}`;
    case 'slot-removed':
      return `- slot ${change.slot}`;
    case 'slot-changed':
      return `~ slot ${change.slot}: ${change.detail}`;
    case 'containment-changed':
      return `~ ${change.field}: ${change.from} → ${change.to}`;
  }
}

/** The catalog part of the `diff` output, as lines of text. Empty diffs say so. */
export function formatCatalogDiff(diff: CatalogDiff): string[] {
  const lines = [`Catalog changes: ${diff.from} → ${diff.to}`];
  if (isEmptyDiff(diff)) {
    lines.push('  no changes');
    return lines;
  }
  for (const name of diff.added) {
    lines.push(`  + component ${name}`);
  }
  for (const name of diff.removed) {
    lines.push(`  - component ${name}`);
  }
  for (const component of diff.changed) {
    lines.push(`  ${component.name}`);
    for (const change of component.changes) {
      lines.push(`    ${describeChange(change)}`);
    }
  }
  return lines;
}
