import type { Catalog, ComponentDef, ComponentMap } from '@screen-builder/catalog';
import type { PropValue } from '@screen-builder/spec';
import ts from 'typescript';
import { literalValue } from './literal.ts';
import {
  isGrowStyle,
  type RawStack,
  type Readings,
  readFlexBox,
  readStackComponent,
  STACK_COMPONENTS,
  type StackComponents,
  stackProps,
} from './stack.ts';
import type { ParsedItem, ParsedNode, ParseResult } from './types.ts';

/** What {@link parseScreenTsx} needs to know about a design system. */
export interface ParseOptions {
  readonly catalog: Catalog;
  /** Where each catalog component is imported from, as the TSX export writes it. */
  readonly componentMap: Pick<ComponentMap<unknown>, 'designSystem' | 'components'>;
}

type Opening = ts.JsxOpeningElement | ts.JsxSelfClosingElement;
type Element = ts.JsxElement | ts.JsxSelfClosingElement;

interface Context {
  readonly catalog: Catalog;
  readonly imports: ReadonlyMap<string, { from: string; name: string }>;
  /** `module|name|member` of a design system import, to the catalog component. */
  readonly components: ReadonlyMap<string, string>;
  readonly modules: ReadonlySet<string>;
  readonly moduleDirs: ReadonlySet<string>;
  readonly stacks: StackComponents | undefined;
}

type Kind =
  | { readonly kind: 'design'; readonly component: string }
  | { readonly kind: 'stack'; readonly raw: RawStack }
  | { readonly kind: 'region'; readonly name: string }
  | { readonly kind: 'transparent' };

/** Tags that stand for a layout region when they have no `gridArea`. */
const REGION_TAGS: Readonly<Record<string, string>> = {
  header: 'header',
  main: 'main',
  aside: 'sidebar',
  footer: 'footer',
};

const MAX_UNKNOWN_TEXT = 80;

/**
 * Reads the screen component of a TSX file back into the regions and components of a spec.
 *
 * - The screen is the default export, else the first exported function, else the first function that
 *   returns JSX. Its largest `return` is read.
 * - A JSX tag becomes a node when it is imported from the design system's modules (the component map's
 *   `import.from`; relative and `@/` aliases are treated alike). The tag maps to a catalog name; a tag from
 *   the design system's module that the catalog lacks keeps its written name, so the validator flags it.
 * - Attributes become props, or slots when the catalog defines a slot of that name. Strings, numbers,
 *   booleans, `null`, arrays and objects of those are read; anything else is listed in `unknownProps`.
 *   Event handlers, `key` and `ref` are not part of a spec and are skipped.
 * - Spacing wrappers become `@stack`: `Stack` and `Group` for Mantine, and flex `div`s (inline style or
 *   Tailwind classes) for any design system. Children each wrapped in a `flex: 1 1 0` `div` mean `grow`.
 * - Elements with `gridArea`, or a `header`, `main`, `aside` or `footer` tag, are regions. Every other
 *   element (plain `div`s, fragments, the agent's own components) is transparent: its children are lifted.
 *   The agent's own components are not followed, so what they render is not seen.
 */
export function parseScreenTsx(source: string, options: ParseOptions): ParseResult {
  const file = ts.createSourceFile(
    'Screen.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const context = createContext(file, options);
  const root = findScreenJsx(file);
  if (!root) {
    return {
      screen: { regions: {} },
      issues: [
        {
          code: 'no_screen_component',
          message: 'No exported component that returns JSX was found.',
        },
      ],
    };
  }
  const regions = new Map<string, ParsedItem[]>();
  const add = (name: string, items: readonly ParsedItem[]) => {
    regions.set(name, [...(regions.get(name) ?? []), ...items]);
  };
  liftRoot(root, context, add);
  return { screen: { regions: Object.fromEntries(regions) }, issues: [] };
}

function createContext(file: ts.SourceFile, { catalog, componentMap }: ParseOptions): Context {
  const imports = new Map<string, { from: string; name: string }>();
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      imports.set(element.name.text, {
        from: statement.moduleSpecifier.text,
        name: (element.propertyName ?? element.name).text,
      });
    }
  }
  const components = new Map<string, string>();
  const modules = new Set<string>();
  for (const [component, entry] of Object.entries(componentMap.components)) {
    const ref = (entry as { import: { from: string; name: string; member?: string } }).import;
    const from = normalizeModule(ref.from);
    modules.add(from);
    components.set(`${from}|${ref.name}|${ref.member ?? ''}`, component);
  }
  const stacks = STACK_COMPONENTS[componentMap.designSystem];
  if (stacks) modules.add(normalizeModule(stacks.module));
  const moduleDirs = new Set(
    [...modules].filter((from) => from.includes('components/')).map(dirname),
  );
  return { catalog, imports, components, modules, moduleDirs, stacks };
}

/** `@/components/ui/button` and `../components/ui/button` are the same module for a project. */
function normalizeModule(from: string): string {
  return from.replace(/^(?:@\/|(?:\.{1,2}\/)+)/, '');
}

function dirname(from: string): string {
  return from.slice(0, Math.max(0, from.lastIndexOf('/')));
}

function isDesignSystemModule(context: Context, from: string): boolean {
  const module = normalizeModule(from);
  return (
    context.modules.has(module) ||
    (module.includes('components/') && context.moduleDirs.has(dirname(module)))
  );
}

function findScreenJsx(file: ts.SourceFile): ts.Expression | undefined {
  const functions = new Map<string, ts.SignatureDeclaration & { body?: ts.ConciseBody }>();
  const exported: string[] = [];
  let defaultFunction: (ts.SignatureDeclaration & { body?: ts.ConciseBody }) | undefined;
  const asFunction = (node: ts.Node | undefined) => {
    const unwrapped = node && unwrap(node);
    return unwrapped && (ts.isArrowFunction(unwrapped) || ts.isFunctionExpression(unwrapped))
      ? unwrapped
      : undefined;
  };

  for (const statement of file.statements) {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    const has = (kind: ts.SyntaxKind) =>
      modifiers?.some((modifier) => modifier.kind === kind) ?? false;
    if (ts.isFunctionDeclaration(statement)) {
      if (statement.name) functions.set(statement.name.text, statement);
      if (has(ts.SyntaxKind.DefaultKeyword)) defaultFunction = statement;
      else if (statement.name && has(ts.SyntaxKind.ExportKeyword))
        exported.push(statement.name.text);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const fn = asFunction(declaration.initializer);
        if (!fn || !ts.isIdentifier(declaration.name)) continue;
        functions.set(declaration.name.text, fn);
        if (has(ts.SyntaxKind.ExportKeyword)) exported.push(declaration.name.text);
      }
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      const expression = unwrap(statement.expression);
      defaultFunction =
        asFunction(expression) ??
        (ts.isIdentifier(expression) ? functions.get(expression.text) : undefined) ??
        defaultFunction;
    } else if (ts.isExportDeclaration(statement) && statement.exportClause) {
      if (!ts.isNamedExports(statement.exportClause)) continue;
      for (const element of statement.exportClause.elements) {
        const local = (element.propertyName ?? element.name).text;
        if (element.name.text === 'default') {
          defaultFunction = functions.get(local) ?? defaultFunction;
        } else exported.push(local);
      }
    }
  }

  const candidates = [
    defaultFunction,
    ...exported.map((name) => functions.get(name)),
    ...functions.values(),
  ];
  for (const candidate of candidates) {
    const jsx = candidate && returnedJsx(candidate);
    if (jsx) return jsx;
  }
  return undefined;
}

function unwrap(node: ts.Node): ts.Node {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function isJsx(node: ts.Node): node is Element | ts.JsxFragment {
  return ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);
}

/** The JSX a function returns: its expression body, or the largest JSX `return` of its own body. */
function returnedJsx(
  fn: ts.SignatureDeclaration & { body?: ts.ConciseBody },
): ts.Expression | undefined {
  const { body } = fn;
  if (!body) return undefined;
  if (!ts.isBlock(body)) {
    const expression = unwrap(body);
    return isJsx(expression) ? expression : undefined;
  }
  let best: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression) {
      const expression = unwrap(node.expression);
      if (isJsx(expression) && (!best || expression.getWidth() > best.getWidth()))
        best = expression;
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return best;
}

function childrenOf(element: Element | ts.JsxFragment): readonly ts.JsxChild[] {
  return ts.isJsxSelfClosingElement(element) ? [] : element.children;
}

function openingOf(element: Element): Opening {
  return ts.isJsxElement(element) ? element.openingElement : element;
}

/** Finds the regions at the top of the screen, looking through transparent elements. */
function liftRoot(
  node: ts.Node,
  context: Context,
  add: (region: string, items: readonly ParsedItem[]) => void,
): void {
  if (!isJsx(node)) return;
  if (!ts.isJsxFragment(node)) {
    const kind = classify(node, context);
    if (kind.kind === 'region') {
      add(kind.name, childItems(childrenOf(node), context));
      return;
    }
    if (kind.kind !== 'transparent') {
      add('', elementItems(node, context));
      return;
    }
  }
  for (const child of childrenOf(node)) {
    if (isJsx(child)) liftRoot(child, context, add);
    else {
      const items = childItem(child, context);
      if (items.length > 0) add('', items);
    }
  }
}

function childItems(children: readonly ts.JsxChild[], context: Context): ParsedItem[] {
  return children.flatMap((child) => childItem(child, context));
}

function childItem(child: ts.JsxChild, context: Context): ParsedItem[] {
  if (ts.isJsxText(child)) {
    const text = jsxText(child);
    return text === undefined ? [] : [text];
  }
  if (ts.isJsxExpression(child)) {
    return child.expression ? expressionItems(child.expression, context) : [];
  }
  return elementItems(child, context);
}

function expressionItems(expression: ts.Expression, context: Context): ParsedItem[] {
  const inner = unwrap(expression);
  if (isJsx(inner)) return elementItems(inner, context);
  if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) return [inner.text];
  if (ts.isNumericLiteral(inner)) return [inner.text];
  if (
    inner.kind === ts.SyntaxKind.NullKeyword ||
    inner.kind === ts.SyntaxKind.TrueKeyword ||
    inner.kind === ts.SyntaxKind.FalseKeyword
  ) {
    return [];
  }
  if (
    ts.isBinaryExpression(inner) &&
    inner.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  ) {
    return expressionItems(inner.right, context);
  }
  return [{ unknown: inner.getText().slice(0, MAX_UNKNOWN_TEXT) }];
}

/** JSX text the way React reads it: lines trimmed and joined by a space, blank lines dropped. */
function jsxText(node: ts.JsxText): string | undefined {
  if (node.containsOnlyTriviaWhiteSpaces) return undefined;
  const lines = node.text.split(/\r\n|\n|\r/);
  const text = lines
    .map((line, index) => {
      const start = index === 0 ? line : line.trimStart();
      return index === lines.length - 1 ? start : start.trimEnd();
    })
    .filter((line) => line !== '')
    .join(' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_match, name: string) => ENTITIES[name] ?? '');
  return text === '' ? undefined : text;
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function elementItems(element: Element | ts.JsxFragment, context: Context): ParsedItem[] {
  if (ts.isJsxFragment(element)) return childItems(element.children, context);
  const kind = classify(element, context);
  switch (kind.kind) {
    case 'design':
      return [designNode(element, kind.component, context)];
    case 'stack':
      return [stackNode(kind.raw, childrenOf(element), context)];
    default:
      return childItems(childrenOf(element), context);
  }
}

function tagParts(tag: ts.JsxTagNameExpression): { local: string; member?: string } | undefined {
  if (ts.isIdentifier(tag)) return { local: tag.text };
  if (
    ts.isPropertyAccessExpression(tag) &&
    ts.isIdentifier(tag.expression) &&
    ts.isIdentifier(tag.name)
  ) {
    return { local: tag.expression.text, member: tag.name.text };
  }
  return undefined;
}

function classify(element: Element, context: Context): Kind {
  const opening = openingOf(element);
  const parts = tagParts(opening.tagName);
  const imported = parts && context.imports.get(parts.local);
  if (parts && imported) {
    if (!isDesignSystemModule(context, imported.from)) return { kind: 'transparent' };
    const attributes = readAttributes(opening);
    const raw =
      !parts.member && context.stacks
        ? readStackComponent(context.stacks, imported.name, attributes)
        : undefined;
    if (raw) return { kind: 'stack', raw };
    const component = context.components.get(
      `${normalizeModule(imported.from)}|${imported.name}|${parts.member ?? ''}`,
    );
    return {
      kind: 'design',
      component: component ?? (parts.member ? `${imported.name}.${parts.member}` : imported.name),
    };
  }
  if (!ts.isIdentifier(opening.tagName) || !/^[a-z]/.test(opening.tagName.text)) {
    return { kind: 'transparent' };
  }
  return classifyIntrinsic(opening.tagName.text, readAttributes(opening));
}

function classifyIntrinsic(tag: string, attributes: Readings): Kind {
  const style = styleOf(attributes);
  const area = style?.get('gridArea');
  if (area?.known && typeof area.value === 'string') return { kind: 'region', name: area.value };
  const regionTag = REGION_TAGS[tag];
  if (regionTag) return { kind: 'region', name: regionTag };
  if (tag !== 'div') return { kind: 'transparent' };
  const className = attributes.get('className');
  const raw = readFlexBox(
    style,
    className?.known && typeof className.value === 'string' ? className.value : undefined,
  );
  return raw ? { kind: 'stack', raw } : { kind: 'transparent' };
}

function styleOf(attributes: Readings): Readings | undefined {
  const style = attributes.get('style');
  if (!style?.known || typeof style.value !== 'object' || style.value === null) return undefined;
  if (Array.isArray(style.value)) return undefined;
  return new Map(
    Object.entries(style.value).map(([key, value]) => [key, { known: true, value }] as const),
  );
}

/** Every attribute with a literal value, by name. Attributes that are code are listed as unknown. */
function readAttributes(opening: Opening): Readings {
  const readings = new Map<string, { known: true; value: PropValue } | { known: false }>();
  for (const attribute of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attribute)) continue;
    readings.set(attributeName(attribute), readAttribute(attribute));
  }
  return readings;
}

function attributeName(attribute: ts.JsxAttribute): string {
  return ts.isIdentifier(attribute.name) ? attribute.name.text : attribute.name.getText();
}

function readAttribute(
  attribute: ts.JsxAttribute,
): { known: true; value: PropValue } | { known: false } {
  const { initializer } = attribute;
  if (!initializer) return { known: true, value: true };
  if (ts.isStringLiteral(initializer)) return { known: true, value: initializer.text };
  if (ts.isJsxExpression(initializer) && initializer.expression) {
    const literal = literalValue(initializer.expression);
    return literal ? { known: true, value: literal.value } : { known: false };
  }
  return { known: false };
}

/** Children wrapped one by one in a `flex: 1 1 0` div, which is how a stack without `grow` shares space. */
function growWrappers(children: readonly ts.JsxChild[]): ts.JsxElement[] | undefined {
  const elements = children.filter(
    (child) => !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces),
  );
  const wrappers = elements.filter(
    (child): child is ts.JsxElement =>
      ts.isJsxElement(child) &&
      ts.isIdentifier(child.openingElement.tagName) &&
      child.openingElement.tagName.text === 'div' &&
      isGrowStyle(styleOf(readAttributes(child.openingElement)) ?? new Map()),
  );
  return wrappers.length > 0 && wrappers.length === elements.length ? wrappers : undefined;
}

function stackNode(raw: RawStack, children: readonly ts.JsxChild[], context: Context): ParsedNode {
  const wrappers = growWrappers(children);
  const items = childItems(
    wrappers ? wrappers.flatMap((wrapper) => [...wrapper.children]) : children,
    context,
  );
  const { props, unknownProps } = stackProps({ ...raw, grow: raw.grow || wrappers !== undefined });
  return {
    component: '@stack',
    props,
    slots: items.length > 0 ? { children: items } : {},
    unknownProps,
  };
}

function designNode(element: Element, component: string, context: Context): ParsedNode {
  const def: ComponentDef | undefined = context.catalog.components[component];
  const props: Record<string, PropValue> = {};
  const slots: Record<string, ParsedItem[]> = {};
  const unknownProps: string[] = [];

  for (const attribute of openingOf(element).attributes.properties) {
    if (!ts.isJsxAttribute(attribute)) continue;
    const name = attributeName(attribute);
    if (name === 'key' || name === 'ref' || name === 'children') continue;
    if (/^on[A-Z]/.test(name) && !def?.props[name]) continue;
    if (def?.slots[name]) {
      slots[name] = slotItems(attribute, context);
      continue;
    }
    const reading = readAttribute(attribute);
    if (!reading.known) unknownProps.push(name);
    else if (!isInlineAlignment(name, reading.value)) props[name] = reading.value;
  }

  const children = childItems(childrenOf(element), context);
  if (children.length > 0) slots.children = children;
  return { component, props, slots, unknownProps };
}

/** The export writes `style={{ alignSelf: 'flex-start' }}` on inline items in a region; it isn't a prop. */
function isInlineAlignment(name: string, value: PropValue): boolean {
  return (
    name === 'style' &&
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    (value as Record<string, PropValue>).alignSelf === 'flex-start'
  );
}

function slotItems(attribute: ts.JsxAttribute, context: Context): ParsedItem[] {
  const { initializer } = attribute;
  if (!initializer) return [];
  if (ts.isStringLiteral(initializer)) return [initializer.text];
  if (isJsx(initializer)) return elementItems(initializer, context);
  if (ts.isJsxExpression(initializer) && initializer.expression) {
    return expressionItems(initializer.expression, context);
  }
  return [];
}
