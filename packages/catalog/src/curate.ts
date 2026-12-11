import type { ComponentOverride, ResolvedCuration } from './curation.ts';
import type { ComponentDef, PropDef, SlotDef, TypeNode } from './ir.ts';

/** A curation entry that matched nothing, usually because the design system changed. */
export interface UnusedRule {
  /** Where the entry is, e.g. "overrides.Button.closeEnums.variant". */
  readonly path: string;
  readonly message: string;
}

export interface CurationReport {
  readonly unused: readonly UnusedRule[];
  /** Number of props dropped, by reason. */
  readonly dropped: Readonly<Record<string, number>>;
}

export interface CurationResult {
  readonly components: readonly ComponentDef[];
  readonly report: CurationReport;
}

/** Applies a curation to normalized components. Every rule that matches nothing is reported. */
export function curate(input: readonly ComponentDef[], curation: ResolvedCuration): CurationResult {
  const unused: UnusedRule[] = [];
  const dropped: Record<string, number> = {};
  const used = new Set<string>();
  const byName = new Map(input.map((component) => [component.name, component]));

  const components: ComponentDef[] = [];
  for (const name of curation.components) {
    const component = byName.get(name);
    if (!component) {
      unused.push({ path: `components.${name}`, message: `${name} was not extracted` });
      continue;
    }
    const filtered = filterProps(component, curation, used, dropped);
    const override = curation.overrides[name];
    components.push(override ? applyOverride(filtered, override, unused) : filtered);
  }

  for (const name of Object.keys(curation.overrides)) {
    if (!curation.components.includes(name)) {
      unused.push({ path: `overrides.${name}`, message: `${name} is not in components` });
    }
  }
  for (const owner of curation.props.dropInheritedFrom) {
    if (!used.has(`drop:${owner}`)) {
      unused.push({
        path: `props.dropInheritedFrom.${owner}`,
        message: `No prop is declared in ${owner}`,
      });
    }
  }
  for (const prop of curation.props.keepInherited) {
    if (!used.has(`keep:${prop}`)) {
      unused.push({
        path: `props.keepInherited.${prop}`,
        message: `No inherited prop is named ${prop}`,
      });
    }
  }
  for (const pattern of curation.props.dropMatching) {
    if (!used.has(`match:${pattern}`)) {
      unused.push({ path: `props.dropMatching.${pattern}`, message: `${pattern} matched no prop` });
    }
  }

  return { components, report: { unused, dropped } };
}

function filterProps(
  component: ComponentDef,
  curation: ResolvedCuration,
  used: Set<string>,
  dropped: Record<string, number>,
): ComponentDef {
  const { dropInheritedFrom, keepInherited, dropMatching } = curation.props;
  const count = (reason: string) => {
    dropped[reason] = (dropped[reason] ?? 0) + 1;
  };

  /** Slots made from props by normalize have no origin, so only the name patterns apply to them. */
  const keep = (name: string, origin: PropDef['origin'] | undefined): boolean => {
    const pattern = dropMatching.find((candidate) => candidate.test(name));
    if (pattern) {
      used.add(`match:${pattern}`);
      count(`matching ${pattern}`);
      return false;
    }
    if (!origin?.inherited) {
      return true;
    }
    if (keepInherited.includes(name)) {
      used.add(`keep:${name}`);
      return true;
    }
    if (dropInheritedFrom.includes(origin.declaredIn)) {
      used.add(`drop:${origin.declaredIn}`);
      count(`inherited from ${origin.declaredIn}`);
      return false;
    }
    return true;
  };

  const props = Object.fromEntries(
    Object.entries(component.props).filter(([name, prop]) => keep(name, prop.origin)),
  );
  const slots = Object.fromEntries(
    Object.entries(component.slots).filter(([name]) => keep(name, component.props[name]?.origin)),
  );
  return { ...component, props, slots };
}

function applyOverride(
  component: ComponentDef,
  override: ComponentOverride,
  unused: UnusedRule[],
): ComponentDef {
  const at = `overrides.${component.name}`;
  const props: Record<string, PropDef> = { ...component.props };
  const slots: Record<string, SlotDef> = { ...component.slots };

  for (const name of override.dropProps ?? []) {
    if (!(name in props) && !(name in slots)) {
      unused.push({ path: `${at}.dropProps.${name}`, message: `${component.name} has no ${name}` });
    }
    delete props[name];
    delete slots[name];
  }

  for (const name of override.closeEnums ?? []) {
    const prop = props[name];
    const closed = prop ? closeEnum(prop.type) : undefined;
    if (!prop || !closed) {
      unused.push({
        path: `${at}.closeEnums.${name}`,
        message: `${component.name}.${name} is not an open list`,
      });
      continue;
    }
    props[name] = { ...prop, type: closed };
  }

  for (const [name, change] of Object.entries(override.slots ?? {})) {
    const slot = slots[name];
    if (!slot) {
      unused.push({
        path: `${at}.slots.${name}`,
        message: `${component.name} has no slot ${name}`,
      });
      continue;
    }
    slots[name] = { ...slot, ...change };
  }

  for (const [name, slot] of Object.entries(override.addSlots ?? {})) {
    if (slots[name]) {
      unused.push({
        path: `${at}.addSlots.${name}`,
        message: `${component.name} already has slot ${name}`,
      });
      continue;
    }
    slots[name] = slot;
  }

  return {
    ...component,
    props,
    slots,
    ...(override.containment ? { containment: override.containment } : {}),
    ...(override.description ? { description: override.description } : {}),
  };
}

/** Closes an open enum, also inside a union. Returns undefined when there is no open enum. */
function closeEnum(type: TypeNode): TypeNode | undefined {
  if (type.kind === 'enum') {
    return type.open ? { ...type, open: false } : undefined;
  }
  if (type.kind === 'union') {
    let changed = false;
    const members = type.members.map((member) => {
      const closed = closeEnum(member);
      changed ||= closed !== undefined;
      return closed ?? member;
    });
    return changed ? { ...type, members } : undefined;
  }
  return undefined;
}
