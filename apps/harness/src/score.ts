import type { Catalog, ComponentDef } from '@screen-builder/catalog';
import {
  LAYOUTS,
  type PropValue,
  type Spec,
  type SpecIssue,
  STACK,
  stackSettings,
  validate,
  walkSpec,
} from '@screen-builder/spec';
import { extractSpec, fromSpec, type NodeUnknowns } from './to-spec.ts';
import { alignForests, type FlatNode, flatten } from './tree-match.ts';
import {
  type BuildOutcome,
  type DesignSystemNames,
  isUnknownItem,
  type ParsedNode,
  type ParsedScreen,
  type RunScore,
} from './types.ts';

/** What {@link scoreRun} needs besides the two trees. */
export interface ScoreOptions {
  /** The catalog the expected spec was written against: defaults and the validator come from it. */
  readonly catalog: Catalog;
  /** The outcome of `typecheck` and `build`, once the runner has it. Reported as is; it does not change the scores here. */
  readonly builds?: BuildOutcome;
  /**
   * What the design system has beyond the catalog. A component or prop in it is counted as `offCatalog`
   * instead of an invalid prop. Without it, nothing is off-catalog.
   */
  readonly names?: DesignSystemNames;
}

/** Points taken off `invalidProps` for each issue the validator reports. */
export const INVALID_PROP_PENALTY = 10;

/** Points taken off `spacing` for each actual stack that matched no expected stack (an extra wrapper). */
export const EXTRA_STACK_PENALTY = 5;

const STACK_FIELDS = ['direction', 'gap', 'align', 'justify', 'grow'] as const;

/**
 * Scores the code an agent wrote (parsed back into a tree) against the saved screen, each 0 to 100.
 *
 * - **components**: the trees are matched region by region with an ordered tree edit distance (see
 *   `alignForests`): only equal components match, deleting a node lifts its children, and order and parent
 *   count. The score is `100 * (1 - distance / (expected nodes + actual nodes))`, which is 100 when every
 *   node is matched. A file with no region elements is matched as one list against all regions in order.
 * - **props**: for each matched pair (not stacks), the props whose value differs from the catalog default
 *   in either node, plus the text of each slot, count one each. The score is the share that are equal.
 *   A value that was code in the agent's file never equals anything.
 * - **invalidProps**: the validator runs on the spec extracted from the code. `100 - 10` per issue, at least 0.
 *   Issues about a prop or slot that was code in the file ("needs the prop `data`") are not counted, and
 *   neither are unknown components and props that the design system does have (`options.names`): those are
 *   valid, only not curated, and are counted as `offCatalog` instead (already priced into components and
 *   props). A component that exists nowhere, a prop that exists nowhere, a slot given as a prop, a bad
 *   enum value or a wrong type still cost 10.
 * - **spacing**: each `@stack` has up to six fields (direction, gap, align, justify, grow, and wrap for rows).
 *   The base is the share of fields that are equal in matched stacks, out of the fields of every expected stack
 *   (so a missing stack counts all its fields as wrong), or 100 when the design has no stacks. Then 5 points
 *   come off for each actual stack that matched nothing (an extra wrapper), at least 0.
 *
 * A score with nothing to compare (no props, no stacks) is 100 when both sides are empty of it.
 */
export function scoreRun(expected: Spec, actual: ParsedScreen, options: ScoreOptions): RunScore {
  const { catalog } = options;
  const wanted = fromSpec(expected);
  const forests = pairForests(expected, wanted, actual);

  const differences: string[] = [];
  const tally = {
    nodes: 0,
    distance: 0,
    props: 0,
    propsEqual: 0,
    spacing: 0,
    spacingEqual: 0,
    extraStacks: 0,
  };

  for (const { expected: e, actual: a } of forests) {
    const { distance, pairs } = alignForests(e, a, (x, y) => difference(x.node, y.node, catalog));
    tally.nodes += e.length + a.length;
    tally.distance += distance;

    const matchedExpected = new Set(pairs.map(([i]) => i));
    const matchedActual = new Set(pairs.map(([, j]) => j));
    e.forEach((node, index) => {
      if (matchedExpected.has(index)) return;
      differences.push(`missing ${node.path}`);
      if (node.node.component === STACK) tally.spacing += stackFields(node.node).size;
    });
    a.forEach((node, index) => {
      if (matchedActual.has(index)) return;
      differences.push(`extra ${node.path}`);
      if (node.node.component === STACK) tally.extraStacks += 1;
    });

    for (const [i, j] of pairs) {
      const wantedNode = e[i];
      const gotNode = a[j];
      if (!wantedNode || !gotNode) continue;
      if (wantedNode.node.component === STACK) {
        compare(
          stackFields(wantedNode.node),
          stackFields(gotNode.node),
          'spacing',
          wantedNode,
          differences,
          tally,
        );
      } else {
        const def = catalog.components[wantedNode.node.component];
        compare(
          describeProps(wantedNode.node, def),
          describeProps(gotNode.node, def),
          'props',
          wantedNode,
          differences,
          tally,
        );
      }
    }
  }

  const { spec, unknowns } = extractSpec(actual, expected.designSystem);
  const { issues, offCatalog } = countedIssues(
    spec,
    validate(spec, catalog),
    unknowns,
    catalog,
    options.names,
    options.builds?.typecheck === true,
  );
  differences.push(...offCatalog);

  return {
    builds: options.builds ?? 'not-run',
    components: percent(tally.nodes - tally.distance, tally.nodes),
    props: percent(tally.propsEqual, tally.props),
    invalidProps: round(Math.max(0, 100 - INVALID_PROP_PENALTY * issues.length)),
    spacing: round(
      Math.max(
        0,
        percent(tally.spacingEqual, tally.spacing) - EXTRA_STACK_PENALTY * tally.extraStacks,
      ),
    ),
    offCatalog: offCatalog.length,
    differences,
    issues,
  };
}

interface ForestPair {
  readonly expected: FlatNode[];
  readonly actual: FlatNode[];
}

/**
 * The forests to align: one per region name. When the agent's file has no region elements, everything it
 * wrote is one list, compared with the expected regions joined in layout order.
 */
function pairForests(expected: Spec, wanted: ParsedScreen, actual: ParsedScreen): ForestPair[] {
  const flat = Object.keys(actual.regions).every((region) => region === '');
  if (flat) {
    const order = LAYOUTS[expected.layout]?.regions ?? Object.keys(wanted.regions);
    const names = [
      ...order.filter((name) => name in wanted.regions),
      ...Object.keys(wanted.regions).filter((name) => !order.includes(name)),
    ];
    return [
      {
        expected: joinForests(names.map((name) => flatten(wanted.regions[name] ?? [], name))),
        actual: flatten(actual.regions[''] ?? [], ''),
      },
    ];
  }
  const names = [...new Set([...Object.keys(wanted.regions), ...Object.keys(actual.regions)])];
  return names.map((name) => ({
    expected: flatten(wanted.regions[name] ?? [], name),
    actual: flatten(actual.regions[name] ?? [], name),
  }));
}

/** Postorder forests side by side, as one forest. */
function joinForests(parts: readonly FlatNode[][]): FlatNode[] {
  const out: FlatNode[] = [];
  for (const part of parts) {
    const offset = out.length;
    for (const node of part) out.push({ ...node, leftmost: node.leftmost + offset });
  }
  return out;
}

/** What a node is compared on: a value per name, or `null` for code the parser could not read. */
type Facts = ReadonlyMap<string, string | null>;

function compare(
  wanted: Facts,
  got: Facts,
  kind: 'props' | 'spacing',
  where: FlatNode,
  differences: string[],
  tally: { props: number; propsEqual: number; spacing: number; spacingEqual: number },
): void {
  const names =
    kind === 'spacing' ? [...wanted.keys()] : [...new Set([...wanted.keys(), ...got.keys()])];
  for (const name of names) {
    const a = wanted.get(name);
    const b = got.get(name);
    const equal = a !== null && a === b;
    tally[kind] += 1;
    if (equal) {
      tally[kind === 'props' ? 'propsEqual' : 'spacingEqual'] += 1;
      continue;
    }
    differences.push(`${kind} ${where.path}: ${label(name)} expected ${show(a)}, got ${show(b)}`);
  }
}

function label(name: string): string {
  return name.startsWith('slot:') ? `text of ${name.slice(5)}` : name;
}

function show(value: string | null | undefined): string {
  if (value === undefined) return 'nothing';
  return value === null ? 'code that is not a literal' : value;
}

/** How far apart two nodes of one component are, from 0 (all facts equal) to 1, to pair up look-alikes. */
function difference(a: ParsedNode, b: ParsedNode, catalog: Catalog): number {
  const facts =
    a.component === STACK
      ? [stackFields(a), stackFields(b)]
      : [
          describeProps(a, catalog.components[a.component]),
          describeProps(b, catalog.components[b.component]),
        ];
  const [x, y] = facts as [Facts, Facts];
  const names = new Set([...x.keys(), ...y.keys()]);
  if (names.size === 0) return 0;
  const equal = [...names].filter((name) => x.get(name) !== null && x.get(name) === y.get(name));
  return 1 - equal.length / names.size;
}

function describeProps(node: ParsedNode, def: ComponentDef | undefined): Facts {
  const facts = new Map<string, string | null>();
  for (const [name, value] of Object.entries(node.props)) {
    const fallback = def?.props[name]?.default;
    if (fallback && 'value' in fallback && same(fallback.value, value)) continue;
    facts.set(name, JSON.stringify(value));
  }
  for (const name of node.unknownProps) facts.set(name, null);
  for (const [slot, items] of Object.entries(node.slots)) {
    const text = items.filter((item): item is string => typeof item === 'string').map(squash);
    if (items.some(isUnknownItem)) facts.set(`slot:${slot}`, null);
    else if (text.length > 0) facts.set(`slot:${slot}`, JSON.stringify(text));
  }
  return facts;
}

function stackFields(node: ParsedNode): Facts {
  const settings = stackSettings(node.props);
  const fields: (keyof typeof settings)[] = [
    ...STACK_FIELDS,
    ...(settings.direction === 'row' ? (['wrap'] as const) : []),
  ];
  const facts = new Map<string, string | null>();
  for (const field of fields) {
    facts.set(
      field,
      field === 'gap' && node.gapPx !== undefined
        ? String(node.gapPx)
        : node.unknownProps.includes(field)
          ? null
          : JSON.stringify(settings[field]),
    );
  }
  return facts;
}

function same(a: PropValue, b: PropValue): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Validator issues split in two: those that count as mistakes, and one line per use of something the
 * design system has but the catalog lacks. Issues that only say something the file wrote as code is
 * missing are dropped.
 */
function countedIssues(
  spec: Spec,
  issues: readonly SpecIssue[],
  unknowns: ReadonlyMap<object, NodeUnknowns>,
  catalog: Catalog,
  names: DesignSystemNames | undefined,
  typechecked: boolean,
): { issues: SpecIssue[]; offCatalog: string[] } {
  const byPath = new Map<string, NodeUnknowns>();
  const componentAt = new Map<string, string>();
  walkSpec(spec, {
    node: (node, ctx) => {
      componentAt.set(ctx.path, node.component);
      const found = unknowns.get(node);
      if (found) byPath.set(ctx.path, found);
    },
  });
  const offCatalog: string[] = [];
  const counted = issues.filter((issue) => {
    if (issue.code === 'unknown_component' && names?.components.has(String(issue.got))) {
      offCatalog.push(`off-catalog ${String(issue.got)}`);
      return false;
    }
    const match = /^(.*)\.(props|slots)\.([^.[\]]+)$/.exec(issue.path);
    if (!match) return true;
    const [, path = '', part, name = ''] = match;
    if (issue.code === 'unknown_prop') {
      const component = componentAt.get(path);
      const isSlot =
        component !== undefined && name in (catalog.components[component]?.slots ?? {});
      // TypeScript refuses a prop name that doesn't exist, so in code that type-checks it is a real one that
      // `raw.json` leaves out: an HTML attribute, or MUI's `component`
      const exists = names?.props[component ?? '']?.has(name) || typechecked;
      if (component !== undefined && !isSlot && exists) {
        offCatalog.push(`off-catalog prop ${name} on ${component}`);
        return false;
      }
    }
    const found = byPath.get(path);
    if (!found) return true;
    if (issue.code === 'missing_required_prop' && part === 'props')
      return !found.props.includes(name);
    if (issue.code === 'missing_required_slot' && part === 'slots')
      return !found.slots.includes(name);
    return true;
  });
  return { issues: counted, offCatalog };
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 100 : round((100 * part) / whole);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
