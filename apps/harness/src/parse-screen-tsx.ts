import type { Catalog, ComponentDef, ComponentMap } from '@screen-builder/catalog';
import type { PropValue } from '@screen-builder/spec';
import ts from 'typescript';
import { classNameText } from './class-names.ts';
import {
  type Binding,
  bindPattern,
  bindUnknown,
  condition,
  declare,
  EMPTY_ENV,
  type Env,
  extend,
  MAX_ARRAY,
  resolve,
  toValue,
} from './literal.ts';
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
  /** Constants at the top of the file. */
  readonly moduleEnv: Env;
  /** Components declared in the file, by name. */
  readonly helpers: ReadonlyMap<string, FunctionNode>;
}

type FunctionNode = ts.SignatureDeclaration & { body?: ts.ConciseBody };

/** How many local components may be inlined inside each other before the parser gives up. */
const MAX_HELPER_DEPTH = 8;

type Kind =
  | { readonly kind: 'design'; readonly component: string }
  | { readonly kind: 'stack'; readonly raw: RawStack }
  | { readonly kind: 'region'; readonly name: string }
  | { readonly kind: 'helper'; readonly fn: FunctionNode; readonly name: string }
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
 * Known limits, all within the one source file, with no code executed:
 * - Only `const` declarations with a literal initializer are values: strings, numbers, booleans, `null`,
 *   arrays and objects of those, with `as const`, `satisfies`, template literals, `+`, comparisons, `!`,
 *   `&&`, `||`, `??`, `?:`, member access, `.length`, and spreads of known arrays and objects. The one
 *   hook read is `const [x, setX] = useState(init)` (also `React.useState`, `useState<T>(init)` and the
 *   lazy `useState(() => init)`): `x` is its initial value, as if it never changed, and `setX` is unknown.
 *   A call of a local arrow or function whose body is one returned expression (`const col = (gap, extra = {})
 *   => ({ display: 'flex', gap, ...extra })`) is evaluated with its arguments, defaults and destructured
 *   parameters, up to a fixed call depth. Other calls (`Object.entries`, `.filter`, `.join`, other hooks,
 *   functions with several statements), `let`, imports and `enum`s are unknown.
 * - `.map` is unrolled only over a known array with an arrow or function callback; `.filter`, `.slice`,
 *   `for` loops, `Array.from` and `flatMap` leave an unknown item. Callback bodies are read through their
 *   consts and largest `return`, not through `if` statements.
 * - Local components are inlined when declared in this file at the top level as a function or a `const`
 *   arrow, and used as a JSX tag. Not followed: components from other files, `memo`/`forwardRef` wrappers,
 *   components nested in a function, render props, `React.cloneElement`, context, and hooks. Recursion
 *   stops at a fixed depth and leaves an unknown item.
 * - Spread attributes are read on local components and on design-system components when the spread value
 *   is known; otherwise they are ignored.
 * - `className` is read only for stack detection, from strings, constants, template literals and
 *   `cn`/`clsx`/`twMerge`-style calls. Classes from `cva` variants, objects not written inline, or other
 *   functions are not seen.
 * - Only one return of the screen is read (the largest); early returns and `switch` branches are not.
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
  const screen = findScreen(file);
  if (!screen) {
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
  liftRoot(screen.jsx, context, screenEnv(screen.fn, context), add);
  return { screen: { regions: Object.fromEntries(regions) }, issues: [] };
}

function screenEnv(fn: FunctionNode, context: Context): Env {
  const env = extend(context.moduleEnv, (bindings) => {
    for (const parameter of fn.parameters) bindUnknown(parameter.name, bindings);
  });
  return fn.body && ts.isBlock(fn.body) ? declare(fn.body.statements, env) : env;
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
  return {
    catalog,
    imports,
    components,
    modules,
    moduleDirs,
    stacks,
    moduleEnv: declare(file.statements, EMPTY_ENV),
    helpers: collectHelpers(file, imports),
  };
}

/** Components declared at the top of the file: capitalised functions and `const` arrows, not imports. */
function collectHelpers(
  file: ts.SourceFile,
  imports: ReadonlyMap<string, unknown>,
): ReadonlyMap<string, FunctionNode> {
  const helpers = new Map<string, FunctionNode>();
  const add = (name: string, node: ts.Node | undefined) => {
    const fn = node && unwrap(node);
    if (!/^[A-Z]/.test(name) || imports.has(name)) return;
    if (fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) helpers.set(name, fn);
  };
  for (const statement of file.statements) {
    if (
      ts.isFunctionDeclaration(statement) &&
      statement.name &&
      /^[A-Z]/.test(statement.name.text)
    ) {
      helpers.set(statement.name.text, statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) add(declaration.name.text, declaration.initializer);
      }
    }
  }
  return helpers;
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

function findScreen(file: ts.SourceFile): { fn: FunctionNode; jsx: ts.Expression } | undefined {
  const functions = new Map<string, FunctionNode>();
  const exported: string[] = [];
  let defaultFunction: FunctionNode | undefined;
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
    if (candidate && jsx) return { fn: candidate, jsx };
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

function unwrapExpression(node: ts.Expression): ts.Expression {
  return unwrap(node) as ts.Expression;
}

function isJsx(node: ts.Node): node is Element | ts.JsxFragment {
  return ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);
}

/** The JSX a function returns: its expression body, or the largest JSX `return` of its own body. */
function returnedJsx(fn: FunctionNode): ts.Expression | undefined {
  const expression = returnedExpression(fn);
  return expression && isJsx(expression) ? expression : undefined;
}

/**
 * What a function returns: its expression body, else the largest JSX `return` of its own body, else its
 * first `return`.
 */
function returnedExpression(fn: FunctionNode): ts.Expression | undefined {
  const { body } = fn;
  if (!body) return undefined;
  if (!ts.isBlock(body)) return unwrapExpression(body);
  let best: ts.Expression | undefined;
  let first: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression) {
      const expression = unwrapExpression(node.expression);
      first ??= expression;
      if (isJsx(expression) && (!best || expression.getWidth() > best.getWidth()))
        best = expression;
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return best ?? first;
}

function childrenOf(element: Element | ts.JsxFragment): readonly ts.JsxChild[] {
  return ts.isJsxSelfClosingElement(element) ? [] : element.children;
}

function openingOf(element: Element): Opening {
  return ts.isJsxElement(element) ? element.openingElement : element;
}

type Add = (region: string, items: readonly ParsedItem[]) => void;

/** Finds the regions at the top of the screen, looking through transparent elements and local components. */
function liftRoot(node: ts.Node, context: Context, env: Env, add: Add): void {
  if (!isJsx(node)) return;
  if (!ts.isJsxFragment(node)) {
    const kind = classify(node, context, env);
    if (kind.kind === 'region') {
      add(kind.name, childItems(childrenOf(node), context, env));
      return;
    }
    if (kind.kind === 'helper') {
      const inlined = inlineHelper(node, kind, context, env);
      if (inlined.expression) liftExpression(inlined.expression, context, inlined.env, add);
      else add('', inlined.items);
      return;
    }
    if (kind.kind !== 'transparent') {
      add('', elementItems(node, context, env));
      return;
    }
  }
  for (const child of childrenOf(node)) liftNode(child, context, env, add);
}

function liftNode(node: ts.JsxChild | ts.Expression, context: Context, env: Env, add: Add): void {
  if (ts.isJsxText(node)) {
    add('', childItem(node, context, env));
  } else if (ts.isJsxExpression(node)) {
    if (node.expression) liftExpression(node.expression, context, env, add);
  } else liftExpression(node as ts.Expression, context, env, add);
}

/** Like {@link liftRoot} for an expression: JSX, a chosen branch, or `children` passed to a local component. */
function liftExpression(expression: ts.Expression, context: Context, env: Env, add: Add): void {
  const inner = unwrapExpression(expression);
  if (isJsx(inner)) {
    liftRoot(inner, context, env, add);
    return;
  }
  const branch = pickBranch(inner, env);
  if (branch) {
    if (branch !== 'empty') liftExpression(branch, context, env, add);
    return;
  }
  const binding = resolve(inner, env);
  if (binding.kind === 'nodes') {
    for (const node of binding.nodes) liftNode(node, context, binding.env, add);
    return;
  }
  const items = expressionItems(inner, context, env);
  if (items.length > 0) add('', items);
}

function childItems(children: readonly ts.JsxChild[], context: Context, env: Env): ParsedItem[] {
  return joinText(children.flatMap((child) => childItem(child, context, env)));
}

/** Adjacent text becomes one string, as React renders it; text that is only spaces between others is dropped. */
function joinText(items: readonly ParsedItem[]): ParsedItem[] {
  const joined: ParsedItem[] = [];
  for (const item of items) {
    const last = joined.at(-1);
    if (typeof item === 'string' && typeof last === 'string')
      joined[joined.length - 1] = last + item;
    else joined.push(item);
  }
  return joined.filter((item) => typeof item !== 'string' || item.trim() !== '');
}

function childItem(child: ts.JsxChild, context: Context, env: Env): ParsedItem[] {
  if (ts.isJsxText(child)) {
    const text = jsxText(child);
    return text === undefined ? [] : [text];
  }
  if (ts.isJsxExpression(child)) {
    return child.expression ? expressionItems(child.expression, context, env) : [];
  }
  return elementItems(child, context, env);
}

function nodeItems(node: ts.JsxChild | ts.Expression, context: Context, env: Env): ParsedItem[] {
  return ts.isJsxText(node) || ts.isJsxExpression(node)
    ? childItem(node, context, env)
    : expressionItems(node as ts.Expression, context, env);
}

/**
 * The items an expression renders.
 *
 * - `a && <X />` keeps `<X />` unless `a` is known to be falsy; an unknown condition keeps it.
 * - `a ? <X /> : <Y />` takes the branch a known condition picks; an unknown condition takes the first.
 * - `list.map(...)` over a known array is unrolled; over anything else it is one unknown item.
 * - Names resolve through constants, `.map` parameters and the props of local components.
 */
function expressionItems(expression: ts.Expression, context: Context, env: Env): ParsedItem[] {
  const inner = unwrapExpression(expression);
  if (isJsx(inner)) return elementItems(inner, context, env);
  const branch = pickBranch(inner, env);
  if (branch) return branch === 'empty' ? [] : expressionItems(branch, context, env);
  const unrolled = mapItems(inner, context, env);
  if (unrolled) return unrolled;
  return bindingItems(resolve(inner, env), inner, context);
}

function bindingItems(binding: Binding, source: ts.Expression, context: Context): ParsedItem[] {
  switch (binding.kind) {
    case 'nodes':
      return joinText(binding.nodes.flatMap((node) => nodeItems(node, context, binding.env)));
    case 'undefined':
      return [];
    case 'value': {
      const { value } = binding;
      if (typeof value === 'string') return value === '' ? [] : [value];
      if (typeof value === 'number') return [String(value)];
      if (value === null || typeof value === 'boolean') return [];
      break;
    }
  }
  return [{ unknown: source.getText().slice(0, MAX_UNKNOWN_TEXT) }];
}

/** The branch a `&&` or ternary renders, `'empty'` for none, or `undefined` when it is neither. */
function pickBranch(expression: ts.Expression, env: Env): ts.Expression | 'empty' | undefined {
  if (
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  ) {
    return condition(expression.left, env) === false ? 'empty' : expression.right;
  }
  if (ts.isConditionalExpression(expression)) {
    return condition(expression.condition, env) === false
      ? expression.whenFalse
      : expression.whenTrue;
  }
  return undefined;
}

function mapItems(expression: ts.Expression, context: Context, env: Env): ParsedItem[] | undefined {
  if (!ts.isCallExpression(expression)) return undefined;
  const callee = expression.expression;
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'map') return undefined;
  const callback = expression.arguments[0] && unwrap(expression.arguments[0]);
  if (!callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) {
    return undefined;
  }
  const source = toValue(resolve(callee.expression, env));
  if (!source || !Array.isArray(source.value) || source.value.length > MAX_ARRAY) {
    return [{ unknown: expression.getText().slice(0, MAX_UNKNOWN_TEXT) }];
  }
  return source.value.flatMap((element, index): ParsedItem[] => {
    const scope = extend(env, (bindings) => {
      const args: Binding[] = [
        { kind: 'value', value: element },
        { kind: 'value', value: index },
      ];
      callback.parameters.forEach((parameter, position) => {
        bindPattern(parameter.name, args[position] ?? { kind: 'undefined' }, bindings, env.depth);
      });
    });
    const body =
      callback.body && ts.isBlock(callback.body) ? declare(callback.body.statements, scope) : scope;
    const returned = returnedExpression(callback);
    return returned ? expressionItems(returned, context, body) : [];
  });
}

/**
 * Reads a local component's returned JSX with its props bound: attributes become fields of a record
 * (`{...rest}` of a known object adds its fields), and children become `children`. The body sees the
 * file's constants and its own parameters, not the caller's names.
 */
function inlineHelper(
  element: Element,
  kind: { readonly fn: FunctionNode; readonly name: string },
  context: Context,
  env: Env,
): { items: ParsedItem[]; expression?: ts.Expression; env: Env } {
  if (env.depth >= MAX_HELPER_DEPTH) return { items: [{ unknown: `<${kind.name} />` }], env };
  const fields = new Map<string, Binding>();
  let open = false;
  for (const attribute of openingOf(element).attributes.properties) {
    if (ts.isJsxSpreadAttribute(attribute)) {
      const spread = resolve(attribute.expression, env);
      if (spread.kind === 'record') {
        for (const [key, field] of spread.fields) fields.set(key, field);
        open ||= spread.open;
      } else if (spread.kind === 'value' && isObject(spread.value)) {
        for (const [key, value] of Object.entries(spread.value))
          fields.set(key, { kind: 'value', value });
      } else open = true;
    } else fields.set(attributeName(attribute), attributeBinding(attribute, env));
  }
  if (ts.isJsxElement(element) && element.children.some(isRendered)) {
    fields.set('children', { kind: 'nodes', nodes: element.children, env });
  }
  const depth = env.depth + 1;
  const scope = extend({ bindings: context.moduleEnv.bindings, depth }, (bindings) => {
    kind.fn.parameters.forEach((parameter, position) => {
      bindPattern(
        parameter.name,
        position === 0 ? { kind: 'record', fields, open } : { kind: 'unknown' },
        bindings,
        depth,
      );
    });
  });
  const body =
    kind.fn.body && ts.isBlock(kind.fn.body) ? declare(kind.fn.body.statements, scope) : scope;
  return { items: [], expression: returnedExpression(kind.fn), env: body };
}

function isRendered(child: ts.JsxChild): boolean {
  return !ts.isJsxText(child) || jsxText(child) !== undefined;
}

function isObject(value: unknown): value is Record<string, never> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSX text the way React reads it: lines trimmed and joined by a space, blank lines dropped. */
function jsxText(node: ts.JsxText): string | undefined {
  if (node.containsOnlyTriviaWhiteSpaces) return /[\r\n]/.test(node.text) ? undefined : ' ';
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
  nbsp: ' ',
};

function elementItems(element: Element | ts.JsxFragment, context: Context, env: Env): ParsedItem[] {
  if (ts.isJsxFragment(element)) return childItems(element.children, context, env);
  const kind = classify(element, context, env);
  switch (kind.kind) {
    case 'design':
      return [designNode(element, kind.component, context, env)];
    case 'stack':
      return [stackNode(kind.raw, childrenOf(element), context, env)];
    case 'helper': {
      const inlined = inlineHelper(element, kind, context, env);
      return inlined.expression
        ? expressionItems(inlined.expression, context, inlined.env)
        : inlined.items;
    }
    default:
      return childItems(childrenOf(element), context, env);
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

function classify(element: Element, context: Context, env: Env): Kind {
  const opening = openingOf(element);
  const parts = tagParts(opening.tagName);
  const imported = parts && context.imports.get(parts.local);
  if (parts && imported) {
    if (!isDesignSystemModule(context, imported.from)) return { kind: 'transparent' };
    const attributes = readAttributes(opening, env);
    const raw =
      !parts.member && context.stacks
        ? readStackComponent(context.stacks, imported.name, attributes, styleOf(attributes))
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
  if (!ts.isIdentifier(opening.tagName)) return { kind: 'transparent' };
  const fn = context.helpers.get(opening.tagName.text);
  if (fn) return { kind: 'helper', fn, name: opening.tagName.text };
  if (!/^[a-z]/.test(opening.tagName.text)) return { kind: 'transparent' };
  return classifyIntrinsic(opening, env);
}

function classifyIntrinsic(opening: Opening, env: Env): Kind {
  const tag = (opening.tagName as ts.Identifier).text;
  const attributes = readAttributes(opening, env);
  const style = styleOf(attributes);
  const area = style?.get('gridArea');
  if (area?.known && typeof area.value === 'string') return { kind: 'region', name: area.value };
  const regionTag = REGION_TAGS[tag];
  if (regionTag) return { kind: 'region', name: regionTag };
  const raw = readFlexBox(style, classNameOf(opening, env));
  return raw ? { kind: 'stack', raw } : { kind: 'transparent' };
}

/** The classes an element's `className` writes, from a string, a constant, `cn(...)` and the like. */
function classNameOf(opening: Opening, env: Env): string | undefined {
  for (const attribute of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) || attributeName(attribute) !== 'className') continue;
    const { initializer } = attribute;
    if (initializer && ts.isStringLiteral(initializer)) return initializer.text;
    if (initializer && ts.isJsxExpression(initializer) && initializer.expression) {
      return classNameText(initializer.expression, env);
    }
  }
  return undefined;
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
function readAttributes(opening: Opening, env: Env): Readings {
  const readings = new Map<string, { known: true; value: PropValue } | { known: false }>();
  for (const attribute of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attribute)) continue;
    const reading = readAttribute(attribute, env);
    if (reading) readings.set(attributeName(attribute), reading);
  }
  return readings;
}

function attributeName(attribute: ts.JsxAttribute): string {
  return ts.isIdentifier(attribute.name) ? attribute.name.text : attribute.name.getText();
}

/** What an attribute holds in this scope. Written bare it is `true`; `{undefined}` is `undefined`. */
function attributeBinding(attribute: ts.JsxAttribute, env: Env): Binding {
  const { initializer } = attribute;
  if (!initializer) return { kind: 'value', value: true };
  if (ts.isStringLiteral(initializer)) return { kind: 'value', value: initializer.text };
  if (ts.isJsxExpression(initializer)) {
    return initializer.expression ? resolve(initializer.expression, env) : { kind: 'undefined' };
  }
  return resolve(initializer, env);
}

/** The value of an attribute, `{ known: false }` for code, or `undefined` when it is not passed at all. */
function readAttribute(
  attribute: ts.JsxAttribute,
  env: Env,
): { known: true; value: PropValue } | { known: false } | undefined {
  const binding = attributeBinding(attribute, env);
  if (binding.kind === 'undefined') return undefined;
  const item = toValue(binding);
  return item ? { known: true, value: item.value } : { known: false };
}

function isGrowWrapper(node: ts.Node, env: Env): node is ts.JsxElement {
  return (
    ts.isJsxElement(node) &&
    ts.isIdentifier(node.openingElement.tagName) &&
    node.openingElement.tagName.text === 'div' &&
    isGrowStyle(styleOf(readAttributes(node.openingElement, env)) ?? new Map())
  );
}

/** `{list.map((item) => <div style={{ flex: '1 1 0' }}>…</div>)}`: a loop whose every item is a grow wrapper. */
function isGrowWrapperMap(child: ts.JsxChild, env: Env): boolean {
  if (!ts.isJsxExpression(child) || !child.expression) return false;
  const call = unwrapExpression(child.expression);
  if (!ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression)) return false;
  if (call.expression.name.text !== 'map') return false;
  const callback = call.arguments[0] && unwrapExpression(call.arguments[0]);
  if (!callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)))
    return false;
  const returned = returnedExpression(callback);
  return returned !== undefined && isGrowWrapper(returned, env);
}

/**
 * Children wrapped one by one in a `flex: 1 1 0` div, which is how a stack without `grow` shares space.
 * `wrappers` are the ones written out, to lift; wrappers made by a `.map` stay, as a plain div is
 * transparent anyway.
 */
function growWrappers(
  children: readonly ts.JsxChild[],
  env: Env,
): { readonly wrappers: readonly ts.JsxElement[] } | undefined {
  const elements = children.filter(
    (child) => !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces),
  );
  const wrappers = elements.filter((child) => isGrowWrapper(child, env));
  const loops = elements.filter((child) => isGrowWrapperMap(child, env));
  return elements.length > 0 && wrappers.length + loops.length === elements.length
    ? { wrappers }
    : undefined;
}

function stackNode(
  raw: RawStack,
  children: readonly ts.JsxChild[],
  context: Context,
  env: Env,
): ParsedNode {
  const grow = growWrappers(children, env);
  const items = childItems(
    grow
      ? children.flatMap((child) =>
          grow.wrappers.includes(child as ts.JsxElement)
            ? [...(child as ts.JsxElement).children]
            : [child],
        )
      : children,
    context,
    env,
  );
  const { props, unknownProps, gapPx } = stackProps({
    ...raw,
    grow: raw.grow || grow !== undefined,
  });
  return {
    component: '@stack',
    props,
    slots: items.length > 0 ? { children: items } : {},
    unknownProps,
    ...(gapPx === undefined ? {} : { gapPx }),
  };
}

function designNode(element: Element, component: string, context: Context, env: Env): ParsedNode {
  const def: ComponentDef | undefined = context.catalog.components[component];
  const props: Record<string, PropValue> = {};
  const slots: Record<string, ParsedItem[]> = {};
  const unknownProps: string[] = [];
  const skipped = (name: string) =>
    name === 'key' ||
    name === 'ref' ||
    name === 'children' ||
    (/^on[A-Z]/.test(name) && !def?.props[name]);

  for (const attribute of openingOf(element).attributes.properties) {
    if (ts.isJsxSpreadAttribute(attribute)) {
      const spread = toValue(resolve(attribute.expression, env));
      if (!spread || !isObject(spread.value)) continue;
      for (const [name, value] of Object.entries(spread.value) as [string, PropValue][]) {
        if (skipped(name)) continue;
        if (def?.slots[name]) {
          if (typeof value === 'string' || typeof value === 'number') slots[name] = [String(value)];
        } else props[name] = value;
      }
      continue;
    }
    const name = attributeName(attribute);
    if (skipped(name)) continue;
    if (def?.slots[name]) {
      slots[name] = slotItems(attribute, context, env);
      continue;
    }
    const reading = readAttribute(attribute, env);
    if (!reading) continue;
    if (!reading.known) unknownProps.push(name);
    else if (!isInlineAlignment(name, reading.value)) props[name] = reading.value;
  }

  const children = childItems(childrenOf(element), context, env);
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

function slotItems(attribute: ts.JsxAttribute, context: Context, env: Env): ParsedItem[] {
  const { initializer } = attribute;
  if (!initializer) return [];
  if (ts.isStringLiteral(initializer)) return [initializer.text];
  if (isJsx(initializer)) return elementItems(initializer, context, env);
  if (ts.isJsxExpression(initializer) && initializer.expression) {
    return expressionItems(initializer.expression, context, env);
  }
  return [];
}
