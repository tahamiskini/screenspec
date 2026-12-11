import type { Literal } from '@screen-builder/catalog';
import ts from 'typescript';

/** Why a value or a story could not be read statically. */
export type SkipReason =
  /** JSX, e.g. `children: <Title>Hi</Title>`. */
  | 'jsx'
  /** A function, e.g. `onClick: () => {}`. */
  | 'function'
  /** A variable or import, e.g. `icon: IconPlus`. */
  | 'reference'
  | 'object'
  | 'array'
  /** Any other expression, e.g. a template literal with substitutions or a call. */
  | 'expression'
  /** `...base` inside `args`. */
  | 'spread'
  /** `[key]: value` inside `args`. */
  | 'computed-key'
  /** The story export isn't an object literal, e.g. `Template.bind({})`. */
  | 'not-an-object'
  /** The index lists a story the file doesn't export. */
  | 'not-found'
  /** The file has no `export default` meta object. */
  | 'no-meta'
  /** The meta object has no `component`. */
  | 'no-component';

/** Something left out of the result, with where it came from and why. */
export interface Skipped {
  readonly file: string;
  /** The story export, when the skip is about one story. */
  readonly story?: string;
  /** The arg name, when the skip is about one value. */
  readonly arg?: string;
  readonly reason: SkipReason;
}

/** What one CSF 3 story file says, read without running it. */
export interface StoryFile {
  /** Catalog name of `meta.component`: "Button", or "CardSection" for `Card.Section`. */
  readonly component?: string;
  /** `meta.component` as written, e.g. "Card.Section". */
  readonly symbol?: string;
  /** Parts documented with the component in `meta.subcomponents`, e.g. `Table.Thead`. */
  readonly subcomponents: readonly ComponentRef[];
  /** `meta.title`, when set. The index has the final title either way. */
  readonly title?: string;
  /** `meta.parameters.docs.description.component`. */
  readonly description?: string;
  /** Args shared by every story in the file. */
  readonly args: Readonly<Record<string, Literal>>;
  /** Each exported story's own args, by export name. Stories that couldn't be read are absent. */
  readonly stories: Readonly<Record<string, Readonly<Record<string, Literal>>>>;
  readonly skipped: readonly Skipped[];
}

/** A component named in a story file. */
export interface ComponentRef {
  /** Catalog name, e.g. "TableThead". */
  readonly name: string;
  /** As written, e.g. "Table.Thead". */
  readonly symbol: string;
}

/**
 * Reads the meta object and the given story exports of a CSF 3 file. Never runs the code. Other exports
 * (helpers, `excludeStories`) are ignored.
 */
export function parseStoryFile(
  file: string,
  source: string,
  exportNames: readonly string[],
): StoryFile {
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(file),
  );
  const skipped: Skipped[] = [];
  const constants = topLevelConstants(sourceFile);

  const meta = findMeta(sourceFile, constants);
  if (!meta) {
    return { subcomponents: [], args: {}, stories: {}, skipped: [{ file, reason: 'no-meta' }] };
  }

  const componentNode = property(meta, 'component');
  const symbol = componentNode ? entityName(componentNode) : undefined;
  if (!symbol) skipped.push({ file, reason: 'no-component' });

  const subcomponents: ComponentRef[] = [];
  const subcomponentsNode = property(meta, 'subcomponents');
  if (subcomponentsNode && ts.isObjectLiteralExpression(subcomponentsNode)) {
    for (const element of subcomponentsNode.properties) {
      const part = ts.isPropertyAssignment(element)
        ? entityName(unwrap(element.initializer))
        : undefined;
      if (part) subcomponents.push({ name: part.replaceAll('.', ''), symbol: part });
      else skipped.push({ file, arg: 'subcomponents', reason: 'reference' });
    }
  }

  const title = stringValue(property(meta, 'title'));
  const description = stringValue(path(meta, ['parameters', 'docs', 'description', 'component']));
  const args = readArgs(property(meta, 'args'), (arg, reason) =>
    skipped.push({ file, arg, reason }),
  );

  const exported = exportedConstants(sourceFile);
  const stories: Record<string, Record<string, Literal>> = {};
  for (const name of exportNames) {
    const initializer = exported.get(name);
    if (!initializer) {
      skipped.push({ file, story: name, reason: 'not-found' });
      continue;
    }
    const story = unwrap(initializer);
    if (!ts.isObjectLiteralExpression(story)) {
      skipped.push({ file, story: name, reason: 'not-an-object' });
      continue;
    }
    stories[name] = readArgs(property(story, 'args'), (arg, reason) =>
      skipped.push({ file, story: name, arg, reason }),
    );
  }

  return {
    ...(symbol ? { component: symbol.replaceAll('.', ''), symbol } : {}),
    subcomponents,
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
    args,
    stories,
    skipped,
  };
}

function scriptKind(file: string): ts.ScriptKind {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (file.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (file.endsWith('.ts') || file.endsWith('.mts')) return ts.ScriptKind.TS;
  return ts.ScriptKind.JS;
}

/** `const name = value` at the top level, exported or not. */
function topLevelConstants(sourceFile: ts.SourceFile): Map<string, ts.Expression> {
  const constants = new Map<string, ts.Expression>();
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer) {
        constants.set(declaration.name.text, declaration.initializer);
      }
    }
  }
  return constants;
}

/** `export const Name = value`. */
function exportedConstants(sourceFile: ts.SourceFile): Map<string, ts.Expression> {
  const result = new Map<string, ts.Expression>();
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const exported = statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer) {
        result.set(declaration.name.text, declaration.initializer);
      }
    }
  }
  return result;
}

/** `export default { ... }` or `export default meta`, where `meta` is a top-level constant. */
function findMeta(
  sourceFile: ts.SourceFile,
  constants: ReadonlyMap<string, ts.Expression>,
): ts.ObjectLiteralExpression | undefined {
  for (const statement of sourceFile.statements) {
    if (!ts.isExportAssignment(statement) || statement.isExportEquals) continue;
    let value = unwrap(statement.expression);
    if (ts.isIdentifier(value)) {
      const initializer = constants.get(value.text);
      if (!initializer) return undefined;
      value = unwrap(initializer);
    }
    return ts.isObjectLiteralExpression(value) ? value : undefined;
  }
  return undefined;
}

/** Strips `satisfies`, `as` and parentheses, which CSF files use for typing. */
function unwrap(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isSatisfiesExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isParenthesizedExpression(current) ||
    ts.isTypeAssertionExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function propertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return undefined;
}

/** The value of `object.name`, when written as `name: value`. */
function property(object: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined {
  for (const element of object.properties) {
    if (ts.isPropertyAssignment(element) && propertyName(element.name) === name) {
      return unwrap(element.initializer);
    }
  }
  return undefined;
}

function path(
  object: ts.ObjectLiteralExpression,
  names: readonly string[],
): ts.Expression | undefined {
  let current: ts.Expression | undefined = object;
  for (const name of names) {
    if (!current || !ts.isObjectLiteralExpression(current)) return undefined;
    current = property(current, name);
  }
  return current;
}

/** "Button" for `Button`, "Card.Section" for `Card.Section`. */
function entityName(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) {
    const left = entityName(expression.expression);
    return left ? `${left}.${expression.name.text}` : undefined;
  }
  return undefined;
}

function stringValue(expression: ts.Expression | undefined): string | undefined {
  if (!expression) return undefined;
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return expression.text;
  }
  return undefined;
}

type OnSkip = (arg: string | undefined, reason: SkipReason) => void;

/** Plain values from an `args` object. Anything else is reported and left out. */
function readArgs(expression: ts.Expression | undefined, onSkip: OnSkip): Record<string, Literal> {
  if (!expression) return {};
  if (!ts.isObjectLiteralExpression(expression)) {
    onSkip(undefined, 'reference');
    return {};
  }
  const args: Record<string, Literal> = {};
  for (const element of expression.properties) {
    if (ts.isSpreadAssignment(element)) {
      onSkip(undefined, 'spread');
      continue;
    }
    if (ts.isShorthandPropertyAssignment(element)) {
      onSkip(element.name.text, 'reference');
      continue;
    }
    if (ts.isMethodDeclaration(element)) {
      const name = propertyName(element.name);
      onSkip(name, name === undefined ? 'computed-key' : 'function');
      continue;
    }
    if (!ts.isPropertyAssignment(element)) continue;
    const name = propertyName(element.name);
    if (name === undefined) {
      onSkip(undefined, 'computed-key');
      continue;
    }
    const value = literal(unwrap(element.initializer));
    if (value.ok) args[name] = value.value;
    else onSkip(name, value.reason);
  }
  return args;
}

type LiteralResult = { ok: true; value: Literal } | { ok: false; reason: SkipReason };

function literal(expression: ts.Expression): LiteralResult {
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return { ok: true, value: expression.text };
  }
  if (ts.isNumericLiteral(expression)) return { ok: true, value: Number(expression.text) };
  if (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expression.operand)
  ) {
    return { ok: true, value: -Number(expression.operand.text) };
  }
  switch (expression.kind) {
    case ts.SyntaxKind.TrueKeyword:
      return { ok: true, value: true };
    case ts.SyntaxKind.FalseKeyword:
      return { ok: true, value: false };
    case ts.SyntaxKind.NullKeyword:
      return { ok: true, value: null };
  }
  return { ok: false, reason: skipReasonOf(expression) };
}

function skipReasonOf(expression: ts.Expression): SkipReason {
  if (
    ts.isJsxElement(expression) ||
    ts.isJsxSelfClosingElement(expression) ||
    ts.isJsxFragment(expression)
  ) {
    return 'jsx';
  }
  if (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)) return 'function';
  if (ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression)) return 'reference';
  if (ts.isObjectLiteralExpression(expression)) return 'object';
  if (ts.isArrayLiteralExpression(expression)) return 'array';
  return 'expression';
}
