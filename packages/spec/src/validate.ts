import { type Catalog, type ComponentDef, typeText } from '@screen-builder/catalog';
import { BUILTIN_COMPONENTS, componentDef, isBuiltinName } from './builtins.ts';
import { checkShape } from './check-shape.ts';
import { acceptsValue, allowedValues } from './check-value.ts';
import type { SpecIssue } from './issues.ts';
import { LAYOUTS } from './layouts.ts';
import { placementProblems } from './placement.ts';
import { closest } from './suggest.ts';
import type { Spec, SpecNode } from './types.ts';
import { type WalkContext, walkSpec } from './walk.ts';

/**
 * Checks a spec against a catalog and returns every problem found. Untrusted input is checked for shape
 * first; if the shape is wrong, only shape problems are returned.
 */
export function validate(input: unknown, catalog: Catalog): SpecIssue[] {
  const shapeIssues = checkShape(input);
  if (shapeIssues.length > 0) {
    return shapeIssues;
  }
  const spec = input as Spec;
  const issues: SpecIssue[] = [];
  checkDesignSystem(spec, catalog, issues);
  checkLayout(spec, issues);
  checkIds(spec, issues);
  walkSpec(spec, {
    node: (node, ctx) => checkNode(node, ctx, catalog, issues),
    text: (_text, ctx) => checkText(ctx, catalog, issues),
  });
  return issues;
}

function checkDesignSystem(spec: Spec, catalog: Catalog, issues: SpecIssue[]): void {
  const want = catalog.designSystem;
  const got = spec.designSystem;
  if (got.name !== want.name || got.version !== want.version) {
    issues.push({
      path: 'designSystem',
      code: 'catalog_mismatch',
      message: `This spec targets ${got.name}@${got.version}, but the catalog is ${want.name}@${want.version}.`,
      got,
      allowed: [{ name: want.name, version: want.version }],
    });
  }
}

function checkLayout(spec: Spec, issues: SpecIssue[]): void {
  const layout = LAYOUTS[spec.layout];
  if (!layout) {
    const ids = Object.keys(LAYOUTS);
    issues.push({
      path: 'layout',
      code: 'unknown_layout',
      message: `There is no layout "${spec.layout}".`,
      got: spec.layout,
      allowed: ids,
      ...suggestion(spec.layout, ids),
    });
    return;
  }
  for (const region of Object.keys(spec.regions)) {
    if (!layout.regions.includes(region)) {
      issues.push({
        path: `regions.${region}`,
        code: 'unknown_region',
        message: `Layout "${layout.id}" has no region "${region}".`,
        got: region,
        allowed: layout.regions,
        ...suggestion(region, layout.regions),
      });
    }
  }
}

function checkIds(spec: Spec, issues: SpecIssue[]): void {
  const seen = new Set<string>();
  walkSpec(spec, {
    node: (node, ctx) => {
      if (node.id === undefined) {
        return;
      }
      if (seen.has(node.id)) {
        issues.push({
          path: `${ctx.path}.id`,
          nodeId: node.id,
          code: 'duplicate_id',
          message: `The id "${node.id}" is used by more than one node.`,
          got: node.id,
        });
      }
      seen.add(node.id);
    },
  });
}

function checkNode(node: SpecNode, ctx: WalkContext, catalog: Catalog, issues: SpecIssue[]): void {
  const at = (suffix: string) => ({
    path: suffix ? `${ctx.path}.${suffix}` : ctx.path,
    ...(node.id === undefined ? {} : { nodeId: node.id }),
  });
  const def = componentDef(catalog, node.component);
  if (!def) {
    const builtin = isBuiltinName(node.component);
    const names = builtin
      ? Object.keys(BUILTIN_COMPONENTS)
      : [...Object.keys(catalog.components), ...Object.keys(BUILTIN_COMPONENTS)];
    issues.push({
      ...at('component'),
      code: 'unknown_component',
      message: builtin
        ? `There is no built-in component "${node.component}". Names starting with @ are built in: ${Object.keys(BUILTIN_COMPONENTS).join(', ')}.`
        : `There is no component "${node.component}" in ${catalog.designSystem.name}.`,
      got: node.component,
      allowed: names,
      ...suggestion(node.component, names),
    });
    return;
  }

  checkPlacement(def, ctx, catalog, issues, at(''));
  checkProps(node, def, catalog, issues, at);
  checkSlots(node, def, issues, at);
}

function checkPlacement(
  def: ComponentDef,
  ctx: WalkContext,
  catalog: Catalog,
  issues: SpecIssue[],
  where: Pick<SpecIssue, 'path' | 'nodeId'>,
): void {
  for (const problem of placementProblems(catalog, def, ctx.placement)) {
    issues.push({ ...where, ...problem });
  }
}

function checkProps(
  node: SpecNode,
  def: ComponentDef,
  catalog: Catalog,
  issues: SpecIssue[],
  at: (suffix: string) => Pick<SpecIssue, 'path' | 'nodeId'>,
): void {
  const props = node.props ?? {};
  for (const [name, value] of Object.entries(props)) {
    const prop = def.props[name];
    if (!prop) {
      const isSlot = name in def.slots;
      const names = Object.keys(def.props);
      issues.push({
        ...at(`props.${name}`),
        code: 'unknown_prop',
        message: isSlot
          ? `${def.name}.${name} is content: put it in slots.${name}, not props.`
          : `${def.name} has no prop "${name}".`,
        got: name,
        allowed: names,
        ...(isSlot ? {} : suggestion(name, names)),
      });
      continue;
    }
    if (prop.type.kind === 'opaque') {
      issues.push({
        ...at(`props.${name}`),
        code: 'opaque_prop',
        message: `${def.name}.${name} (${prop.type.reason}) can't be set in a spec; set it in code.`,
        got: value,
      });
      continue;
    }
    if (!acceptsValue(value, prop.type, catalog)) {
      const allowed = allowedValues(prop.type);
      issues.push({
        ...at(`props.${name}`),
        code: 'invalid_value',
        message: allowed
          ? `${def.name}.${name} must be one of: ${allowed.map((v) => JSON.stringify(v)).join(', ')}.`
          : `${def.name}.${name} must be ${typeText(prop.type)}.`,
        got: value,
        ...(allowed ? { allowed } : {}),
        ...(allowed && typeof value === 'string'
          ? suggestion(
              value,
              allowed.filter((v): v is string => typeof v === 'string'),
            )
          : {}),
      });
    }
  }
  for (const [name, prop] of Object.entries(def.props)) {
    if (prop.required && props[name] === undefined) {
      issues.push({
        ...at(`props.${name}`),
        code: 'missing_required_prop',
        message: `${def.name} needs the prop "${name}" (${typeText(prop.type)}).`,
      });
    }
  }
}

function checkSlots(
  node: SpecNode,
  def: ComponentDef,
  issues: SpecIssue[],
  at: (suffix: string) => Pick<SpecIssue, 'path' | 'nodeId'>,
): void {
  const slots = node.slots ?? {};
  for (const [name, items] of Object.entries(slots)) {
    const slot = def.slots[name];
    if (!slot) {
      const isProp = name in def.props;
      const names = Object.keys(def.slots);
      issues.push({
        ...at(`slots.${name}`),
        code: 'unknown_slot',
        message: isProp
          ? `${def.name}.${name} is a setting: put it in props.${name}, not slots.`
          : `${def.name} has no slot "${name}".`,
        got: name,
        allowed: names,
        ...(isProp ? {} : suggestion(name, names)),
      });
      continue;
    }
    if (!slot.multiple && items.length > 1) {
      issues.push({
        ...at(`slots.${name}`),
        code: 'slot_not_multiple',
        message: `${def.name}.${name} holds one item, but has ${items.length}.`,
      });
    }
    if (slot.required && items.length === 0) {
      issues.push({
        ...at(`slots.${name}`),
        code: 'missing_required_slot',
        message: `${def.name}.${name} can't be empty.`,
      });
    }
  }
  for (const [name, slot] of Object.entries(def.slots)) {
    if (slot.required && slots[name] === undefined) {
      issues.push({
        ...at(`slots.${name}`),
        code: 'missing_required_slot',
        message: `${def.name} needs content in "${name}".`,
      });
    }
  }
}

function checkText(ctx: WalkContext, catalog: Catalog, issues: SpecIssue[]): void {
  // Text in a stack goes where the stack goes, so the slot that decides is the stack's parent's
  if (!ctx.parent || !('parent' in ctx.placement)) {
    return;
  }
  const { parent, slot: slotName } = ctx.placement;
  const slot = componentDef(catalog, parent)?.slots[slotName];
  if (slot && typeof slot.accepts === 'object') {
    issues.push({
      path: ctx.path,
      ...(ctx.parent.id === undefined ? {} : { nodeId: ctx.parent.id }),
      code: 'text_not_allowed',
      message: `${parent}.${slotName} only accepts ${slot.accepts.components.join(', ')}, not text.`,
      allowed: slot.accepts.components,
    });
  }
}

function suggestion(input: string, candidates: readonly string[]): { suggestion?: string } {
  const match = closest(input, candidates);
  return match ? { suggestion: `did you mean "${match}"?` } : {};
}
