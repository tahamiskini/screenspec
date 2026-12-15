import type { PropValue } from '@screen-builder/spec';
import ts from 'typescript';

/**
 * What a name stands for while the parser reads a file.
 *
 * - `value`: plain data (a `const` with a literal initializer, a `.map` element).
 * - `record`: the props a local component received. Fields can hold any binding, including JSX.
 * - `nodes`: JSX that has not been read yet, with the scope it must be read in (`children`, `icon={<X />}`).
 * - `function`: a local arrow or function whose call the parser may evaluate (`const col = (gap) => ({ gap })`).
 * - `undefined`: a prop that was not passed. React ignores it, so the parser does too.
 * - `unknown`: code the parser can't evaluate. A name that shadows a known one is also `unknown`.
 */
export type Binding =
  | { readonly kind: 'value'; readonly value: PropValue }
  | {
      readonly kind: 'record';
      readonly fields: ReadonlyMap<string, Binding>;
      /** The props were spread from something unknown, so a missing field may still exist. */
      readonly open: boolean;
    }
  | {
      readonly kind: 'nodes';
      readonly nodes: readonly (ts.JsxChild | ts.Expression)[];
      readonly env: Env;
    }
  | {
      readonly kind: 'function';
      readonly fn: LocalFunction;
      /** The names in scope where the function was written. */
      readonly bindings: ReadonlyMap<string, Binding>;
    }
  | { readonly kind: 'undefined' }
  | { readonly kind: 'unknown' };

/** A function the parser can call: an arrow, a function expression or a function declaration. */
export type LocalFunction = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration;

/** The names in scope at a point of the file, and how many local components deep the reader is. */
export interface Env {
  readonly bindings: ReadonlyMap<string, Binding>;
  readonly depth: number;
}

/** A scope with nothing in it. */
export const EMPTY_ENV: Env = { bindings: new Map(), depth: 0 };

const UNKNOWN: Binding = { kind: 'unknown' };
const UNDEFINED: Binding = { kind: 'undefined' };

/** How many calls of local functions may be nested before the parser gives up and leaves the result unknown. */
export const MAX_CALL_DEPTH = 8;

/** Arrays longer than this are not unrolled or spread; a screen has no use for them. */
export const MAX_ARRAY = 500;

/** The value of an expression that is plain data in this scope, or `undefined` when it is code. */
export function literalValue(
  node: ts.Expression,
  env: Env = EMPTY_ENV,
): { value: PropValue } | undefined {
  return toValue(resolve(node, env));
}

/** The plain data a binding holds, if all of it is data. */
export function toValue(binding: Binding): { value: PropValue } | undefined {
  if (binding.kind === 'value') return { value: binding.value };
  if (binding.kind !== 'record') return undefined;
  const entries: Record<string, PropValue> = {};
  for (const [key, field] of binding.fields) {
    if (field.kind === 'undefined') continue;
    const item = toValue(field);
    if (!item) return undefined;
    entries[key] = item.value;
  }
  return binding.open ? undefined : { value: entries };
}

/** JavaScript truthiness of data. */
export function isTruthy(value: PropValue): boolean {
  return !(value === false || value === 0 || value === '' || value === null);
}

/** Whether a condition is true or false in this scope, or `undefined` when it can't be known. */
export function condition(node: ts.Expression, env: Env): boolean | undefined {
  const binding = resolve(node, env);
  if (binding.kind === 'undefined') return false;
  const item = toValue(binding);
  return item ? isTruthy(item.value) : undefined;
}

/** What an expression stands for in this scope. Code that isn't data and isn't JSX is `unknown`. */
export function resolve(node: ts.Expression, env: Env): Binding {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return resolve(node.expression, env);
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return val(node.text);
  if (ts.isNumericLiteral(node)) return val(Number(node.text));
  if (node.kind === ts.SyntaxKind.TrueKeyword) return val(true);
  if (node.kind === ts.SyntaxKind.FalseKeyword) return val(false);
  if (node.kind === ts.SyntaxKind.NullKeyword) return val(null);
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
    return { kind: 'nodes', nodes: [node], env };
  }
  if (ts.isIdentifier(node)) {
    if (node.text === 'undefined') return UNDEFINED;
    return env.bindings.get(node.text) ?? UNKNOWN;
  }
  if (ts.isPropertyAccessExpression(node)) {
    return ts.isIdentifier(node.name)
      ? member(resolve(node.expression, env), node.name.text)
      : UNKNOWN;
  }
  if (ts.isElementAccessExpression(node)) {
    const key = toValue(resolve(node.argumentExpression, env));
    if (!key || (typeof key.value !== 'string' && typeof key.value !== 'number')) return UNKNOWN;
    return member(resolve(node.expression, env), key.value);
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    return { kind: 'function', fn: node, bindings: env.bindings };
  }
  if (ts.isCallExpression(node)) return call(node, env);
  if (ts.isTemplateExpression(node)) return template(node, env);
  if (ts.isArrayLiteralExpression(node)) return arrayLiteral(node, env);
  if (ts.isObjectLiteralExpression(node)) return objectLiteral(node, env);
  if (ts.isPrefixUnaryExpression(node)) return prefix(node, env);
  if (ts.isBinaryExpression(node)) return binary(node, env);
  if (ts.isConditionalExpression(node)) {
    const test = condition(node.condition, env);
    if (test === undefined) return UNKNOWN;
    return resolve(test ? node.whenTrue : node.whenFalse, env);
  }
  return UNKNOWN;
}

/** The one expression a pure function returns: its expression body, or `return <expr>` as its only statement. */
function returnedValue(fn: LocalFunction): ts.Expression | undefined {
  const { body } = fn;
  if (!body || fn.asteriskToken) return undefined;
  if (ts.getCombinedModifierFlags(fn) & ts.ModifierFlags.Async) return undefined;
  if (!ts.isBlock(body)) return body;
  const [only, ...others] = body.statements;
  if (others.length > 0 || !only || !ts.isReturnStatement(only)) return undefined;
  return only.expression;
}

/**
 * The value of calling a local function in this scope: the parameters are bound to the arguments (or to
 * their defaults), then the returned expression is read. Anything else about the call is `unknown`.
 */
function call(node: ts.CallExpression, env: Env): Binding {
  if (node.questionDotToken || env.depth >= MAX_CALL_DEPTH) return UNKNOWN;
  const callee = resolve(node.expression, env);
  if (callee.kind !== 'function' || node.arguments.some(ts.isSpreadElement)) return UNKNOWN;
  const returned = returnedValue(callee.fn);
  if (!returned) return UNKNOWN;
  const depth = env.depth + 1;
  const bindings = new Map(callee.bindings);
  const scope: Env = { bindings, depth };
  callee.fn.parameters.forEach((parameter, position) => {
    const argument = node.arguments[position];
    const given = parameter.dotDotDotToken
      ? UNKNOWN
      : argument
        ? resolve(argument, env)
        : UNDEFINED;
    bindPattern(parameter.name, withDefault(given, parameter.initializer, scope), bindings, depth);
  });
  return resolve(returned, scope);
}

function val(value: PropValue): Binding {
  return { kind: 'value', value };
}

function member(base: Binding, key: string | number): Binding {
  if (base.kind === 'record') {
    const field = base.fields.get(String(key));
    if (field) return field;
    return base.open ? UNKNOWN : UNDEFINED;
  }
  if (base.kind !== 'value') return UNKNOWN;
  const { value } = base;
  if (key === 'length' && (typeof value === 'string' || Array.isArray(value))) {
    return val(value.length);
  }
  if (Array.isArray(value) && typeof key === 'number') {
    return key in value ? val(value[key] as PropValue) : UNDEFINED;
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return Object.hasOwn(value, key)
      ? val((value as Record<string, PropValue>)[key] as PropValue)
      : UNDEFINED;
  }
  return UNKNOWN;
}

function template(node: ts.TemplateExpression, env: Env): Binding {
  let text = node.head.text;
  for (const span of node.templateSpans) {
    const part = resolve(span.expression, env);
    const item = toValue(part);
    if (part.kind === 'undefined') text += 'undefined';
    else if (item && (typeof item.value !== 'object' || item.value === null)) {
      text += String(item.value);
    } else return UNKNOWN;
    text += span.literal.text;
  }
  return val(text);
}

function arrayLiteral(node: ts.ArrayLiteralExpression, env: Env): Binding {
  const items: PropValue[] = [];
  for (const element of node.elements) {
    if (ts.isSpreadElement(element)) {
      const spread = toValue(resolve(element.expression, env));
      if (!spread || !Array.isArray(spread.value)) return UNKNOWN;
      items.push(...spread.value);
    } else {
      const item = toValue(resolve(element, env));
      if (!item) return UNKNOWN;
      items.push(item.value);
    }
  }
  return items.length > MAX_ARRAY ? UNKNOWN : val(items);
}

function objectLiteral(node: ts.ObjectLiteralExpression, env: Env): Binding {
  const entries: Record<string, PropValue> = {};
  for (const property of node.properties) {
    if (ts.isSpreadAssignment(property)) {
      const spread = toValue(resolve(property.expression, env));
      if (!spread || typeof spread.value !== 'object' || spread.value === null) return UNKNOWN;
      if (Array.isArray(spread.value)) return UNKNOWN;
      Object.assign(entries, spread.value);
      continue;
    }
    const key = propertyName(property.name, env);
    if (key === undefined) return UNKNOWN;
    const source = ts.isShorthandPropertyAssignment(property)
      ? resolve(property.name, env)
      : ts.isPropertyAssignment(property)
        ? resolve(property.initializer, env)
        : UNKNOWN;
    if (source.kind === 'undefined') continue;
    const item = toValue(source);
    if (!item) return UNKNOWN;
    entries[key] = item.value;
  }
  return val(entries);
}

function propertyName(name: ts.PropertyName | undefined, env: Env): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  if (ts.isComputedPropertyName(name)) {
    const key = toValue(resolve(name.expression, env));
    return typeof key?.value === 'string' || typeof key?.value === 'number'
      ? String(key.value)
      : undefined;
  }
  return undefined;
}

function prefix(node: ts.PrefixUnaryExpression, env: Env): Binding {
  if (node.operator === ts.SyntaxKind.ExclamationToken) {
    const test = condition(node.operand, env);
    return test === undefined ? UNKNOWN : val(!test);
  }
  const operand = toValue(resolve(node.operand, env));
  if (typeof operand?.value !== 'number') return UNKNOWN;
  if (node.operator === ts.SyntaxKind.MinusToken) return val(-operand.value);
  if (node.operator === ts.SyntaxKind.PlusToken) return val(operand.value);
  return UNKNOWN;
}

/** `undefined` for a missing value, which has no `PropValue`. */
type Operand = { readonly v: PropValue | undefined };

function operand(binding: Binding): Operand | undefined {
  if (binding.kind === 'undefined') return { v: undefined };
  const item = toValue(binding);
  return item ? { v: item.value } : undefined;
}

function binary(node: ts.BinaryExpression, env: Env): Binding {
  const op = node.operatorToken.kind;
  const left = resolve(node.left, env);
  const l = operand(left);
  if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
    if (!l) return UNKNOWN;
    return l.v !== undefined && isTruthy(l.v) ? resolve(node.right, env) : left;
  }
  if (op === ts.SyntaxKind.BarBarToken) {
    if (!l) return UNKNOWN;
    return l.v !== undefined && isTruthy(l.v) ? left : resolve(node.right, env);
  }
  if (op === ts.SyntaxKind.QuestionQuestionToken) {
    if (!l) return left.kind === 'nodes' ? left : UNKNOWN;
    return l.v === undefined || l.v === null ? resolve(node.right, env) : left;
  }
  const r = operand(resolve(node.right, env));
  if (!l || !r) return UNKNOWN;
  const same = JSON.stringify(l.v) === JSON.stringify(r.v);
  switch (op) {
    case ts.SyntaxKind.EqualsEqualsEqualsToken:
    case ts.SyntaxKind.EqualsEqualsToken:
      return val(same);
    case ts.SyntaxKind.ExclamationEqualsEqualsToken:
    case ts.SyntaxKind.ExclamationEqualsToken:
      return val(!same);
  }
  const a = l.v;
  const b = r.v;
  if (typeof a === 'number' && typeof b === 'number') {
    switch (op) {
      case ts.SyntaxKind.PlusToken:
        return val(a + b);
      case ts.SyntaxKind.MinusToken:
        return val(a - b);
      case ts.SyntaxKind.AsteriskToken:
        return val(a * b);
      case ts.SyntaxKind.LessThanToken:
        return val(a < b);
      case ts.SyntaxKind.LessThanEqualsToken:
        return val(a <= b);
      case ts.SyntaxKind.GreaterThanToken:
        return val(a > b);
      case ts.SyntaxKind.GreaterThanEqualsToken:
        return val(a >= b);
    }
  }
  const text = (x: PropValue | undefined) =>
    typeof x === 'string' || typeof x === 'number' ? String(x) : undefined;
  if (op === ts.SyntaxKind.PlusToken && text(a) !== undefined && text(b) !== undefined) {
    return val(String(a) + String(b));
  }
  return UNKNOWN;
}

/** A scope with `names` added, and the same depth. */
export function extend(env: Env, add: (bindings: Map<string, Binding>) => void): Env {
  const bindings = new Map(env.bindings);
  add(bindings);
  return { bindings, depth: env.depth };
}

/**
 * Binds the names in a parameter or declaration to what they receive. A destructuring pattern picks
 * fields from a record or an object, uses its default for a missing one, and leaves everything else
 * `unknown`, so a name that shadows a constant never keeps the constant's value.
 */
export function bindPattern(
  name: ts.BindingName,
  binding: Binding,
  bindings: Map<string, Binding>,
  depth: number,
): void {
  if (ts.isIdentifier(name)) {
    bindings.set(name.text, binding);
    return;
  }
  const env: Env = { bindings, depth };
  if (ts.isObjectBindingPattern(name)) {
    const used: string[] = [];
    for (const element of name.elements) {
      if (element.dotDotDotToken) {
        bindPattern(element.name, rest(binding, used), bindings, depth);
        continue;
      }
      const key = element.propertyName
        ? propertyName(element.propertyName, env)
        : ts.isIdentifier(element.name)
          ? element.name.text
          : undefined;
      if (key === undefined) {
        bindPattern(element.name, UNKNOWN, bindings, depth);
        continue;
      }
      used.push(key);
      bindPattern(
        element.name,
        withDefault(member(binding, key), element.initializer, env),
        bindings,
        depth,
      );
    }
    return;
  }
  name.elements.forEach((element, index) => {
    if (ts.isOmittedExpression(element)) return;
    const item = element.dotDotDotToken ? UNKNOWN : member(binding, index);
    bindPattern(element.name, withDefault(item, element.initializer, env), bindings, depth);
  });
}

function withDefault(binding: Binding, initializer: ts.Expression | undefined, env: Env): Binding {
  return binding.kind === 'undefined' && initializer ? resolve(initializer, env) : binding;
}

/** What `...rest` receives: the fields not named before it. */
function rest(binding: Binding, used: readonly string[]): Binding {
  if (binding.kind === 'record') {
    const fields = new Map([...binding.fields].filter(([key]) => !used.includes(key)));
    return { kind: 'record', fields, open: binding.open };
  }
  if (
    binding.kind === 'value' &&
    typeof binding.value === 'object' &&
    binding.value !== null &&
    !Array.isArray(binding.value)
  ) {
    const fields = new Map(
      Object.entries(binding.value)
        .filter(([key]) => !used.includes(key))
        .map(([key, value]) => [key, val(value)] as const),
    );
    return { kind: 'record', fields, open: false };
  }
  return UNKNOWN;
}

/** Marks every name in a pattern `unknown`. */
export function bindUnknown(name: ts.BindingName, bindings: Map<string, Binding>): void {
  bindPattern(name, UNKNOWN, bindings, 0);
}

/**
 * The scope after the declarations at the top of a block or file. A `const` with an initializer the
 * parser can read gets its value; every other declared name (`let`, `var`, hooks, calls) is `unknown`,
 * which also hides a same-named constant from an outer scope.
 */
export function declare(statements: readonly ts.Statement[], env: Env): Env {
  return extend(env, (bindings) => {
    for (const statement of statements) {
      if (ts.isFunctionDeclaration(statement) && statement.name) {
        bindings.set(statement.name.text, { kind: 'function', fn: statement, bindings });
        continue;
      }
      if (!ts.isVariableStatement(statement)) continue;
      const isConst = (statement.declarationList.flags & ts.NodeFlags.Const) !== 0;
      for (const declaration of statement.declarationList.declarations) {
        const here: Env = { bindings, depth: env.depth };
        const pattern = ts.isArrayBindingPattern(declaration.name) ? declaration.name : undefined;
        const state =
          isConst && declaration.initializer && pattern
            ? stateInitial(declaration.initializer, here)
            : undefined;
        if (state && pattern) {
          // `const [x, setX] = useState(init)`: only `x` has a value, and only its first one.
          pattern.elements.forEach((element, index) => {
            if (ts.isOmittedExpression(element)) return;
            if (index === 0 && !element.dotDotDotToken) {
              bindPattern(element.name, state, bindings, env.depth);
            } else bindUnknown(element.name, bindings);
          });
          continue;
        }
        const binding =
          isConst && declaration.initializer ? resolve(declaration.initializer, here) : UNKNOWN;
        bindPattern(declaration.name, binding, bindings, env.depth);
      }
    }
  });
}

/**
 * The initial value of `useState(init)` or `React.useState(init)` (with or without a type argument), or
 * of the lazy form `useState(() => init)` when the arrow returns an expression. `undefined` for any
 * other expression.
 */
function stateInitial(node: ts.Expression, env: Env): Binding | undefined {
  const call = unwrapParens(node);
  if (!ts.isCallExpression(call)) return undefined;
  const callee = call.expression;
  const isState =
    (ts.isIdentifier(callee) && callee.text === 'useState') ||
    (ts.isPropertyAccessExpression(callee) &&
      callee.name.text === 'useState' &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === 'React');
  if (!isState) return undefined;
  const initial = call.arguments[0];
  if (!initial) return UNDEFINED;
  const arg = unwrapParens(initial);
  if (ts.isArrowFunction(arg) && arg.parameters.length === 0) {
    return ts.isBlock(arg.body) ? UNKNOWN : resolve(arg.body, env);
  }
  return resolve(initial, env);
}

function unwrapParens(node: ts.Expression): ts.Expression {
  let current = node;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  return current;
}
