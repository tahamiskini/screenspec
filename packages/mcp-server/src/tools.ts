import {
  type Catalog,
  type ComponentDef,
  err,
  ok,
  type PropDef,
  type Result,
  typeText,
} from '@screen-builder/catalog';
import {
  createLookupValidator,
  type SavedScreen,
  type ScreenSummary,
  type ScreensStore,
  type StoreError,
} from '@screen-builder/screens-store';
import {
  allowedValues,
  BUILTIN_COMPONENTS,
  closest,
  componentDef,
  componentImport,
  type SpecIssue,
  withBuiltins,
} from '@screen-builder/spec';
import { catalogId, type DesignSystemError, findCatalog } from './catalog-set.ts';

/** An expected problem with a tool call, written for the agent to fix in one try. */
export interface ToolError {
  readonly code:
    | StoreError['code']
    | DesignSystemError['code']
    | 'unknown_component'
    | 'has_issues'
    | 'command_failed';
  readonly message: string;
  readonly issues?: readonly SpecIssue[];
  /** For `conflict`: the version on disk now. */
  readonly currentVersion?: string;
  /** For `command_failed`: the index of the command that can't be applied. */
  readonly step?: number;
}

/** One line per component: enough to choose, short to save context. */
export interface ComponentSummary {
  readonly name: string;
  readonly category?: string;
  readonly description?: string;
  readonly slots: readonly string[];
}

/** One prop, flattened for an agent: the type as text plus the values it accepts. */
export interface PropDetails {
  readonly type: string;
  readonly required: boolean;
  readonly description?: string;
  /** The only values accepted, when the type is a closed list. */
  readonly values?: readonly (string | number | boolean)[];
  readonly default?: string | number | boolean | null;
  /** Set for callbacks and other props a screen can't hold: they are wired up in code. */
  readonly setInCode?: true;
}

/** Everything an agent needs to use one component correctly. */
export interface ComponentDetails {
  readonly name: string;
  /** The catalog it comes from, e.g. "mantine@9.9.0". */
  readonly designSystem: string;
  readonly import: string;
  /** How to write it in JSX, e.g. "Table.Tr" for the part named "TableTr". */
  readonly element: string;
  readonly category?: string;
  readonly description?: string;
  readonly props: Readonly<Record<string, PropDetails>>;
  readonly slots: ComponentDef['slots'];
  readonly containment?: ComponentDef['containment'];
  readonly examples: ComponentDef['examples'];
}

const BUILTIN_IMPORT = 'Nothing to import: it is built in, and the same in every design system.';
const BUILTIN_ELEMENT =
  "Your design system's own flex layout, with the exact pixel gap, never the design system's size names (Mantine's sm is 12px, not 8px): Mantine Stack (column) or Group (row), a div with Tailwind flex and gap classes in shadcn/ui, or else a div with display: flex and gap. justify and grow are written as that design system's own props or classes, or as justifyContent and an equal-share wrapper around each child. A row stays on one line unless the stack wraps: write Mantine's Group with wrap=\"nowrap\", since it wraps by default.";

export async function listScreens(store: ScreensStore): Promise<ScreenSummary[]> {
  return store.list();
}

export async function getScreen(
  store: ScreensStore,
  name: string,
): Promise<Result<SavedScreen, ToolError>> {
  const loaded = await store.load(name);
  if (loaded.ok || loaded.error.code !== 'not_found') {
    return loaded;
  }
  const names = (await store.list()).map((screen) => screen.name);
  const guess = closest(name, names);
  return err({
    ...loaded.error,
    message: `${loaded.error.message} ${guess ? `Did you mean "${guess}"? ` : ''}Saved screens: ${names.join(', ') || 'none'}.`,
  });
}

/** The catalog's components, then the built-in ones (`@stack`) that every design system has. */
export function listComponents(catalog: Catalog): ComponentSummary[] {
  return Object.values(withBuiltins(catalog).components).map((component) => ({
    name: component.name,
    ...(component.category && { category: component.category }),
    ...(component.description && { description: firstSentence(component.description) }),
    slots: Object.keys(component.slots),
  }));
}

export function getComponent(catalog: Catalog, name: string): Result<ComponentDetails, ToolError> {
  const component = componentDef(catalog, name);
  if (!component) {
    const names = Object.keys(withBuiltins(catalog).components);
    const guess = closest(name, names);
    return err({
      code: 'unknown_component',
      message: `There is no component "${name}" in ${catalog.designSystem.name}. ${guess ? `Did you mean "${guess}"? ` : ''}Components: ${names.join(', ')}.`,
    });
  }
  const builtin = name in BUILTIN_COMPONENTS;
  return ok({
    name: component.name,
    designSystem: catalogId(catalog),
    import: builtin ? BUILTIN_IMPORT : importLine(catalog, component),
    element: builtin ? BUILTIN_ELEMENT : component.origin.symbol,
    ...(component.category && { category: component.category }),
    ...(component.description && { description: component.description }),
    props: Object.fromEntries(
      Object.entries(component.props).map(([prop, def]) => [prop, propDetails(def)]),
    ),
    slots: component.slots,
    ...(component.containment && { containment: component.containment }),
    examples: component.examples,
  });
}

/** Checks a spec against the loaded catalog it names. A spec naming one that isn't loaded gets one issue. */
export function validateSpec(
  catalogs: readonly Catalog[],
  spec: unknown,
): { valid: boolean; issues: SpecIssue[] } {
  const issues = createLookupValidator((id) => findCatalog(catalogs, id))(spec);
  return { valid: issues.length === 0, issues };
}

function propDetails(def: PropDef): PropDetails {
  const values = allowedValues(def.type);
  const fallback =
    def.default && ('value' in def.default ? def.default.value : def.default.expression);
  return {
    type: typeText(def.type),
    required: def.required,
    ...(def.description && { description: def.description }),
    ...(values && { values }),
    ...(fallback !== undefined && { default: fallback }),
    ...(def.type.kind === 'opaque' && { setInCode: true as const }),
  };
}

/** `import { Button } from '@mantine/core';` (`import Avatar from 'kite-ui/avatar';` for a default export), from the catalog's npm source and the component's symbol. */
function importLine(catalog: Catalog, component: ComponentDef): string {
  const { from, name, kind } = componentImport(catalog, component);
  return kind === 'default'
    ? `import ${name} from '${from}';`
    : `import { ${name} } from '${from}';`;
}

function firstSentence(text: string): string {
  const end = text.search(/\.(\s|$)/);
  return end === -1 ? text : text.slice(0, end + 1);
}
