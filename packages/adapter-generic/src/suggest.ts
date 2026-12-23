/**
 * Pure suggestions for the design-system wizard (ADR 34): what a person would otherwise have to work out
 * from a library's types. Nothing here reads a file, so the builder's UI and its dev API share it. Every
 * function only suggests: the person's answer is what ends up in `design-system.json`.
 */
import type {
  ComponentDef,
  DesignSystemFile,
  Literal,
  PropDef,
  TypeNode,
} from '@screen-builder/catalog';
import { globToRegExp } from './glob.ts';
import type {
  ExportKind,
  InspectedExport,
  LocatedProviderCandidate,
  ProviderCandidate,
  ProviderNeed,
} from './inspect-types.ts';

export type {
  ExportKind,
  InspectedExport,
  LibraryInspection,
  LocatedProviderCandidate,
  ProviderCandidate,
  ProviderNeed,
} from './inspect-types.ts';

// ---------------------------------------------------------------------------------------------------------
// Allowed values

/** Where the suggested values come from. */
export type ValuesSource = 'type' | 'storybook' | 'both' | 'none';

/** The suggested chips of one prop in the props step. */
export interface AllowedValues {
  /** The values to offer, type values first, then Storybook values the type allows. */
  readonly values: readonly (string | number)[];
  readonly source: ValuesSource;
  /** True for an open union (`'a' | (string & {})`): it needs `closeEnums` to become a closed list. */
  readonly needsCloseEnums: boolean;
  /** Story values for a prop that is free text. They are sample text, not choices. */
  readonly samples: readonly (string | number)[];
}

/** The literal values a type lists, and whether it also accepts other values of the same kind. */
function listedValues(type: TypeNode): { values: (string | number)[]; open: boolean } {
  switch (type.kind) {
    case 'enum':
      return { values: [...type.values], open: type.open };
    case 'literal':
      return typeof type.value === 'boolean'
        ? { values: [], open: false }
        : { values: [type.value], open: false };
    case 'union': {
      const parts = type.members.map(listedValues);
      return {
        values: [...new Set(parts.flatMap((part) => part.values))],
        open: parts.some((part) => part.open),
      };
    }
    default:
      return { values: [], open: false };
  }
}

function textual(literals: readonly Literal[]): (string | number)[] {
  return [
    ...new Set(
      literals.filter(
        (value): value is string | number => typeof value === 'string' || typeof value === 'number',
      ),
    ),
  ];
}

/**
 * The allowed values to offer for a prop: the literals of a closed union, and the Storybook arg values for
 * it. A union that also accepts any string (`'sm' | (string & {})`) is open: the type's literals are
 * offered, Storybook's values are added, and `needsCloseEnums` says the curation must close it. For a prop
 * typed as plain text, Storybook's values are only `samples`, because a text prop has no list to close.
 */
export function suggestAllowedValues(
  prop: PropDef,
  storyArgs: readonly Literal[] = [],
): AllowedValues {
  const { values: fromType, open } = listedValues(prop.type);
  const story = textual(storyArgs);
  const isText = prop.type.kind === 'string' || prop.type.kind === 'number';

  if (fromType.length === 0) {
    return {
      values: [],
      source: 'none',
      needsCloseEnums: false,
      samples: isText ? story : [],
    };
  }
  // A closed list allows exactly its values, so a story value outside it is not a suggestion
  const extra = open ? story.filter((value) => !fromType.includes(value)) : [];
  const fromStory = story.some((value) => fromType.includes(value)) || extra.length > 0;
  return {
    values: [...fromType, ...extra],
    source: fromStory ? 'both' : 'type',
    needsCloseEnums: open,
    samples: [],
  };
}

// ---------------------------------------------------------------------------------------------------------
// Presentation

/** How the component list groups a component, and whether it flows inline. */
export interface PresentationSuggestion {
  readonly category: string;
  /** True for things that sit in a line of text or a row (a button, a badge), not on a row of their own. */
  readonly inline?: true;
}

const CATEGORIES: Readonly<Record<string, readonly string[]>> = {
  Inputs: [
    'Button',
    'IconButton',
    'TextField',
    'TextInput',
    'Input',
    'Textarea',
    'TextArea',
    'Select',
    'Checkbox',
    'Radio',
    'Switch',
    'Slider',
  ],
  Layout: ['Card', 'Paper', 'Container', 'Grid', 'Stack', 'Group', 'Divider', 'Box'],
  Feedback: ['Alert', 'Banner', 'Toast', 'Progress', 'Spinner', 'Skeleton'],
  'Data display': ['Badge', 'Chip', 'Tag', 'Avatar', 'Table', 'List', 'Text', 'Title', 'Heading'],
  Navigation: ['Tabs', 'Menu', 'Breadcrumbs', 'Link', 'Pagination', 'Navbar'],
  Overlays: ['Modal', 'Dialog', 'Drawer', 'Popover', 'Tooltip'],
};

const INLINE = new Set(['Button', 'IconButton', 'Badge', 'Chip', 'Tag', 'Avatar', 'Link']);

/**
 * A category, and `inline` for a button or a badge, from a component's name alone. Names are the only
 * signal a props type gives, so a name that is not in the small table gets no suggestion and the component
 * lands in the builder's "Other" group, which is what a person would have chosen not to fix.
 */
export function suggestPresentation(name: string): PresentationSuggestion | undefined {
  const category = Object.keys(CATEGORIES).find((key) => CATEGORIES[key]?.includes(name));
  if (!category) return undefined;
  return { category, ...(INLINE.has(name) ? { inline: true as const } : {}) };
}

// ---------------------------------------------------------------------------------------------------------
// Parts

/** A component that probably goes only inside another one. */
export interface PartSuggestion {
  /** The catalog name for the part, e.g. `CardSection`. */
  readonly name: string;
  /** The component it belongs to, e.g. `Card`. */
  readonly owner: string;
  /** How it was found: its name starts with the owner's, or it is a static member of the owner. */
  readonly via: 'name' | 'static';
  /** The export to import: the owner's name and `member` for `Card.Section`, else the part's own name. */
  readonly importName: string;
  readonly member?: string;
}

/** An export the part search looks at: its name, and the static members that are components. */
export interface PartCandidate {
  readonly name: string;
  readonly statics?: readonly string[];
}

const UPPER = /^[A-Z]/;

/**
 * Parts from export names and static members. `CardSection` is a part of `Card` when both are exported
 * (the longest owner name wins, so `CardHeaderTitle` goes with `CardHeader` when that exists), and
 * `Card.Section` is a part of `Card` when `Card` has a static member `Section` that is a component. A
 * part found both ways is reported as a static member, which is how it is imported.
 */
export function suggestParts(candidates: readonly PartCandidate[]): PartSuggestion[] {
  const names = new Set(candidates.map((candidate) => candidate.name));
  const found = new Map<string, PartSuggestion>();

  for (const { name, statics = [] } of candidates) {
    for (const member of statics) {
      const part = `${name}${member}`;
      found.set(part, { name: part, owner: name, via: 'static', importName: name, member });
    }
  }
  for (const name of names) {
    if (found.has(name)) continue;
    const owner = [...names]
      .filter(
        (other) =>
          other !== name &&
          name.startsWith(other) &&
          UPPER.test(name.slice(other.length)) &&
          UPPER.test(other),
      )
      .sort((a, b) => b.length - a.length)[0];
    if (owner) found.set(name, { name, owner, via: 'name', importName: name });
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------------------------------------
// Providers

/** The patterns that make an export a theme provider candidate, likeliest first. */
const PROVIDER_PATTERNS: readonly {
  readonly test: RegExp;
  readonly kind: ProviderCandidate['kind'];
  readonly rank: number;
  readonly reason: string;
}[] = [
  {
    test: /^(?:.*Theme.*Provider|ThemeProvider)$/,
    kind: 'component',
    rank: 0,
    reason: 'a theme provider component',
  },
  { test: /Provider$/, kind: 'component', rank: 1, reason: 'a provider component' },
  { test: /^create.*Theme$/, kind: 'function', rank: 2, reason: 'creates a theme object' },
  { test: /Theme$/, kind: 'function', rank: 3, reason: 'named like a theme' },
];

/**
 * Exports that probably set up the library's theme: `*Provider` (a theme provider first), `create*Theme`
 * and `*Theme`, in that order, then by name; hooks (`useTheme`) are left out. The caller passes the export names of the value exports,
 * and their kinds when it knows them, so a theme object is not called a function.
 */
export function suggestProviders(
  exportNames: readonly string[],
  valueKinds: Readonly<Record<string, ExportKind>> = {},
): ProviderCandidate[] {
  return [...new Set(exportNames)]
    .flatMap((name): ProviderCandidate[] => {
      if (/^use[A-Z]/.test(name)) return [];
      const pattern = PROVIDER_PATTERNS.find(({ test }) => test.test(name));
      if (!pattern) return [];
      // `<Theme theme={…}>`: a component named like a theme is a provider, not a function that returns one
      if (pattern.kind === 'function' && valueKinds[name] === 'component') {
        const rank = name === 'Theme' ? 0 : 1;
        return [{ name, kind: 'component', rank, reason: 'a theme component' }];
      }
      // `defaultTheme` is a plain object, not a function that returns one
      if (pattern.kind === 'function' && valueKinds[name] === 'value') {
        return [{ name, kind: 'value', rank: pattern.rank, reason: 'a theme object' }];
      }
      return [{ name, kind: pattern.kind, rank: pattern.rank, reason: pattern.reason }];
    })
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

const PLAIN_KINDS: readonly TypeNode['kind'][] = [
  'string',
  'number',
  'boolean',
  'enum',
  'literal',
  'null',
];

function isPlain(type: TypeNode): boolean {
  return type.kind === 'union' ? type.members.some(isPlain) : PLAIN_KINDS.includes(type.kind);
}

/** The props a provider can't do without, `children` aside. */
export function providerNeeds(def: ComponentDef | undefined): ProviderNeed[] {
  return Object.entries(def?.props ?? {})
    .filter(([name, prop]) => prop.required && name !== 'children')
    .map(([name, prop]) => ({ name, plain: isPlain(prop.type) }));
}

/**
 * The provider to start with: the likeliest component that works without any props, since the wizard can't
 * know their values. A provider that is missing one breaks every component inside it, which is worse than none.
 */
export function suggestedProvider<Candidate extends LocatedProviderCandidate>(
  providers: readonly Candidate[],
): Candidate | undefined {
  return providers.find(({ kind, needs }) => kind === 'component' && !needs?.length);
}

// ---------------------------------------------------------------------------------------------------------
// The four states of a component

/** One state of a component. `unknown` until something has checked it (the browser reports `renders`). */
export interface State {
  readonly met: boolean | 'unknown';
  /** Why it is not met, in words for the wizard. */
  readonly reason?: string;
}

/** The four states every export shows in the component list (ADR 34 decision 4). */
export interface ComponentStates {
  readonly found: State;
  readonly types: State;
  readonly import: State;
  readonly renders: State;
}

/** What `componentStates` reads. */
export interface ComponentStatesInput {
  /** The export name the component is imported by. */
  readonly name: string;
  /** The module it is imported from. */
  readonly module: string;
  /** The inspected export it matches, when the library has one. */
  readonly inspected?: InspectedExport | undefined;
  /** What the browser reported: `true`, `false`, an error message, `{ ok, message }`, or nothing yet. */
  readonly renders?: unknown;
}

/**
 * The four states of one component. `found`, `types` and `import` come from the inspection; an import
 * resolves exactly when the inspector found the export in that module, since it follows the same
 * resolution. `renders` comes from the browser, so anything that isn't a clear report stays `unknown`.
 */
export function componentStates(input: ComponentStatesInput): ComponentStates {
  const { name, module, inspected } = input;
  const found: State = !inspected
    ? { met: false, reason: `${module} has no export named ${name}.` }
    : inspected.valueKind === 'component'
      ? { met: true }
      : { met: false, reason: `${name} is exported, but it is not a component.` };
  const types: State = inspected?.propsRead
    ? { met: true }
    : {
        met: false,
        reason: inspected
          ? (inspected.propsReason ?? `No props type was found for ${name}.`)
          : `${name} was not found, so there are no props to read.`,
      };
  const resolves: State = inspected
    ? { met: true }
    : { met: false, reason: `import { ${name} } from '${module}' does not resolve.` };
  return { found, types, import: resolves, renders: renderState(input.renders) };
}

function renderState(report: unknown): State {
  if (report === true) return { met: true };
  if (report === false) return { met: false, reason: 'It did not draw.' };
  if (typeof report === 'string') return { met: false, reason: report };
  if (report && typeof report === 'object' && 'ok' in report) {
    const { ok, message } = report as { ok: unknown; message?: unknown };
    if (ok === true) return { met: true };
    if (ok === false) {
      return { met: false, reason: typeof message === 'string' ? message : 'It did not draw.' };
    }
  }
  return { met: 'unknown' };
}

/** Whether any of the four states is clearly not met. An `unknown` state does not count. */
export function failingState(states: ComponentStates): State | undefined {
  return [states.found, states.types, states.import, states.renders].find(
    (state) => state.met === false,
  );
}

// ---------------------------------------------------------------------------------------------------------
// Open decisions

/** The wizard's draft: the file being edited and what is known about the library. */
export interface DesignSystemDraft {
  /** The `design-system.json` as it stands. */
  readonly file: DesignSystemFile;
  /**
   * Every prop of each chosen component with nothing dropped, by catalog name: the inspection's `def`, or
   * the raw extraction of the draft.
   */
  readonly defs: Readonly<Record<string, ComponentDef>>;
  /** Parts the library suggests (`suggestParts`), to be confirmed or rejected. */
  readonly suggestedParts?: readonly PartSuggestion[];
  /** Props the person has switched on or off, per component: a decision made, whichever way. */
  readonly decidedProps?: Readonly<Record<string, readonly string[]>>;
  /** Suggested parts the person turned down, per owner. */
  readonly rejectedParts?: Readonly<Record<string, readonly string[]>>;
  /** The states of each chosen component, by catalog name, when known. */
  readonly states?: Readonly<Record<string, ComponentStates>>;
}

/** What is still undecided about a component. */
export type OpenDecisionKind =
  /** A prop the wizard can't switch on safely (an object, a function-like or developer-only prop). */
  | 'prop'
  /** An open union that has to be closed (`closeEnums`) or switched off. */
  | 'enum'
  /** A part the library suggests that is neither confirmed nor rejected. */
  | 'part'
  /** A component whose found, types, import or render state is not met. */
  | 'state';

/** One open decision, with a message for the props step. */
export interface OpenDecision {
  readonly component: string;
  readonly kind: OpenDecisionKind;
  /** The prop, part or state the decision is about. */
  readonly subject: string;
  readonly message: string;
}

/** Props that change what a component is, not how it looks: a developer decides whether designers get them. */
const DEVELOPER_ONLY = new Set(['asChild', 'as', 'component', 'render']);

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
    case 'opaque':
      return type.reason === 'callback';
    default:
      return false;
  }
}

function hasOpenEnum(type: TypeNode): boolean {
  if (type.kind === 'enum') return type.open;
  return type.kind === 'union' && type.members.some(hasOpenEnum);
}

/** Whether the curation in `file` leaves the prop out of the catalog for `component`. */
function isDropped(file: DesignSystemFile, component: string, name: string, prop: PropDef) {
  const { props, overrides } = file.curation;
  if (overrides[component]?.dropProps?.includes(name)) return true;
  if (props.dropMatching.some((glob) => globToRegExp(glob).test(name))) return true;
  return (
    prop.origin.inherited &&
    props.dropInheritedFrom.includes(prop.origin.declaredIn) &&
    !props.keepInherited.includes(name)
  );
}

/**
 * The decisions the person still has to make, per component, in display order. A prop is open when it
 * survives the curation and is not an obvious yes or no: callbacks and renderable content are decided by
 * their type, plain values (text, numbers, booleans, closed lists) switch on, and what is left (objects,
 * records, unnamed opaque types, and `asChild`-like developer props) needs a person, unless
 * `decidedProps` says they chose. An open union is open until `closeEnums` lists the prop. A suggested
 * part is open until it is in the owner's `parts` or in `rejectedParts`. A component whose found, types,
 * import or render state is not met is one open decision, to fix it or leave it out.
 */
export function openDecisions(draft: DesignSystemDraft): OpenDecision[] {
  const { file } = draft;
  const decisions: OpenDecision[] = [];
  for (const entry of file.components) {
    const component = entry.name;
    const def = draft.defs[component];
    const decided = new Set(draft.decidedProps?.[component] ?? []);
    const closed = new Set(file.curation.overrides[component]?.closeEnums ?? []);

    for (const [name, prop] of Object.entries(def?.props ?? {})) {
      if (decided.has(name) || isDropped(file, component, name, prop)) continue;
      if (hasOpenEnum(prop.type) && !closed.has(name)) {
        decisions.push({
          component,
          kind: 'enum',
          subject: name,
          message: `${name} accepts any text as well as its listed values. Close the list or switch it off.`,
        });
      } else if (DEVELOPER_ONLY.has(name) || !isSimple(prop.type)) {
        decisions.push({
          component,
          kind: 'prop',
          subject: name,
          message: DEVELOPER_ONLY.has(name)
            ? `${name} is for developers. Switch it on to expose it.`
            : `${name} is not a plain value. Switch it on or leave it off.`,
        });
      }
    }

    const rejected = new Set(draft.rejectedParts?.[component] ?? []);
    for (const part of draft.suggestedParts ?? []) {
      if (part.owner !== component) continue;
      if (entry.parts?.includes(part.name) || rejected.has(part.name)) continue;
      decisions.push({
        component,
        kind: 'part',
        subject: part.name,
        message: `${part.name} looks like a part of ${component}. Confirm it or reject it.`,
      });
    }

    const states = draft.states?.[component];
    const failing = states ? failingState(states) : undefined;
    if (failing) {
      decisions.push({
        component,
        kind: 'state',
        subject: component,
        message: failing.reason ?? `${component} has a problem. Fix it or leave it out.`,
      });
    }
  }
  return decisions;
}

/** The number of open decisions per component, with zero for components that have none. */
export function openDecisionCounts(draft: DesignSystemDraft): Record<string, number> {
  const counts = Object.fromEntries(draft.file.components.map((entry) => [entry.name, 0]));
  for (const { component } of openDecisions(draft))
    counts[component] = (counts[component] ?? 0) + 1;
  return counts;
}

// ---------------------------------------------------------------------------------------------------------
// Default curation

/** The names of the DOM attribute types whose props every element has, which designers never set. */
const DOM_TYPES =
  /(?:HTML|SVG)\w*Attributes$|^DOMAttributes$|^AriaAttributes$|^Attributes$|^ClassAttributes$/;

/** The globs of the default curation: data attributes, accessibility attributes and events. */
export const DEFAULT_DROP_MATCHING: readonly string[] = ['data-*', 'aria-*', 'on*'];

/**
 * The default curation rules for components with these props. Only rules that do something are returned,
 * because the real extraction reports an unused rule as an error (ADR 8): a glob that matches no prop is
 * left out, and so is a DOM attribute type whose props all match a glob, since `dropMatching` is applied
 * before `dropInheritedFrom` and the type would never be the reason a prop is dropped (`AriaAttributes`
 * is all `aria-*`).
 */
export function defaultRules(defs: readonly ComponentDef[]): {
  dropInheritedFrom: string[];
  dropMatching: readonly string[];
} {
  const matchers = DEFAULT_DROP_MATCHING.map((glob) => ({ glob, test: globToRegExp(glob) }));
  const usedGlobs = new Set<string>();
  const found = new Set<string>();
  for (const def of defs) {
    for (const [name, prop] of Object.entries(def.props)) {
      const matched = matchers.find((matcher) => matcher.test.test(name));
      if (matched) {
        usedGlobs.add(matched.glob);
        continue;
      }
      if (prop.origin.inherited && DOM_TYPES.test(prop.origin.declaredIn)) {
        found.add(prop.origin.declaredIn);
      }
    }
  }
  return {
    dropInheritedFrom: [...found].sort(),
    dropMatching: DEFAULT_DROP_MATCHING.filter((glob) => usedGlobs.has(glob)),
  };
}
