import ts from 'typescript';
import { MAX_OBJECT_DEPTH, MAX_OBJECT_PROPS } from './config.js';

export type Schema = Record<string, unknown>;

export type UnmappedKind =
  | 'callback'
  | 'opaque-object'
  | 'template-literal'
  | 'tuple'
  | 'any-or-unknown'
  | 'generic'
  | 'unresolved';

export interface UnmappedEntry {
  component: string;
  prop: string;
  kind: UnmappedKind;
  type: string;
  note?: string;
}

export interface Ctx {
  checker: ts.TypeChecker;
  component: string;
  /** Property path, used in the unmapped report. */
  path: string[];
  /** Number of object levels already expanded. */
  depth: number;
  /** Treat `'a' | (string & {})` as a closed enum. */
  closed: boolean;
  report: UnmappedEntry[];
}

export const NODE_REF: Schema = { $ref: '#/$defs/Node' };
export const COMPONENT_SPEC_REF: Schema = { $ref: '#/$defs/ComponentSpec' };

/** Definitions shared by every component schema: the layout model (a tree of component specs). */
export const SHARED_DEFS: Schema = {
  Node: {
    description: 'Renderable content: text, a number, a component spec, or a list of them',
    anyOf: [
      { type: 'string' },
      { type: 'number' },
      { $ref: '#/$defs/ComponentSpec' },
      { type: 'array', items: { $ref: '#/$defs/Node' } },
    ],
  },
  ComponentSpec: {
    type: 'object',
    required: ['component'],
    properties: {
      component: { type: 'string' },
      props: { type: 'object' },
      children: { $ref: '#/$defs/Node' },
    },
  },
};

const F = ts.TypeFlags;

function note(ctx: Ctx, kind: UnmappedKind, type: ts.Type, extra?: string) {
  ctx.report.push({
    component: ctx.component,
    prop: ctx.path.join('.'),
    kind,
    type: ctx.checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation).slice(0, 160),
    ...(extra ? { note: extra } : {}),
  });
}

function symbolName(type: ts.Type): string | undefined {
  return type.aliasSymbol?.name ?? type.getSymbol()?.name;
}

function isOpenString(type: ts.Type, checker: ts.TypeChecker): boolean {
  if (!type.isIntersection()) return false;
  const hasString = type.types.some((t) => t.flags & F.String);
  const hasEmptyObject = type.types.some(
    (t) =>
      t.flags & F.Object &&
      checker.getPropertiesOfType(t).length === 0 &&
      t.getCallSignatures().length === 0 &&
      !checker.getIndexInfosOfType(t).length,
  );
  return hasString && hasEmptyObject;
}

function isReactNodeLike(type: ts.Type): boolean {
  if (type.aliasSymbol?.name === 'ReactNode') return true;
  return type.isUnion() && type.types.some((t) => ['ReactElement', 'ReactPortal'].includes(t.getSymbol()?.name ?? ''));
}

/** Convert one TypeScript type to JSON Schema. Returns null when the type cannot be represented (callbacks). */
export function typeToSchema(type: ts.Type, ctx: Ctx): Schema | null {
  const { checker } = ctx;

  if (isReactNodeLike(type)) return NODE_REF;

  if (type.isUnion()) return unionToSchema(type, ctx);

  if (type.flags & F.Undefined || type.flags & F.Null) return null;
  if (type.flags & F.StringLiteral) return { const: (type as ts.StringLiteralType).value };
  if (type.flags & F.NumberLiteral) return { const: (type as ts.NumberLiteralType).value };
  if (type.flags & F.BooleanLiteral) return { type: 'boolean' };
  if (type.flags & F.BooleanLike) return { type: 'boolean' };
  if (type.flags & F.StringLike && !(type.flags & F.TemplateLiteral)) return { type: 'string' };
  if (type.flags & F.NumberLike) return { type: 'number' };
  if (type.flags & F.TemplateLiteral) {
    note(ctx, 'template-literal', type);
    return { type: 'string' };
  }
  if (type.flags & F.Any || type.flags & F.Unknown) {
    note(ctx, 'any-or-unknown', type);
    return {};
  }
  if (type.flags & F.TypeParameter) {
    note(ctx, 'generic', type);
    return {};
  }

  if (isOpenString(type, checker)) return { type: 'string' };

  if (type.getCallSignatures().length > 0) return null;

  if (checker.isTupleType(type)) {
    note(ctx, 'tuple', type);
    return { type: 'array' };
  }
  if (checker.isArrayType(type)) {
    const [element] = checker.getTypeArguments(type as ts.TypeReference);
    const items = element ? typeToSchema(element, { ...ctx, path: [...ctx.path, '[]'] }) : {};
    return { type: 'array', items: items ?? {} };
  }

  if (type.flags & F.Object || type.isIntersection()) return objectToSchema(type, ctx);

  note(ctx, 'unresolved', type);
  return {};
}

function unionToSchema(type: ts.UnionType, ctx: Ctx): Schema | null {
  const members = type.types.filter((t) => !(t.flags & (F.Undefined | F.Null | F.Void)));
  if (members.length === 0) return null;

  const stringLits: string[] = [];
  const numberLits: number[] = [];
  let hasString = false;
  let openString = false;
  let templateLiteral = false;
  let hasNumber = false;
  const boolLits = new Set<string>();
  let hasBoolean = false;
  const others: Schema[] = [];
  let droppedCallbacks = 0;

  for (const m of members) {
    if (m.flags & F.StringLiteral) stringLits.push((m as ts.StringLiteralType).value);
    else if (m.flags & F.NumberLiteral) numberLits.push((m as ts.NumberLiteralType).value);
    else if (m.flags & F.BooleanLiteral) boolLits.add(ctx.checker.typeToString(m));
    else if (m.flags & F.Boolean) hasBoolean = true;
    else if (m.flags & F.String) hasString = true;
    else if (m.flags & F.Number) hasNumber = true;
    else if (isOpenString(m, ctx.checker)) openString = true;
    else if (m.flags & F.TemplateLiteral) templateLiteral = true;
    else {
      const s = typeToSchema(m, ctx);
      if (s === null) droppedCallbacks++;
      else others.push(s);
    }
  }
  if (templateLiteral) {
    openString = true;
    note(ctx, 'template-literal', type, 'treated as an open string');
  }
  if (droppedCallbacks > 0 && members.length - droppedCallbacks === 0) return null;
  if (droppedCallbacks > 0) note(ctx, 'callback', type, 'function member dropped from union');

  const parts: Schema[] = [];
  const isOpen = hasString || openString;
  if (stringLits.length > 0 && !hasString) {
    if (isOpen) {
      parts.push({ enum: stringLits });
      if (!ctx.closed) parts.push({ type: 'string' });
    } else {
      parts.push(stringLits.length === 1 ? { const: stringLits[0] } : { enum: stringLits });
    }
  } else if (isOpen) {
    parts.push({ type: 'string' });
  }
  if (numberLits.length > 0 && !hasNumber) parts.push({ enum: numberLits });
  if (hasNumber) parts.push({ type: 'number' });
  if (hasBoolean || boolLits.size === 2) parts.push({ type: 'boolean' });
  else if (boolLits.size === 1) parts.push({ const: [...boolLits][0] === 'true' });
  parts.push(...others);
  if (type.types.some((t) => t.flags & F.Null)) parts.push({ type: 'null' });

  const seen = new Set<string>();
  const unique = parts.filter((p) => !seen.has(JSON.stringify(p)) && seen.add(JSON.stringify(p)));
  parts.length = 0;
  parts.push(...unique);

  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0]!;
  return { anyOf: parts };
}

function objectToSchema(type: ts.Type, ctx: Ctx): Schema {
  const { checker } = ctx;
  const name = checker.typeToString(type);

  const indexInfos = checker.getIndexInfosOfType(type);
  const props = checker.getPropertiesOfType(type);
  if (props.length === 0 && indexInfos.length > 0) {
    const valueSchema = typeToSchema(indexInfos[0]!.type, ctx);
    return { type: 'object', additionalProperties: valueSchema ?? {} };
  }
  if (props.length === 0) return { type: 'object' };

  const fromDom = props.some((p) =>
    p.declarations?.some((d) => /node_modules\/(@types\/react|typescript)\//.test(d.getSourceFile().fileName)),
  );
  if (props.length > MAX_OBJECT_PROPS || ctx.depth >= MAX_OBJECT_DEPTH || fromDom) {
    note(ctx, 'opaque-object', type, `${props.length} properties`);
    return { type: 'object', 'x-unmapped': name };
  }

  const properties: Record<string, Schema> = {};
  const required: string[] = [];
  for (const p of props) {
    const propType = checker.getTypeOfSymbol(p);
    const s = typeToSchema(propType, { ...ctx, path: [...ctx.path, p.name], depth: ctx.depth + 1, closed: false });
    if (s === null) {
      note({ ...ctx, path: [...ctx.path, p.name] }, 'callback', propType);
      continue;
    }
    properties[p.name] = { ...describe(p, checker), ...s };
    if (!(p.flags & ts.SymbolFlags.Optional)) required.push(p.name);
  }
  return {
    type: 'object',
    additionalProperties: false,
    ...(required.length > 0 ? { required } : {}),
    properties,
  };
}

/** `description` / `default` / `x-default` from a symbol's JSDoc. */
export function describe(symbol: ts.Symbol, checker: ts.TypeChecker): Schema {
  let text = ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim();
  let defaultExpr: string | undefined;

  const tag = symbol.getJsDocTags(checker).find((t) => t.name === 'default');
  if (tag) defaultExpr = ts.displayPartsToString(tag.text).trim();

  const inline = text.match(/\s*@default\s+(.+)$/s);
  if (inline) {
    defaultExpr ??= inline[1]!.trim();
    text = text.slice(0, inline.index).trim();
  }

  const out: Schema = {};
  if (text) out.description = text;
  if (defaultExpr !== undefined) {
    const lit = parseDefaultLiteral(defaultExpr);
    if (lit.ok) out.default = lit.value;
    else out['x-default'] = defaultExpr;
  }
  return out;
}

function parseDefaultLiteral(expr: string): { ok: true; value: string | number | boolean } | { ok: false } {
  const str = expr.match(/^(['"`])(.*)\1$/);
  if (str) return { ok: true, value: str[2]! };
  if (expr === 'true') return { ok: true, value: true };
  if (expr === 'false') return { ok: true, value: false };
  if (/^-?\d+(\.\d+)?$/.test(expr)) return { ok: true, value: Number(expr) };
  return { ok: false };
}
