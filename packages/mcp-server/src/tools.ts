import {
  type Catalog,
  type ComponentDef,
  err,
  type ImportRef,
  ok,
  type PropDef,
  type Result,
  typeText,
} from '@screen-builder/catalog';
import type {
  SavedScreen,
  ScreenSummary,
  ScreensStore,
  StoreError,
} from '@screen-builder/screens-store';
import {
  allowedValues,
  closest,
  type ImportTable,
  type SpecIssue,
  validate,
} from '@screen-builder/spec';

/** An expected problem with a tool call, written for the agent to fix in one try. */
export interface ToolError {
  readonly code: StoreError['code'] | 'unknown_component';
  readonly message: string;
  readonly issues?: readonly SpecIssue[];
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

export function listComponents(catalog: Catalog): ComponentSummary[] {
  return Object.values(catalog.components).map((component) => ({
    name: component.name,
    ...(component.category && { category: component.category }),
    ...(component.description && { description: firstSentence(component.description) }),
    slots: Object.keys(component.slots),
  }));
}

export function getComponent(catalog: Catalog, name: string): Result<ComponentDetails, ToolError> {
  const component = catalog.components[name];
  if (!component) {
    const names = Object.keys(catalog.components);
    const guess = closest(name, names);
    return err({
      code: 'unknown_component',
      message: `There is no component "${name}" in ${catalog.designSystem.name}. ${guess ? `Did you mean "${guess}"? ` : ''}Components: ${names.join(', ')}.`,
    });
  }
  return ok({
    name: component.name,
    import: importLine(catalog, component),
    element: component.origin.symbol,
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

export function validateSpec(
  catalog: Catalog,
  spec: unknown,
): { valid: boolean; issues: SpecIssue[] } {
  const issues = validate(spec, catalog);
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

/** `import { Button } from '@mantine/core';`, from the catalog's npm source and the component's symbol. */
function importLine(catalog: Catalog, component: ComponentDef): string {
  const { from, name } = importRef(catalog, component);
  return `import { ${name} } from '${from}';`;
}

/**
 * Imports for the TSX export, from the catalog's npm source and each component's symbol ("Table.Tr" is
 * `Table` with member `Tr`). The server has no component map; for npm design systems this gives the same
 * imports.
 */
export function catalogImports(catalog: Catalog): ImportTable {
  return Object.fromEntries(
    Object.values(catalog.components).map((component) => [
      component.name,
      { import: importRef(catalog, component) },
    ]),
  );
}

function importRef(catalog: Catalog, component: ComponentDef): ImportRef {
  const from = catalog.designSystem.source.replace(/^npm:/, '');
  const [name = component.name, member] = component.origin.symbol.split('.');
  return { from, name, ...(member ? { member } : {}) };
}

function firstSentence(text: string): string {
  const end = text.search(/\.(\s|$)/);
  return end === -1 ? text : text.slice(0, end + 1);
}
