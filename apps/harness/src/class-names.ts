import ts from 'typescript';
import { condition, type Env, literalValue } from './literal.ts';

/** Functions that join class names; their string arguments are the classes. */
const CLASS_JOINERS: ReadonlySet<string> = new Set([
  'cn',
  'clsx',
  'cx',
  'classnames',
  'classNames',
  'twMerge',
  'twJoin',
]);

/**
 * The class names an expression writes, as one string, for stack detection: a string, a constant, a
 * template literal, or `cn(...)` / `clsx(...)` calls of those. Unknown parts are skipped. A condition
 * that is known picks its branch; an unknown `a && 'x'` keeps `'x'`, and an unknown ternary keeps its
 * first branch. Returns `undefined` when no class name is found.
 */
export function classNameText(node: ts.Expression, env: Env): string | undefined {
  const parts: string[] = [];
  collect(node, env, parts);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function collect(node: ts.Expression, env: Env, parts: string[]): void {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    collect(node.expression, env, parts);
  } else if (ts.isTemplateExpression(node)) {
    parts.push(templateText(node, env));
  } else if (ts.isConditionalExpression(node)) {
    const test = condition(node.condition, env);
    collect(test === false ? node.whenFalse : node.whenTrue, env, parts);
  } else if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      if (condition(node.left, env) !== false) collect(node.right, env, parts);
    } else if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      collect(node.left, env, parts);
      collect(node.right, env, parts);
    }
  } else if (ts.isCallExpression(node)) {
    if (ts.isIdentifier(node.expression) && CLASS_JOINERS.has(node.expression.text)) {
      for (const argument of node.arguments) collect(argument, env, parts);
    }
  } else if (ts.isArrayLiteralExpression(node)) {
    for (const element of node.elements) {
      if (!ts.isSpreadElement(element)) collect(element, env, parts);
    }
  } else if (ts.isObjectLiteralExpression(node)) {
    for (const property of node.properties) {
      if (!ts.isPropertyAssignment(property)) continue;
      const { name } = property;
      if (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) continue;
      if (condition(property.initializer, env) !== false) parts.push(name.text);
    }
  } else {
    const known = literalValue(node, env)?.value;
    if (typeof known === 'string') parts.push(known);
    else if (Array.isArray(known)) {
      parts.push(...known.filter((item): item is string => typeof item === 'string'));
    }
  }
}

function templateText(node: ts.TemplateExpression, env: Env): string {
  let text = node.head.text;
  for (const span of node.templateSpans) {
    const known = literalValue(span.expression, env)?.value;
    text += typeof known === 'string' || typeof known === 'number' ? String(known) : ' ';
    text += span.literal.text;
  }
  return text;
}
