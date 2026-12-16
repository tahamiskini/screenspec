import type {
  Catalog,
  CheckResult,
  ComponentMap,
  StarterContent,
  TypeNode,
} from '@screen-builder/catalog';
import {
  applyCommand,
  type Command,
  type Container,
  createSpec,
  fillNodeIds,
  type PropValue,
  placementProblems,
  type SlotItem,
  type Spec,
  type SpecNode,
  STACK,
  validate,
  walkSpec,
} from '@screen-builder/spec';

/** The sample screen, and the components that couldn't be put in it. */
export interface SampleScreen {
  /** Valid against the catalog. Holds every component that could be placed. */
  readonly spec: Spec;
  /** One `fail` per component that couldn't be placed, with what to change. */
  readonly results: readonly CheckResult[];
}

/** The settings of the stacks in the sample: a row, a column and one with every setting changed. */
export const SAMPLE_STACKS: readonly Readonly<Record<string, PropValue>>[] = [
  { direction: 'row', gap: 'sm' },
  { direction: 'column', gap: 'md' },
  { direction: 'row', gap: 'xs', align: 'center', justify: 'between', wrap: true, grow: true },
];

const REGION = 'main';
const MAX_DEPTH = 4;

/**
 * A screen that uses every component of the catalog, for the checks that need real content (the TSX
 * export, the live canvas). Components without a parent go in the `main` region, each as the builder adds
 * it (its first example and the component map's starter). A part goes inside a parent that allows it.
 * Three `@stack`s hold some of the components, so the stack emitter is exercised. Every step is validated,
 * so the result is valid; a component that can't be placed is reported in `results` instead.
 */
export function sampleScreen(catalog: Catalog, map: ComponentMap<unknown>): SampleScreen {
  const results: CheckResult[] = [];
  let spec = createSpec(
    { name: catalog.designSystem.name, version: catalog.designSystem.version },
    'Check sample',
  );

  /** Whether each placed component worked with its example (`true`) or only without it. */
  const withExample = new Map<string, boolean>();

  const nodeFor = (name: string, useExample: boolean, depth = 0): SpecNode => {
    const def = catalog.components[name];
    const example = useExample ? def?.examples[0] : undefined;
    const starter = map.components[name]?.starter;
    const props: Record<string, PropValue> = { ...example?.props, ...starter?.props };
    const slots: Record<string, readonly SlotItem[]> = {
      ...example?.slots,
      ...starterSlots(starter),
    };
    for (const [prop, propDef] of Object.entries(def?.props ?? {})) {
      if (!propDef.required || props[prop] !== undefined) continue;
      const value = sampleValue(catalog, propDef.type);
      if (value !== undefined) props[prop] = value;
    }
    for (const [slot, slotDef] of Object.entries(def?.slots ?? {})) {
      if (!slotDef.required || (slots[slot]?.length ?? 0) > 0) continue;
      const only = typeof slotDef.accepts === 'object' ? slotDef.accepts.components[0] : undefined;
      if (only === undefined) slots[slot] = [name];
      else if (depth < MAX_DEPTH && catalog.components[only]) {
        slots[slot] = [nodeFor(only, useExample, depth + 1)];
      }
    }
    return {
      component: name,
      ...(Object.keys(props).length > 0 ? { props } : {}),
      ...(Object.keys(slots).length > 0 ? { slots } : {}),
    };
  };

  /** Adds a node when the result is still valid. Returns the issues otherwise. */
  const tryAdd = (container: Container, node: SpecNode): string | undefined => {
    const command: Command = { type: 'addNode', container, node };
    const { commands } = fillNodeIds(spec, [command]);
    const next = commands.reduce(applyCommand, spec);
    const issues = validate(next, catalog);
    if (issues.length > 0) return issues.map((issue) => issue.message).join(' ');
    spec = next;
    return undefined;
  };

  const place = (name: string, container: Container): string | undefined => {
    let problem: string | undefined;
    for (const useExample of [true, false]) {
      problem = tryAdd(container, nodeFor(name, useExample));
      if (problem === undefined) {
        withExample.set(name, useExample);
        return undefined;
      }
    }
    return problem;
  };

  const findInstance = (name: string): SpecNode | undefined => {
    let found: SpecNode | undefined;
    walkSpec(spec, {
      node: (node) => {
        found ??= node.component === name ? node : undefined;
      },
    });
    return found;
  };

  /** An instance of the component in the spec, adding it (and what it needs) when there is none. */
  const ensure = (name: string, seen: readonly string[] = []): SpecNode | string => {
    const existing = findInstance(name);
    if (existing) return existing;
    const problem = placeAnywhere(name, seen);
    return problem ?? findInstance(name) ?? `${name} could not be placed.`;
  };

  /** Places a component in the region, or inside the first parent that takes it. Returns why not. */
  const placeAnywhere = (name: string, seen: readonly string[] = []): string | undefined => {
    const def = catalog.components[name];
    const parents = (def?.containment?.parents ?? []).filter(
      (parent) => catalog.components[parent] && !seen.includes(parent),
    );
    if (!def || def.containment?.parents === undefined) return place(name, { region: REGION });
    const reasons: string[] = [];
    for (const parent of parents) {
      const host = ensure(parent, [...seen, name]);
      if (typeof host === 'string') {
        reasons.push(host);
        continue;
      }
      const parentDef = catalog.components[parent];
      for (const [slot, slotDef] of Object.entries(parentDef?.slots ?? {})) {
        const taken = (host.slots?.[slot] ?? []).length > 0;
        if (slotDef.accepts === 'text' || (taken && !slotDef.multiple)) continue;
        if (placementProblems(catalog, def, { parent, slot }).length > 0) continue;
        const problem = place(name, { nodeId: host.id ?? '', slot });
        if (problem === undefined) return undefined;
        reasons.push(problem);
      }
      if (reasons.length === 0) reasons.push(`${parent} has no slot that takes ${name}.`);
    }
    return reasons.join(' ') || `${name} must go inside ${def.containment.parents.join(' or ')}.`;
  };

  for (const name of Object.keys(catalog.components)) {
    if (findInstance(name)) continue;
    const problem = placeAnywhere(name);
    if (problem === undefined || findInstance(name)) continue;
    results.push({
      stage: 'export',
      component: name,
      status: 'fail',
      message: `${name} can't be put in a valid sample screen: ${problem}`,
      fix: `Give ${name} a starter in the component map with the content it needs, or fix its curation, so a new ${name} validates.`,
    });
  }

  const topLevel = Object.keys(catalog.components).filter(
    (name) => catalog.components[name]?.containment?.parents === undefined && withExample.has(name),
  );
  SAMPLE_STACKS.forEach((props, index) => {
    const chosen = [0, 1].flatMap(
      (offset) => topLevel[(index * 2 + offset) % topLevel.length] ?? [],
    );
    const children = [...new Set(chosen)].map((name) =>
      nodeFor(name, withExample.get(name) ?? false),
    );
    tryAdd({ region: REGION }, { component: STACK, props, slots: { children } });
  });

  return { spec, results };
}

function starterSlots(content: StarterContent | undefined): Record<string, readonly SlotItem[]> {
  return Object.fromEntries(
    Object.entries(content?.slots ?? {}).map(([slot, items]) => [
      slot,
      items.map((item): SlotItem => {
        if (typeof item === 'string') return item;
        const nested = starterSlots(item);
        return {
          component: item.component,
          ...(item.props ? { props: item.props } : {}),
          ...(Object.keys(nested).length > 0 ? { slots: nested } : {}),
        };
      }),
    ]),
  );
}

/** A value of the type that the validator accepts, for a required prop. Undefined when there is none. */
function sampleValue(catalog: Catalog, type: TypeNode, depth = 0): PropValue | undefined {
  if (depth > MAX_DEPTH) return undefined;
  switch (type.kind) {
    case 'string':
      return 'Text';
    case 'number':
      return 1;
    case 'boolean':
      return false;
    case 'null':
      return null;
    case 'literal':
      return type.value;
    case 'enum':
      return type.values[0];
    case 'array':
      return [];
    case 'record':
      return {};
    case 'object': {
      const value: Record<string, PropValue> = {};
      for (const [key, field] of Object.entries(type.props)) {
        if (!field.required) continue;
        const item = sampleValue(catalog, field.type, depth + 1);
        if (item === undefined) return undefined;
        value[key] = item;
      }
      return value;
    }
    case 'union':
      return type.members.map((member) => sampleValue(catalog, member, depth + 1)).find(isDefined);
    case 'ref': {
      const target = catalog.types[type.name];
      return target ? sampleValue(catalog, target, depth + 1) : undefined;
    }
    case 'node':
    case 'opaque':
      return undefined;
  }
}

function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined;
}

/** Every component name used in a spec. */
export function usedComponents(spec: Spec): Set<string> {
  const used = new Set<string>();
  walkSpec(spec, { node: (node) => used.add(node.component) });
  return used;
}
