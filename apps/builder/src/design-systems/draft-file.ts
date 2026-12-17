/**
 * The wizard's pure core: the answers a person gives, turned into the `design-system.json` they describe.
 * The JSON is the source of truth (ADR 34), so the wizard keeps only the answers and derives the file from
 * them with {@link buildDraft} on every render; nothing here reads a file or calls the server.
 */

import {
  DEFAULT_DROP_MATCHING,
  type DesignSystemDraft,
  defaultRules,
  type InspectedExport,
  type LibraryInspection,
  type LocatedProviderCandidate,
  type PartSuggestion,
  suggestParts,
  suggestPresentation,
} from '@screen-builder/adapter-generic/suggest';
import type {
  ComponentDef,
  ComponentEntry,
  DesignSystemFile,
  ImportSpec,
  Literal,
  PropDef,
  SpacingFile,
  ThemeFile,
  TypeNode,
} from '@screen-builder/catalog';
import type { LinkResponse } from '../design-systems-api.ts';

export { DEFAULT_DROP_MATCHING, defaultRules };

/** A stable id of an export: its module and name. */
export function exportKey(entry: Pick<InspectedExport, 'module' | 'name'>): string {
  return `${entry.module}#${entry.name}`;
}

/** A provider props row as typed: the value is JSON when it parses, else text. */
export interface PropRow {
  readonly id: number;
  readonly key: string;
  readonly value: string;
}

/** What the theme step decided. */
export interface ThemeChoice {
  /** The export name of the provider component, or undefined for none. */
  readonly provider: string | undefined;
  readonly props: readonly PropRow[];
  /** Module specifiers of the CSS files to load. */
  readonly css: readonly string[];
}

/** What the spacing step decided. */
export type SpacingChoice =
  | { readonly kind: 'flex' }
  | {
      readonly kind: 'component';
      /** The export name of the layout component. */
      readonly component: string;
      readonly gap: string;
      /** The prop that takes the direction; empty for none. */
      readonly direction: string;
    };

/** Everything a person decided, which {@link buildDraft} turns into the file. */
export interface DraftChoices {
  readonly link: LinkResponse;
  readonly inspection: LibraryInspection;
  /** Keys of the chosen exports ({@link exportKey}). */
  readonly selected: readonly string[];
  /** Props switched on or off by hand, per component. */
  readonly propChoices: Readonly<Record<string, Readonly<Record<string, boolean>>>>;
  /** Open lists that were closed (true) or left open and switched off (false), per component. */
  readonly closeChoices: Readonly<Record<string, Readonly<Record<string, boolean>>>>;
  /** Suggested parts confirmed (true) or rejected (false), by part name. */
  readonly partChoices: Readonly<Record<string, boolean>>;
  readonly theme: ThemeChoice;
  readonly spacing: SpacingChoice;
}

/** What {@link buildDraft} gives. */
export interface DraftModel {
  readonly file: DesignSystemFile;
  /** The inspected exports that are chosen, by catalog name, with every prop. */
  readonly defs: Readonly<Record<string, ComponentDef>>;
  readonly suggestedParts: readonly PartSuggestion[];
  readonly decidedProps: Readonly<Record<string, readonly string[]>>;
  readonly rejectedParts: Readonly<Record<string, readonly string[]>>;
}

const DEVELOPER_ONLY = new Set(['asChild', 'as', 'component', 'render']);

function globMatches(glob: string, name: string): boolean {
  const pattern = glob
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${pattern}$`).test(name);
}

function isSimple(type: TypeNode): boolean {
  switch (type.kind) {
    case 'string':
    case 'number':
    case 'boolean':
    case 'null':
    case 'literal':
    case 'enum':
    case 'node':
      return true;
    case 'array':
      return isSimple(type.items);
    case 'union':
      return type.members.every(isSimple);
    default:
      return false;
  }
}

/** Whether a prop is on before anyone decides: plain values and content, not callbacks or developer props. */
export function defaultOn(name: string, prop: PropDef): boolean {
  return !DEVELOPER_ONLY.has(name) && isSimple(prop.type);
}

/** Whether the type is, or contains, an open list of values. */
export function hasOpenEnum(type: TypeNode): boolean {
  if (type.kind === 'enum') return type.open;
  return type.kind === 'union' && type.members.some(hasOpenEnum);
}

/** A short text for a prop's type, e.g. `'sm' | 'md' | 'lg'` or `boolean`. */
export function typeText(type: TypeNode): string {
  switch (type.kind) {
    case 'literal':
      return JSON.stringify(type.value).replace(/^"(.*)"$/, "'$1'");
    case 'enum':
      return (
        type.values.map((value) => (typeof value === 'string' ? `'${value}'` : value)).join(' | ') +
        (type.open ? ' | string' : '')
      );
    case 'array':
      return `${typeText(type.items)}[]`;
    case 'union':
      return type.members.map(typeText).join(' | ');
    case 'node':
      return 'ReactNode';
    case 'ref':
      return type.name;
    case 'opaque':
      return type.tsType;
    case 'object':
      return 'object';
    case 'record':
      return 'Record';
    default:
      return type.kind;
  }
}

/** Why a prop is left out by the default rules, or undefined when it is not. */
export function droppedByRules(
  prop: PropDef,
  name: string,
  rules: { dropInheritedFrom: readonly string[]; dropMatching: readonly string[] },
): boolean {
  return (
    rules.dropMatching.some((glob) => globMatches(glob, name)) ||
    (prop.origin.inherited && rules.dropInheritedFrom.includes(prop.origin.declaredIn))
  );
}

function importOf(entry: InspectedExport, packageName: string): ImportSpec {
  return {
    ...(entry.module === packageName ? {} : { from: entry.module }),
    name: entry.name,
    ...(entry.kind === 'default' ? { kind: 'default' as const } : {}),
  };
}

/** The value a provider props row stands for: JSON when it parses to a plain value, else the text. */
export function parseRowValue(text: string): Literal {
  try {
    const value: unknown = JSON.parse(text);
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      return value;
    }
  } catch {
    // plain text
  }
  return text;
}

function themeOf(
  choices: DraftChoices,
  providers: readonly LocatedProviderCandidate[],
): ThemeFile | undefined {
  const { theme, link } = choices;
  const provider = providers.find((candidate) => candidate.name === theme.provider);
  const props = Object.fromEntries(
    theme.props
      .filter((row) => row.key.trim() !== '')
      .map((row) => [row.key.trim(), parseRowValue(row.value)]),
  );
  const result: ThemeFile = {
    ...(provider
      ? {
          provider: {
            import: {
              ...(provider.module === link.packageName ? {} : { from: provider.module }),
              name: provider.name,
              ...(provider.importKind === 'default' ? { kind: 'default' as const } : {}),
            },
            ...(Object.keys(props).length > 0 ? { props } : {}),
          },
        }
      : {}),
    ...(theme.css.length > 0 ? { css: theme.css } : {}),
  };
  return Object.keys(result).length > 0 ? result : undefined;
}

/** The layout component candidates for the spacing step: components with a gap-like prop. */
export function spacingCandidates(
  inspection: LibraryInspection,
): { component: InspectedExport; gap: string; direction: string }[] {
  return inspection.exports.flatMap((entry) => {
    const props = entry.def?.props;
    if (entry.valueKind !== 'component' || !props) return [];
    const gap = ['gap', 'spacing', 'space'].find((name) => name in props);
    if (!gap) return [];
    const direction = ['direction', 'orientation', 'flexDirection'].find((name) => name in props);
    return [{ component: entry, gap, direction: direction ?? '' }];
  });
}

/** The values of a direction prop that mean a row and a column. */
export function directionValues(def: ComponentDef | undefined, prop: string) {
  const type = def?.props[prop]?.type;
  const values: (string | number)[] = [];
  const collect = (node: TypeNode | undefined) => {
    if (node?.kind === 'enum') values.push(...node.values);
    if (node?.kind === 'union') node.members.forEach(collect);
  };
  collect(type);
  const pick = (names: readonly string[], fallback: string) =>
    String(values.find((value) => names.includes(String(value))) ?? fallback);
  return {
    row: pick(['row', 'horizontal'], 'row'),
    column: pick(['column', 'vertical'], 'column'),
  };
}

/** The `spacing` of the file for the choice in `choices`. */
export function spacingOf(choices: DraftChoices): SpacingFile {
  const { spacing, inspection, link } = choices;
  if (spacing.kind === 'flex') return { kind: 'flex' };
  const entry = inspection.exports.find((candidate) => candidate.name === spacing.component);
  if (!entry) return { kind: 'flex' };
  return {
    kind: 'component',
    import: importOf(entry, link.packageName),
    gap: spacing.gap,
    ...(spacing.direction
      ? { direction: { prop: spacing.direction, ...directionValues(entry.def, spacing.direction) } }
      : {}),
  };
}

/** The parts the library suggests for the chosen components. */
export function suggestedPartsFor(
  inspection: LibraryInspection,
  selected: ReadonlySet<string>,
): PartSuggestion[] {
  const candidates = inspection.exports
    .filter((entry) => entry.valueKind === 'component')
    .map((entry) => ({ name: entry.name, statics: entry.statics }));
  const chosen = new Set(
    inspection.exports.filter((entry) => selected.has(exportKey(entry))).map((entry) => entry.name),
  );
  return suggestParts(candidates).filter((part) => chosen.has(part.owner));
}

/**
 * Builds the `design-system.json` the answers describe, with what the props step needs to show it. A
 * chosen component's props are on by default when they are plain values; switching one on or off adds it to
 * `dropProps` or, for an inherited DOM prop, `keepInherited`. A confirmed part becomes an entry of its own
 * and goes in its owner's `parts`.
 */
export function buildDraft(choices: DraftChoices): DraftModel {
  const { inspection, link } = choices;
  const selected = new Set(choices.selected);
  const chosen = inspection.exports.filter((entry) => selected.has(exportKey(entry)));
  const defs: Record<string, ComponentDef> = {};
  for (const entry of chosen) if (entry.def) defs[entry.name] = entry.def;
  const rules = defaultRules(Object.values(defs));

  const suggestedParts = suggestedPartsFor(inspection, selected);
  const confirmed = suggestedParts.filter((part) => choices.partChoices[part.name] === true);
  const rejectedParts: Record<string, string[]> = {};
  for (const part of suggestedParts) {
    if (choices.partChoices[part.name] === false) {
      rejectedParts[part.owner] = [...(rejectedParts[part.owner] ?? []), part.name];
    }
  }

  const components: ComponentEntry[] = chosen.map((entry) => {
    const parts = confirmed.filter((part) => part.owner === entry.name).map((part) => part.name);
    return {
      name: entry.name,
      import: importOf(entry, link.packageName),
      ...suggestPresentation(entry.name),
      ...(entry.def && 'children' in entry.def.props ? { preview: { text: entry.name } } : {}),
      ...(parts.length > 0 ? { parts } : {}),
    };
  });
  for (const part of confirmed) {
    if (components.some((entry) => entry.name === part.name)) continue;
    const owner = inspection.exports.find((entry) => entry.name === part.owner);
    const own = inspection.exports.find((entry) => entry.name === part.name);
    components.push({
      name: part.name,
      import:
        part.via === 'static' && owner
          ? {
              ...importOf(owner, link.packageName),
              ...(part.member ? { member: part.member } : {}),
            }
          : own
            ? importOf(own, link.packageName)
            : { name: part.importName },
      preview: false,
    });
  }

  const overrides: Record<string, { closeEnums?: string[]; dropProps?: string[] }> = {};
  const keepInherited = new Set<string>();
  const decidedProps: Record<string, string[]> = {};
  for (const entry of chosen) {
    const def = entry.def;
    if (!def) continue;
    const propChoices = choices.propChoices[entry.name] ?? {};
    const closeChoices = choices.closeChoices[entry.name] ?? {};
    decidedProps[entry.name] = Object.keys(propChoices);
    const dropProps: string[] = [];
    const closeEnums: string[] = [];
    for (const [name, prop] of Object.entries(def.props)) {
      const byRules = droppedByRules(prop, name, rules);
      const on = propChoices[name] ?? (byRules ? false : defaultOn(name, prop));
      if (byRules) {
        if (on) keepInherited.add(name);
        continue;
      }
      if (!on) dropProps.push(name);
      else if (closeChoices[name] === true) closeEnums.push(name);
    }
    if (dropProps.length > 0 || closeEnums.length > 0) {
      overrides[entry.name] = {
        ...(closeEnums.length > 0 ? { closeEnums } : {}),
        ...(dropProps.length > 0 ? { dropProps } : {}),
      };
    }
  }

  const theme = themeOf(choices, inspection.providers);
  const file: DesignSystemFile = {
    source: link.git ? { kind: 'git', ...link.git } : { kind: 'folder', path: link.sourcePath },
    components,
    curation: {
      props: {
        dropInheritedFrom: rules.dropInheritedFrom,
        keepInherited: [...keepInherited].sort(),
        dropMatching: rules.dropMatching,
      },
      overrides,
    },
    ...(theme ? { theme } : {}),
    spacing: spacingOf(choices),
  };
  return { file, defs, suggestedParts, decidedProps, rejectedParts };
}

/** What `openDecisions` needs, from a built draft. */
export function toDraft(model: DraftModel): DesignSystemDraft {
  return {
    file: model.file,
    defs: model.defs,
    suggestedParts: model.suggestedParts,
    decidedProps: model.decidedProps,
    rejectedParts: model.rejectedParts,
  };
}

/** The exports the pick step lists: components first, then other values, as the inspection orders them. */
export function listedExports(inspection: LibraryInspection): readonly InspectedExport[] {
  return inspection.exports.filter((entry) => entry.valueKind === 'component');
}

/** The components that are on by default: those with readable props that are not a suggested part. */
export function defaultSelection(inspection: LibraryInspection): string[] {
  const parts = new Set(
    suggestParts(
      inspection.exports
        .filter((entry) => entry.valueKind === 'component')
        .map((entry) => ({ name: entry.name, statics: entry.statics })),
    ).map((part) => part.name),
  );
  const providers = new Set(inspection.providers.map((provider) => provider.name));
  return inspection.exports
    .filter(
      (entry) =>
        entry.valueKind === 'component' &&
        entry.propsRead &&
        !parts.has(entry.name) &&
        !providers.has(entry.name),
    )
    .map(exportKey);
}

/** The text of a `frame.tsx` to start from, for a design system that needs more than a provider. */
export const FRAME_TEMPLATE = `import type { ReactNode } from 'react';

/** Wraps the canvas. Put providers, fonts and a theme here; it replaces the provider of design-system.json. */
export function Frame({ children }: { children?: ReactNode; frameDocument?: Document; env?: string }) {
  return <>{children}</>;
}
`;
