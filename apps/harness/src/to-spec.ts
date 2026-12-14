import { LAYOUTS, type SlotItem, type Spec, type SpecNode } from '@screen-builder/spec';
import { isUnknownItem, type ParsedItem, type ParsedNode, type ParsedScreen } from './types.ts';

/** What a parsed node had that the spec can't hold: props and slots whose value was code. */
export interface NodeUnknowns {
  readonly props: readonly string[];
  readonly slots: readonly string[];
}

/** A spec and, per node, what was dropped from it. */
export interface ExtractedSpec {
  readonly spec: Spec;
  readonly unknowns: ReadonlyMap<SpecNode, NodeUnknowns>;
}

/**
 * The parsed screen as a spec the validator can check. The layout is the one whose regions match the
 * regions found, else the first that has them all, else `single-column`. Items outside any region go in
 * `main`, or the layout's first region. Props and items the parser could not read are left out.
 */
export function toSpec(
  screen: ParsedScreen,
  designSystem: { readonly name: string; readonly version: string },
  name = 'Screen',
): Spec {
  return extractSpec(screen, designSystem, name).spec;
}

/** Like {@link toSpec}, and also reports what was left out of each node. */
export function extractSpec(
  screen: ParsedScreen,
  designSystem: { readonly name: string; readonly version: string },
  name = 'Screen',
): ExtractedSpec {
  const unknowns = new Map<SpecNode, NodeUnknowns>();
  const convert = (items: readonly ParsedItem[]): SlotItem[] =>
    items.flatMap((item): SlotItem[] => {
      if (typeof item === 'string') return [item];
      if (isUnknownItem(item)) return [];
      return [convertNode(item, convert, unknowns)];
    });

  const named = Object.keys(screen.regions).filter((region) => region !== '');
  const layout = chooseLayout(named);
  const regions: Record<string, SlotItem[]> = {};
  for (const region of layout.regions) {
    if (screen.regions[region]) regions[region] = convert(screen.regions[region]);
  }
  for (const region of named) {
    if (!layout.regions.includes(region)) regions[region] = convert(screen.regions[region] ?? []);
  }
  const loose = screen.regions[''];
  if (loose) {
    const home = layout.regions.includes('main') ? 'main' : (layout.regions[0] ?? 'main');
    regions[home] = [...(regions[home] ?? []), ...convert(loose)];
  }
  return {
    spec: { specVersion: 1, designSystem, name, layout: layout.id, regions },
    unknowns,
  };
}

function chooseLayout(names: readonly string[]) {
  const layouts = Object.values(LAYOUTS);
  const same = (regions: readonly string[]) =>
    regions.length === names.length && names.every((name) => regions.includes(name));
  const fallback = LAYOUTS['single-column'] ?? layouts[0];
  if (!fallback) throw new Error('No layouts are defined');
  if (names.length === 0) return fallback;
  return (
    layouts.find((layout) => same(layout.regions)) ??
    layouts.find((layout) => names.every((name) => layout.regions.includes(name))) ??
    fallback
  );
}

function convertNode(
  node: ParsedNode,
  convert: (items: readonly ParsedItem[]) => SlotItem[],
  unknowns: Map<SpecNode, NodeUnknowns>,
): SpecNode {
  const slots: Record<string, SlotItem[]> = {};
  const unknownSlots: string[] = [];
  for (const [slot, items] of Object.entries(node.slots)) {
    if (items.some(isUnknownItem)) unknownSlots.push(slot);
    const converted = convert(items);
    if (converted.length > 0) slots[slot] = converted;
  }
  const result: SpecNode = {
    component: node.component,
    ...(Object.keys(node.props).length > 0 ? { props: node.props } : {}),
    ...(Object.keys(slots).length > 0 ? { slots } : {}),
  };
  if (node.unknownProps.length > 0 || unknownSlots.length > 0) {
    unknowns.set(result, { props: node.unknownProps, slots: unknownSlots });
  }
  return result;
}

/** A spec's regions as a parsed screen, so an expected spec and an agent's code compare the same way. */
export function fromSpec(spec: Spec): ParsedScreen {
  const convert = (items: readonly SlotItem[]): ParsedItem[] =>
    items.map((item) => {
      if (typeof item === 'string') return item;
      return {
        component: item.component,
        props: item.props ?? {},
        slots: Object.fromEntries(
          Object.entries(item.slots ?? {}).map(([slot, children]) => [slot, convert(children)]),
        ),
        unknownProps: [],
      };
    });
  return {
    regions: Object.fromEntries(
      Object.entries(spec.regions).map(([region, items]) => [region, convert(items)]),
    ),
  };
}
